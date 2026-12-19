import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");

const SOURCE_DIR = path.join(ROOT_DIR, ".agents", "skills");
const TARGET_DIR = path.join(ROOT_DIR, ".claude", "skills");

/**
 * Collect all regular files under a directory as POSIX relative paths.
 * @param {string} baseDir
 * @param {string} [currentDir]
 * @returns {string[]}
 */
function collectRelativeFiles(baseDir, currentDir = baseDir) {
  if (!fs.existsSync(currentDir)) return [];
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const fullPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectRelativeFiles(baseDir, fullPath));
    } else if (entry.isFile()) {
      files.push(path.relative(baseDir, fullPath).replace(/\\/g, "/"));
    }
  }

  return files.sort();
}

/**
 * Collect symbolic links or Windows junctions under a directory as POSIX relative paths.
 * @param {string} baseDir
 * @param {string} [currentDir]
 * @returns {string[]}
 */
function collectSymbolicLinks(baseDir, currentDir = baseDir) {
  let rootStat;
  try {
    rootStat = fs.lstatSync(currentDir);
  } catch {
    return [];
  }

  if (rootStat.isSymbolicLink()) {
    const rel = path.relative(baseDir, currentDir).replace(/\\/g, "/");
    return [rel || "."];
  }
  if (!rootStat.isDirectory()) return [];

  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  const links = [];

  for (const entry of entries) {
    const fullPath = path.join(currentDir, entry.name);
    if (entry.isSymbolicLink()) {
      links.push(path.relative(baseDir, fullPath).replace(/\\/g, "/"));
    } else if (entry.isDirectory()) {
      links.push(...collectSymbolicLinks(baseDir, fullPath));
    }
  }

  return links.sort();
}

/**
 * Check whether `.claude/skills` matches `.agents/skills` byte-for-byte.
 * @returns {{ inSync: boolean; diffs: string[] }}
 */
export function checkClaudeSkillsSync() {
  const symlinks = collectSymbolicLinks(TARGET_DIR);
  if (symlinks.length > 0) {
    const diffs = symlinks.map((rel) =>
      rel === "."
        ? ".claude/skills가 심볼릭 링크 또는 Junction입니다 (복사 미러여야 합니다)."
        : `심볼릭 링크 또는 Junction은 허용되지 않습니다 (.claude/skills): ${rel}`,
    );
    return { inSync: false, diffs };
  }

  const sourceFiles = collectRelativeFiles(SOURCE_DIR);
  const targetFiles = collectRelativeFiles(TARGET_DIR);
  const diffs = [];

  const sourceSet = new Set(sourceFiles);
  const targetSet = new Set(targetFiles);

  for (const rel of sourceFiles) {
    if (!targetSet.has(rel)) {
      diffs.push(`누락됨 (.claude/skills): ${rel}`);
      continue;
    }
    const srcBuf = fs.readFileSync(path.join(SOURCE_DIR, rel));
    const dstBuf = fs.readFileSync(path.join(TARGET_DIR, rel));
    if (!srcBuf.equals(dstBuf)) {
      diffs.push(`내용 불일치: ${rel}`);
    }
  }

  for (const rel of targetFiles) {
    if (!sourceSet.has(rel)) {
      diffs.push(`원본(.agents/skills)에 없는 파일: ${rel}`);
    }
  }

  return { inSync: diffs.length === 0, diffs };
}

/**
 * Mirror `.agents/skills` into `.claude/skills` so Claude Code discovers them natively.
 */
export function syncClaudeSkills() {
  if (!fs.existsSync(SOURCE_DIR)) {
    throw new Error(`원본 스킬 디렉터리를 찾을 수 없습니다: ${SOURCE_DIR}`);
  }

  fs.rmSync(TARGET_DIR, { recursive: true, force: true });
  fs.mkdirSync(TARGET_DIR, { recursive: true });

  const sourceFiles = collectRelativeFiles(SOURCE_DIR);
  for (const rel of sourceFiles) {
    const srcPath = path.join(SOURCE_DIR, rel);
    const dstPath = path.join(TARGET_DIR, rel);
    fs.mkdirSync(path.dirname(dstPath), { recursive: true });
    fs.copyFileSync(srcPath, dstPath);
  }

  return sourceFiles;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMain) {
  const checkOnly = process.argv.includes("--check");
  if (checkOnly) {
    const { inSync, diffs } = checkClaudeSkillsSync();
    if (!inSync) {
      console.error(".claude/skills가 .agents/skills와 동기화되어 있지 않습니다:");
      for (const diff of diffs) {
        console.error(`- ${diff}`);
      }
      console.error("실행: bun run sync:skills");
      process.exit(1);
    }
    console.log(".claude/skills가 .agents/skills와 일치합니다.");
  } else {
    const synced = syncClaudeSkills();
    console.log(`.claude/skills 동기화 완료 (${synced.length}개 파일):`);
    for (const rel of synced) {
      console.log(`- ${rel}`);
    }
  }
}

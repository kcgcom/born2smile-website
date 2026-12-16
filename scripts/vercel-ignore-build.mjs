import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PRODUCTION_BRANCH = "main";

const IGNORED_PATH_PATTERNS = [
  /^\.agents\//,
  /^\.claude\//,
  /^docs\//,
  /^supabase\//,
  /^tests\//,
  /^playwright(?:\.production)?\.config\.ts$/,
  /(^|\/)AGENTS\.md$/,
  /(^|\/)README\.md$/,
  /^CLAUDE\.md$/,
  /^DESIGN\.md$/,
];

/**
 * Normalize a repository-relative path to POSIX separators without a leading "./".
 * @param {string} filePath
 * @returns {string}
 */
export function normalizeRepoPath(filePath) {
  return filePath.replace(/\\/g, "/").replace(/^\.\//, "");
}

/**
 * Return true only for non-deployed paths that never affect the production runtime output.
 * @param {string} filePath
 * @returns {boolean}
 */
export function isIgnoredBuildPath(filePath) {
  const normalized = normalizeRepoPath(filePath).trim();
  if (!normalized) return false;
  return IGNORED_PATH_PATTERNS.some((pattern) => pattern.test(normalized));
}

/**
 * @param {string} sha
 * @returns {boolean}
 */
function defaultCommitExists(sha) {
  try {
    execFileSync("git", ["cat-file", "-e", `${sha}^{commit}`], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

/**
 * @param {string} fromSha
 * @param {string} toSha
 * @returns {string[]}
 */
function defaultGetChangedFiles(fromSha, toSha) {
  const output = execFileSync(
    "git",
    ["diff", "-z", "--name-only", "--no-renames", fromSha, toSha],
    { encoding: "utf8" },
  );
  return output.split("\0").filter(Boolean);
}

/**
 * Decide whether Vercel should skip the build.
 * Vercel ignoreCommand convention: exit 0 = skip build, exit 1 = proceed with build.
 * @param {{
 *   vercelEnv?: string;
 *   branch?: string;
 *   previousSha?: string;
 *   currentSha?: string;
 *   commitExists?: (sha: string) => boolean;
 *   getChangedFiles?: (fromSha: string, toSha: string) => string[];
 * }} options
 * @returns {{ skip: boolean; reason: string }}
 */
export function evaluateVercelIgnoreBuild(options) {
  const vercelEnv = options.vercelEnv?.trim() ?? "";
  const branch = options.branch?.trim() ?? "";
  const previousSha = options.previousSha?.trim() ?? "";
  const currentSha = options.currentSha?.trim() || "HEAD";
  const commitExists = options.commitExists ?? defaultCommitExists;
  const getChangedFiles = options.getChangedFiles ?? defaultGetChangedFiles;

  if (vercelEnv && vercelEnv !== "production") {
    return {
      skip: true,
      reason: `운영(production) 배포가 아니므로(${vercelEnv}) 빌드를 건너뜁니다.`,
    };
  }

  if (branch && branch !== PRODUCTION_BRANCH) {
    return {
      skip: true,
      reason: `${PRODUCTION_BRANCH} 브랜치가 아니므로(${branch}) 빌드를 건너뜁니다.`,
    };
  }

  if (!previousSha) {
    return {
      skip: false,
      reason: "이전 성공 배포 SHA(VERCEL_GIT_PREVIOUS_SHA)가 없어 빌드를 진행합니다.",
    };
  }

  if (previousSha === currentSha) {
    return {
      skip: false,
      reason: "동일 커밋 재배포 요청이므로 빌드를 진행합니다.",
    };
  }

  if (!commitExists(previousSha)) {
    return {
      skip: false,
      reason: `이전 배포 커밋(${previousSha.slice(0, 7)})이 로컬 Git 이력에 없어 안전하게 빌드를 진행합니다.`,
    };
  }

  /** @type {string[]} */
  let changedFiles;
  try {
    changedFiles = getChangedFiles(previousSha, currentSha);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      skip: false,
      reason: `변경 파일 목록 조회에 실패해 안전하게 빌드를 진행합니다: ${message}`,
    };
  }

  if (changedFiles.length === 0) {
    return {
      skip: false,
      reason: "변경 파일이 없는 재배포·빈 커밋이므로 빌드를 진행합니다.",
    };
  }

  const buildRelevantFiles = changedFiles.filter((file) => !isIgnoredBuildPath(file));
  if (buildRelevantFiles.length > 0) {
    const preview = buildRelevantFiles.slice(0, 5).join(", ");
    const suffix = buildRelevantFiles.length > 5 ? ` 외 ${buildRelevantFiles.length - 5}건` : "";
    return {
      skip: false,
      reason: `빌드 대상 파일 변경 감지(${preview}${suffix})로 빌드를 진행합니다.`,
    };
  }

  return {
    skip: true,
    reason: `비배포 파일(문서·스킬·테스트·supabase, ${changedFiles.length}건)만 변경되어 빌드를 건너뜁니다.`,
  };
}

/**
 * @param {string} left
 * @param {string} right
 * @returns {boolean}
 */
function samePath(left, right) {
  const resolvedLeft = path.resolve(left);
  const resolvedRight = path.resolve(right);
  return process.platform === "win32"
    ? resolvedLeft.toLowerCase() === resolvedRight.toLowerCase()
    : resolvedLeft === resolvedRight;
}

if (process.argv[1] && samePath(process.argv[1], fileURLToPath(import.meta.url))) {
  const result = evaluateVercelIgnoreBuild({
    vercelEnv: process.env.VERCEL_ENV,
    branch: process.env.VERCEL_GIT_COMMIT_REF,
    previousSha: process.env.VERCEL_GIT_PREVIOUS_SHA,
    currentSha: process.env.VERCEL_GIT_COMMIT_SHA || "HEAD",
  });
  console.log(`[vercel-ignore-build] ${result.reason}`);
  process.exit(result.skip ? 0 : 1);
}

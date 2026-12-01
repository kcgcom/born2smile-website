import fs from "node:fs";
import path from "node:path";

/**
 * 단일 .env 파일을 읽어 아직 process.env에 없는 키만 채웁니다.
 * 먼저 호출한 파일이 더 높은 우선순위를 갖습니다.
 */
export function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;

  const content = fs.readFileSync(filePath, "utf8");
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const eqIndex = trimmed.indexOf("=");
    if (eqIndex <= 0) continue;

    const key = trimmed.slice(0, eqIndex).replace(/^export\s+/, "").trim();
    if (!key) continue;

    const rawValue = trimmed.slice(eqIndex + 1).trim();
    const value =
      rawValue.length >= 2 &&
      ((rawValue.startsWith('"') && rawValue.endsWith('"')) ||
        (rawValue.startsWith("'") && rawValue.endsWith("'")))
        ? rawValue.slice(1, -1)
        : rawValue;

    if (!(key in process.env)) {
      process.env[key] = value;
    }
  }
}

/**
 * Next.js와 동일한 우선순위로 로컬 환경변수를 로드합니다.
 * 우선순위: 기존 process.env > .env.local > .env
 */
export function loadLocalEnv(cwd = process.cwd()) {
  loadEnvFile(path.resolve(cwd, ".env.local"));
  loadEnvFile(path.resolve(cwd, ".env"));
}

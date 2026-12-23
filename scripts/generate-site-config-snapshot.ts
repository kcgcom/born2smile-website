import { mkdir, readFile, rename, writeFile, rm } from "node:fs/promises";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { siteConfigDataSchema, siteConfigSnapshotSchema, SITE_CONFIG_SNAPSHOT_PATH, SITE_CONFIG_MAX_AGE_MS } from "../lib/site-config-snapshot-schema";
import { HOURS_EXCEPTIONS_TYPE, mergeStoredSiteHours } from "../lib/site-hours-storage";

const SNAPSHOT_TYPES = ["clinic", "links", "hours", "schedule"];
const INSURANCE_INSURERS_TYPE = "insurance-insurers";
const OPTIONAL_SNAPSHOT_TYPES = [HOURS_EXCEPTIONS_TYPE, "holidays", INSURANCE_INSURERS_TYPE, "theme"];

export async function prepareSiteConfigSnapshot(options: {
  force?: boolean; required?: boolean; offline?: boolean; output?: string;
  url?: string; key?: string; now?: number; fetcher?: typeof fetch;
} = {}) {
  const output = options.output ?? SITE_CONFIG_SNAPSHOT_PATH;
  const now = options.now ?? Date.now();
  const origin = options.url ? new URL(options.url).origin : undefined;
  let previous;
  try {
    previous = siteConfigSnapshotSchema.parse(JSON.parse(await readFile(output, "utf8")));
    if (origin && previous.sourceOrigin !== origin) previous = undefined;
  } catch { previous = undefined; }
  const age = previous ? now - Date.parse(previous.fetchedAt) : Infinity;
  if (!options.force && previous && age >= 0 && age < SITE_CONFIG_MAX_AGE_MS) {
    console.log(`[site-config] snapshot reused: ${previous.fetchedAt}`);
    return "reused";
  }
  let failure = "사이트 설정 조회에 실패했습니다.";
  try {
    if (options.offline || !origin || !options.key) {
      failure = "오프라인 모드이거나 Supabase 연결 환경변수가 없습니다.";
      throw new Error(failure);
    }
    const url = new URL("/rest/v1/site_config", origin);
    url.searchParams.set("select", "type,data");
    const types = [...SNAPSHOT_TYPES, ...OPTIONAL_SNAPSHOT_TYPES];
    url.searchParams.set("type", `in.(${types.join(",")})`);
    const response = await (options.fetcher ?? fetch)(url, {
      headers: { apikey: options.key, Authorization: `Bearer ${options.key}` },
      signal: AbortSignal.timeout(10000), redirect: "error",
    });
    if (!response.ok) {
      failure = `Supabase가 HTTP ${response.status}을 반환했습니다.`;
      throw new Error(failure);
    }
    failure = "Supabase 응답에 필요한 사이트 설정이 없거나 형식이 맞지 않습니다.";
    const rows: unknown = await response.json();
    if (!Array.isArray(rows)) throw new Error("Invalid snapshot response");
    const data: Record<string, unknown> = {};
    for (const row of rows) {
      if (row && typeof row === "object" && types.includes(row.type)) data[row.type] = row.data;
    }
    if (!SNAPSHOT_TYPES.every(type => type in data)) throw new Error("Incomplete snapshot");
    data.hours = mergeStoredSiteHours(data.hours, data[HOURS_EXCEPTIONS_TYPE]);
    if (INSURANCE_INSURERS_TYPE in data) {
      data.insuranceInsurers = data[INSURANCE_INSURERS_TYPE];
    }
    const snapshot = siteConfigSnapshotSchema.parse({
      version: 1, fetchedAt: new Date(now).toISOString(), sourceOrigin: origin,
      data: siteConfigDataSchema.parse(data),
    });
    failure = "로컬 사이트 설정 스냅샷을 저장하지 못했습니다.";
    await mkdir(dirname(output), { recursive: true });
    const temporary = `${output}.${process.pid}.tmp`;
    try {
      await writeFile(temporary, JSON.stringify(snapshot, null, 2) + "\n", { mode: 0o600 });
      await rename(temporary, output);
    } finally { await rm(temporary, { force: true }); }
    console.log(`[site-config] snapshot refreshed: ${snapshot.fetchedAt}`);
    return "refreshed";
  } catch (error) {
    // Do not log request headers, credentials, URLs or response bodies.
    if (options.required) {
      if (error instanceof Error && error.name === "TimeoutError") {
        failure = "Supabase 사이트 설정 조회 시간이 초과되었습니다.";
      } else if (error instanceof Error && error.cause instanceof Error && "code" in error.cause && error.cause.code === "ENOTFOUND") {
        failure = "Supabase 주소를 DNS에서 확인하지 못했습니다.";
      }
      throw new RequiredSnapshotError(failure);
    }
    if (!previous) await rm(output, { force: true });
    console.warn(previous
      ? `[site-config] refresh failed; using snapshot from ${previous.fetchedAt}`
      : "[site-config] refresh unavailable; using development defaults");
    return previous ? "stale" : "defaults";
  }
}

class RequiredSnapshotError extends Error {}

async function main() {
  const flags = new Set(process.argv.slice(2));
  const required = flags.has("--required");
  if (process.env.SITE_CONFIG_DATA_SOURCE === "fixture" && !required) {
    console.log("[site-config] fixed test defaults; no site_config database reads");
    return;
  }
  // Follow the existing snapshot scripts; preserve externally supplied variables.
  const inherited = new Set(Object.keys(process.env));
  for (const path of [".env", ".env.local"]) {
    let content;
    try { content = await readFile(path, "utf8"); } catch { continue; }
    for (const line of content.split(/\r?\n/)) {
      const match = line.trim().match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
      if (!match || inherited.has(match[1])) continue;
      process.env[match[1]] = match[2].trim().replace(/^(['"])(.*)\1$/, "$2");
    }
  }
  await prepareSiteConfigSnapshot({
    force: flags.has("--force"), required, offline: flags.has("--offline"),
    url: process.env.NEXT_PUBLIC_SUPABASE_URL, key: process.env.SUPABASE_SERVICE_ROLE_KEY,
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((error: unknown) => {
    console.error("[site-config] required snapshot refresh failed");
    if (error instanceof RequiredSnapshotError) console.error(`[site-config] ${error.message}`);
    process.exitCode = 1;
  });
}

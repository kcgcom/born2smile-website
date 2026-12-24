import { createClient, type GlobalConfigClient } from "@vercel/global-config";

const ALLOWED_GLOBAL_CONFIG_ORIGINS = new Set([
  "https://global-config.vercel.com",
  "https://edge-config.vercel.com",
]);

export const GLOBAL_CONFIG_READ_TIMEOUT_MS = 1_500;
const GLOBAL_CONFIG_WRITE_TIMEOUT_MS = 5_000;

let cachedClientEntry: { raw: string; client: GlobalConfigClient } | null = null;

export class SiteGlobalConfigWriteError extends Error {
  readonly status: number;
  readonly retryAfterSeconds: number | null;

  constructor(status: number, retryAfterSeconds: number | null = null) {
    super(`Site Global Config write failed (${status})`);
    this.name = "SiteGlobalConfigWriteError";
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

function parseRetryAfterSeconds(header: string | null): number | null {
  if (!header) return null;
  const trimmed = header.trim();
  if (!trimmed) return null;
  if (/^\d+$/.test(trimmed)) {
    const seconds = Number(trimmed);
    return Number.isFinite(seconds) && seconds >= 0 ? seconds : null;
  }
  const dateMs = Date.parse(trimmed);
  if (Number.isFinite(dateMs)) {
    return Math.max(0, Math.ceil((dateMs - Date.now()) / 1000));
  }
  return null;
}

function connection(): { raw: string; id: string; token: string } | null {
  const value = (process.env.SITE_HOURS_GLOBAL_CONFIG || process.env.GLOBAL_CONFIG)?.trim();
  if (!value) return null;

  const url = new URL(value);
  const id = url.pathname.slice(1);
  const token = url.searchParams.get("token");
  if (
    !ALLOWED_GLOBAL_CONFIG_ORIGINS.has(url.origin)
    || !/^ecfg_[a-zA-Z0-9]+$/.test(id)
    || !token
  ) {
    throw new Error("Invalid site Global Config connection");
  }
  return { raw: value, id, token };
}

function getGlobalConfigClient(rawConnectionString: string): GlobalConfigClient {
  if (cachedClientEntry?.raw === rawConnectionString) {
    return cachedClientEntry.client;
  }
  const client = createClient(rawConnectionString);
  cachedClientEntry = { raw: rawConnectionString, client };
  return client;
}

async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  message: string,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(message));
    }, timeoutMs);
    if (typeof timer === "object" && timer !== null && "unref" in timer && typeof timer.unref === "function") {
      timer.unref();
    }
  });

  // Prevent late rejections from becoming unhandled if timeout wins the race.
  promise.catch(() => {});

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

export function resetSiteGlobalConfigClientCache(): void {
  cachedClientEntry = null;
}

export async function readSiteGlobalConfigItem(
  key: string,
  options?: { timeoutMs?: number },
): Promise<unknown> {
  const config = connection();
  if (!config) return undefined;

  const client = getGlobalConfigClient(config.raw);
  const timeoutMs = options?.timeoutMs ?? GLOBAL_CONFIG_READ_TIMEOUT_MS;
  return withTimeout(
    client.get(key),
    timeoutMs,
    `Site Global Config read timed out (${timeoutMs}ms)`,
  );
}

export function siteGlobalConfigWriter() {
  const config = connection();
  if (!config) return null;

  const token = process.env.SITE_HOURS_GLOBAL_CONFIG_WRITE_TOKEN;
  if (!token) throw new Error("Site Global Config write token is missing");

  const url = new URL(`https://api.vercel.com/v1/global-config/${config.id}/items`);
  const teamId = process.env.SITE_HOURS_GLOBAL_CONFIG_TEAM_ID;
  if (teamId) url.searchParams.set("teamId", teamId);

  return async (key: string, value: unknown) => {
    const response = await fetch(url, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ items: [{ operation: "upsert", key, value }] }),
      signal: AbortSignal.timeout(GLOBAL_CONFIG_WRITE_TIMEOUT_MS),
      redirect: "error",
    });
    if (!response.ok) {
      throw new SiteGlobalConfigWriteError(
        response.status,
        parseRetryAfterSeconds(response.headers.get("retry-after")),
      );
    }
  };
}

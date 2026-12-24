import { readSiteGlobalConfigItem, siteGlobalConfigWriter } from "./site-global-config";
import type { AdminSessionPayload } from "./admin-session";

export const ADMIN_SESSION_REVOKED_BEFORE_KEY = "admin_session_revoked_before";
const REVOCATION_CACHE_TTL_MS = 10_000;
const REVOCATION_ERROR_BACKOFF_MS = 5_000;

export class SessionRevocationNotConfiguredError extends Error {
  constructor() {
    super("Session revocation Global Config is not configured");
    this.name = "SessionRevocationNotConfiguredError";
  }
}

interface CacheEntry {
  value: number | null;
  expiresAt: number;
}

let cachedRevokedBefore: CacheEntry | null = null;
let inFlightRead: Promise<number | null> | null = null;
let cacheGeneration = 0;

function parseRevokedBefore(raw: unknown): number | null {
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) {
    return Math.floor(raw);
  }
  return null;
}

export function resetAdminSessionRevocationCache(): void {
  cacheGeneration += 1;
  cachedRevokedBefore = null;
  inFlightRead = null;
}

export async function readAdminSessionRevokedBefore(options?: {
  forceRefresh?: boolean;
  readItem?: (key: string) => Promise<unknown>;
  nowMs?: number;
}): Promise<number | null> {
  const nowMs = options?.nowMs ?? Date.now();
  if (!options?.forceRefresh && cachedRevokedBefore && nowMs < cachedRevokedBefore.expiresAt) {
    return cachedRevokedBefore.value;
  }

  const shareInFlight = !options?.forceRefresh;
  if (shareInFlight && inFlightRead) {
    return inFlightRead;
  }

  const readItem = options?.readItem ?? readSiteGlobalConfigItem;
  const generation = cacheGeneration;

  const task = (async () => {
    try {
      const raw = await readItem(ADMIN_SESSION_REVOKED_BEFORE_KEY);
      const parsed = parseRevokedBefore(raw);
      if (generation !== cacheGeneration) {
        return cachedRevokedBefore?.value ?? parsed;
      }
      cachedRevokedBefore = {
        value: parsed,
        expiresAt: nowMs + REVOCATION_CACHE_TTL_MS,
      };
      return parsed;
    } catch (error) {
      console.warn("[admin-session] Global Config revocation read failed; preserving fallback", error);
      const fallbackValue = cachedRevokedBefore?.value ?? null;
      if (generation === cacheGeneration) {
        cachedRevokedBefore = {
          value: fallbackValue,
          expiresAt: nowMs + REVOCATION_ERROR_BACKOFF_MS,
        };
      }
      return fallbackValue;
    }
  })();

  if (shareInFlight) {
    inFlightRead = task;
    task.finally(() => {
      if (inFlightRead === task) {
        inFlightRead = null;
      }
    });
  }

  return task;
}

export async function isAdminSessionRevoked(
  session: Pick<AdminSessionPayload, "iat">,
  options?: {
    readItem?: (key: string) => Promise<unknown>;
    nowMs?: number;
  },
): Promise<boolean> {
  const revokedBefore = await readAdminSessionRevokedBefore(options);
  if (revokedBefore === null) return false;
  return session.iat < revokedBefore;
}

export async function revokeAdminSessionsBefore(
  revokedBeforeSeconds: number,
  options?: {
    writerFactory?: typeof siteGlobalConfigWriter;
    nowMs?: number;
  },
): Promise<number> {
  const normalized = Math.floor(revokedBeforeSeconds);
  if (!Number.isFinite(normalized) || normalized <= 0) {
    throw new Error("Invalid revocation timestamp");
  }

  const getWriter = options?.writerFactory ?? siteGlobalConfigWriter;
  const write = getWriter();
  if (!write) {
    throw new SessionRevocationNotConfiguredError();
  }

  await write(ADMIN_SESSION_REVOKED_BEFORE_KEY, normalized);
  cacheGeneration += 1;
  inFlightRead = null;
  cachedRevokedBefore = {
    value: normalized,
    expiresAt: (options?.nowMs ?? Date.now()) + REVOCATION_CACHE_TTL_MS,
  };
  return normalized;
}

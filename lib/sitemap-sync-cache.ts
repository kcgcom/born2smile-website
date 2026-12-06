export const SITEMAP_SYNC_HEALTH_CACHE_TTL_MS = 60_000;

export type SitemapSyncHealthStatus =
  | "healthy"
  | "mismatch"
  | "sitemap_unavailable"
  | "expected_unavailable";

export interface SitemapSyncHealth {
  alert: boolean;
  status: SitemapSyncHealthStatus;
  missingCount: number;
  extraCount: number;
  checkedAt: string;
}

interface SitemapSyncHealthCacheEntry {
  value: SitemapSyncHealth;
  expiresAt: number;
}

let cachedHealth: SitemapSyncHealthCacheEntry | null = null;

export function readCachedSitemapSyncHealth(now = Date.now()): SitemapSyncHealth | null {
  if (!cachedHealth) return null;
  if (now >= cachedHealth.expiresAt) {
    cachedHealth = null;
    return null;
  }
  return cachedHealth.value;
}

export function writeCachedSitemapSyncHealth(
  value: SitemapSyncHealth,
  now = Date.now(),
): SitemapSyncHealth {
  cachedHealth = {
    value,
    expiresAt: now + SITEMAP_SYNC_HEALTH_CACHE_TTL_MS,
  };
  return value;
}

export function invalidateSitemapSyncHealthCache(): void {
  cachedHealth = null;
}

export function resetSitemapSyncHealthCacheForTest(): void {
  cachedHealth = null;
}

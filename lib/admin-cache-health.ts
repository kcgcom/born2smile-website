import { getSupabaseAdmin, isSupabaseAdminConfigured } from "./supabase-admin";
import { isMissingRpcError } from "./supabase-errors";

export interface CacheWebhookHealth {
  available: boolean;
  reason?: "not_configured" | "rpc_not_installed";
  lookbackHours: number;
  pgNetAvailable: boolean;
  blogTriggerActive: boolean;
  siteConfigTriggerActive: boolean;
  triggersActive: boolean;
  totalCount: number;
  failedCount: number;
  lastSuccessAt: string | null;
  lastFailureAt: string | null;
  lastFailureStatus: number | null;
  lastFailureTimedOut: boolean | null;
  checkedAt: string;
}

interface RawWebhookHealthRow {
  lookback_hours?: unknown;
  pg_net_available?: unknown;
  blog_trigger_active?: unknown;
  site_config_trigger_active?: unknown;
  total_count?: unknown;
  failed_count?: unknown;
  last_success_at?: unknown;
  last_failure_at?: unknown;
  last_failure_status?: unknown;
  last_failure_timed_out?: unknown;
  checked_at?: unknown;
}

function asNonNegativeInt(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? Math.floor(value)
    : fallback;
}

function asNullableString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

export function parseCacheWebhookHealth(
  raw: unknown,
  fallbackLookbackHours = 24,
): CacheWebhookHealth {
  const row = (raw && typeof raw === "object" ? raw : {}) as RawWebhookHealthRow;
  const blogTriggerActive = row.blog_trigger_active === true;
  const siteConfigTriggerActive = row.site_config_trigger_active === true;

  return {
    available: true,
    lookbackHours: asNonNegativeInt(row.lookback_hours, fallbackLookbackHours),
    pgNetAvailable: row.pg_net_available === true,
    blogTriggerActive,
    siteConfigTriggerActive,
    triggersActive: blogTriggerActive && siteConfigTriggerActive,
    totalCount: asNonNegativeInt(row.total_count, 0),
    failedCount: asNonNegativeInt(row.failed_count, 0),
    lastSuccessAt: asNullableString(row.last_success_at),
    lastFailureAt: asNullableString(row.last_failure_at),
    lastFailureStatus: typeof row.last_failure_status === "number" && Number.isFinite(row.last_failure_status)
      ? Math.floor(row.last_failure_status)
      : null,
    lastFailureTimedOut: typeof row.last_failure_timed_out === "boolean"
      ? row.last_failure_timed_out
      : null,
    checkedAt: asNullableString(row.checked_at) ?? new Date().toISOString(),
  };
}

export function unavailableCacheWebhookHealth(
  reason: "not_configured" | "rpc_not_installed",
  lookbackHours = 24,
): CacheWebhookHealth {
  return {
    available: false,
    reason,
    lookbackHours,
    pgNetAvailable: false,
    blogTriggerActive: false,
    siteConfigTriggerActive: false,
    triggersActive: false,
    totalCount: 0,
    failedCount: 0,
    lastSuccessAt: null,
    lastFailureAt: null,
    lastFailureStatus: null,
    lastFailureTimedOut: null,
    checkedAt: new Date().toISOString(),
  };
}

export function shouldAlertCacheWebhookHealth(health: CacheWebhookHealth): boolean {
  return health.available && (!health.triggersActive || health.failedCount > 0);
}

export async function getCacheWebhookHealth(lookbackHours = 24): Promise<CacheWebhookHealth> {
  const clampedHours = Math.max(1, Math.min(168, Math.floor(lookbackHours)));
  if (!isSupabaseAdminConfigured) {
    return unavailableCacheWebhookHealth("not_configured", clampedHours);
  }

  const { data, error } = await getSupabaseAdmin().rpc(
    "get_cache_webhook_health",
    { p_lookback_hours: clampedHours },
    { get: true },
  );

  if (error) {
    if (isMissingRpcError(error)) {
      return unavailableCacheWebhookHealth("rpc_not_installed", clampedHours);
    }
    throw error;
  }

  return parseCacheWebhookHealth(data, clampedHours);
}

import { after } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { getTodayKST } from "@/lib/date";
import { BASE_URL } from "@/lib/constants";
import type { PageSpeedTarget } from "@/lib/pagespeed-targets";
import { PERFORMANCE_AUDIT_PARAM } from "@/lib/performance-audit";
import {
  PSI_CATEGORIES,
  parsePSIResponse,
  type LighthouseApiResponse,
  type PSIResult,
  type PSIStrategy,
} from "./psi-parser";

const PSI_API = "https://www.googleapis.com/pagespeedonline/v5/runPagespeed";
const MEASUREMENT_TIMEOUT_MS = 75_000;
const DB_TIMEOUT_MS = 10_000;
const AUTO_LOCK_TTL_MS = 100_000;
const FAILURE_COOLDOWN_MS = 5 * 60_000;

export type PageSpeedErrorCode =
  | "PSI_QUOTA"
  | "PSI_AUTH"
  | "PSI_TIMEOUT"
  | "PSI_INVALID"
  | "PSI_FETCH_FAILED";

export class PageSpeedError extends Error {
  constructor(readonly code: PageSpeedErrorCode) {
    super(code);
    this.name = "PageSpeedError";
  }
}

export interface SinglePSIResponse {
  result: PSIResult | null;
  stale?: boolean;
}

interface AutoLockState {
  day?: string;
  claimedAt?: string;
  retryAt?: string;
}

type AutoDayClaim =
  | { status: "claimed" }
  | { status: "fresh"; result: PSIResult }
  | { status: "cooldown" | "claimed_elsewhere" };

const inFlight = new Map<string, Promise<PSIResult>>();

// Lazy getter — 환경변수 초기화 타이밍 보장
export function getPageSpeedApiKey(): string | undefined {
  return process.env.PAGESPEED_API_KEY?.trim() || undefined;
}

export function measurementTarget(page: PageSpeedTarget, strategy: PSIStrategy) {
  const isHome = page.id === "home";
  const runKey = isHome ? strategy : `${page.id}-${strategy}`;
  return {
    strategy,
    runKey,
    isHome,
    url: `${BASE_URL}${page.path}`,
    cacheKey: isHome ? `psi-homepage-latest-${strategy}` : `psi-latest-${runKey}`,
    lockKey: `psi-auto-lock-${runKey}`,
  };
}

export type MeasurementTarget = ReturnType<typeof measurementTarget>;

function readCachedResult(data: unknown, target: MeasurementTarget): PSIResult | undefined {
  const result = data as PSIResult | undefined;
  if (result?.strategy !== target.strategy) return undefined;
  if (!target.isHome && result.url !== target.url) return undefined;
  const { strategy, fetchedAt, url, categories, metrics, audits } = result;
  return {
    strategy,
    fetchedAt,
    url,
    categories,
    ...(metrics?.length ? { metrics } : {}),
    audits,
  };
}

async function readLatestResult(target: MeasurementTarget) {
  const { data, error } = await getSupabaseAdmin()
    .from("api_cache")
    .select("data")
    .eq("key", target.cacheKey)
    .abortSignal(AbortSignal.timeout(DB_TIMEOUT_MS))
    .maybeSingle();
  if (error) throw error;
  return readCachedResult(data?.data, target);
}

async function readAutoLock(lockKey: string): Promise<AutoLockState | null> {
  const { data, error } = await getSupabaseAdmin()
    .from("api_cache")
    .select("data")
    .eq("key", lockKey)
    .abortSignal(AbortSignal.timeout(DB_TIMEOUT_MS))
    .maybeSingle();
  if (error) throw error;
  if (!data?.data || typeof data.data !== "object") return null;
  return data.data as AutoLockState;
}

async function writeAutoLock(lockKey: string, state: AutoLockState) {
  const { error } = await getSupabaseAdmin()
    .from("api_cache")
    .upsert(
      { key: lockKey, data: state, fetched_at: new Date().toISOString() },
      { onConflict: "key" },
    )
    .abortSignal(AbortSignal.timeout(DB_TIMEOUT_MS));
  if (error) throw error;
}

async function claimAutoDay(target: MeasurementTarget): Promise<AutoDayClaim> {
  const now = Date.now();
  const today = getTodayKST();
  const lock = await readAutoLock(target.lockKey);

  if (lock?.retryAt && Date.parse(lock.retryAt) > now) {
    return { status: "cooldown" };
  }

  if (
    lock?.day === today
    && lock.claimedAt
    && Date.parse(lock.claimedAt) + AUTO_LOCK_TTL_MS > now
  ) {
    return { status: "claimed_elsewhere" };
  }

  const latest = await readLatestResult(target);
  if (latest && getTodayKST(new Date(latest.fetchedAt)) === today) {
    return { status: "fresh", result: latest };
  }

  await writeAutoLock(target.lockKey, {
    day: today,
    claimedAt: new Date(now).toISOString(),
  });
  return { status: "claimed" };
}

async function saveLatestResult(target: MeasurementTarget, result: PSIResult): Promise<PSIResult> {
  const existing = await readLatestResult(target);
  if (existing && Date.parse(existing.fetchedAt) > Date.parse(result.fetchedAt)) {
    return existing;
  }

  const { error } = await getSupabaseAdmin()
    .from("api_cache")
    .upsert(
      { key: target.cacheKey, data: result, fetched_at: result.fetchedAt },
      { onConflict: "key" },
    )
    .abortSignal(AbortSignal.timeout(DB_TIMEOUT_MS));
  if (error) throw error;
  return result;
}

async function fetchPSI(
  target: MeasurementTarget,
  trigger: "background" | "manual" | "cache-miss",
  cachedFetchedAt?: string,
): Promise<{ result: PSIResult; errorCode?: undefined } | { result: null; errorCode: PageSpeedErrorCode }> {
  const { strategy, url, runKey } = target;
  const startedAt = Date.now();
  let measured = false;
  const signal = AbortSignal.timeout(MEASUREMENT_TIMEOUT_MS);
  console.info("PSI measurement started", { strategy, runKey, trigger, cachedFetchedAt, startedAt });
  try {
    const auditUrl = new URL(url);
    auditUrl.searchParams.set(PERFORMANCE_AUDIT_PARAM, "1");
    const params = new URLSearchParams({
      url: auditUrl.href,
      strategy,
      locale: "ko",
      fields: "lighthouseResult",
    });
    PSI_CATEGORIES.forEach((c) => params.append("category", c));
    const apiKey = getPageSpeedApiKey();
    if (apiKey) params.set("key", apiKey);

    const res = await fetch(`${PSI_API}?${params}`, {
      cache: "no-store",
      signal,
    });

    if (res.status === 429) {
      console.error(`PSI API quota error (${strategy}):`, res.status);
      return { result: null, errorCode: "PSI_QUOTA" };
    }
    if ([400, 401, 403].includes(res.status)) {
      console.error(`PSI API auth error (${strategy}):`, res.status);
      return { result: null, errorCode: "PSI_AUTH" };
    }
    if (!res.ok) {
      console.error(`PSI API error (${strategy}):`, res.status);
      return { result: null, errorCode: "PSI_FETCH_FAILED" };
    }

    const json = (await res.json()) as LighthouseApiResponse;
    const result = parsePSIResponse(json, target);
    if (!result) {
      console.error(`PSI invalid response (${strategy})`);
      return { result: null, errorCode: "PSI_INVALID" };
    }
    measured = true;
    return { result };
  } catch (e) {
    console.error(`PSI fetch error (${strategy}):`, e instanceof Error ? e.name : "UnknownError");
    return { result: null, errorCode: signal.aborted ? "PSI_TIMEOUT" : "PSI_FETCH_FAILED" };
  } finally {
    console.info("PSI measurement", {
      strategy,
      runKey,
      trigger,
      cachedFetchedAt,
      startedAt,
      durationMs: Date.now() - startedAt,
      measured,
    });
  }
}

async function measureAndSave(
  target: MeasurementTarget,
  trigger: "background" | "manual" | "cache-miss",
  cachedFetchedAt?: string,
): Promise<PSIResult> {
  const outcome = await fetchPSI(target, trigger, cachedFetchedAt);
  if (!outcome.result) {
    // 자동 측정 실패 시 당일 락을 해제하고 5분 쿨다운을 기록해 장애 복구 후 재시도를 허용한다.
    if (trigger !== "manual") {
      await writeAutoLock(target.lockKey, {
        retryAt: new Date(Date.now() + FAILURE_COOLDOWN_MS).toISOString(),
      }).catch(() => {});
    }
    throw new PageSpeedError(outcome.errorCode ?? "PSI_FETCH_FAILED");
  }

  const saved = await saveLatestResult(target, outcome.result);
  if (trigger !== "manual") {
    await writeAutoLock(target.lockKey, {
      day: getTodayKST(new Date(saved.fetchedAt)),
    }).catch(() => {});
  }
  return saved;
}

function startOrJoinMeasurement(
  target: MeasurementTarget,
  trigger: "background" | "manual" | "cache-miss",
  cachedFetchedAt?: string,
): Promise<PSIResult> {
  const existing = inFlight.get(target.runKey);
  if (existing) return existing;

  const measurement = measureAndSave(target, trigger, cachedFetchedAt).finally(() => {
    if (inFlight.get(target.runKey) === measurement) {
      inFlight.delete(target.runKey);
    }
  });
  inFlight.set(target.runKey, measurement);
  return measurement;
}

export async function fetchSingleStrategyPSI(
  target: MeasurementTarget,
  force: boolean,
  cacheOnly: boolean,
): Promise<SinglePSIResponse> {
  const { strategy, isHome, runKey } = target;
  if (!force) {
    let cached = await readLatestResult(target);
    if (!isHome) return { result: cached ?? null };
    let cachedDate = cached && getTodayKST(new Date(cached.fetchedAt));
    if (!cached) {
      // 데이터 정리 마이그레이션 전에도 기존 날짜별 결과를 표시한다.
      const { data: rows, error } = await getSupabaseAdmin()
        .from("api_cache")
        .select("key, data")
        .like("key", `psi-homepage-____-__-__-${strategy}`)
        .order("key", { ascending: false })
        .limit(1)
        .abortSignal(AbortSignal.timeout(DB_TIMEOUT_MS));
      if (error) throw error;
      cached = readCachedResult(rows?.[0]?.data, target);
      cachedDate = rows?.[0]?.key.slice("psi-homepage-".length, "psi-homepage-".length + 10);
    }

    if (cacheOnly) return { result: cached ?? null };

    if (cached?.strategy === strategy) {
      if (cachedDate === getTodayKST()) return { result: cached };
      const cachedFetchedAt = cached.fetchedAt;
      after(async () => {
        if (inFlight.has(runKey)) return;
        try {
          const claim = await claimAutoDay(target);
          if (claim.status === "claimed") {
            await startOrJoinMeasurement(target, "background", cachedFetchedAt);
          }
        } catch (error) {
          console.error(`PSI background refresh error (${strategy}):`, error);
        }
      });
      return { result: cached, stale: true };
    }

    const active = inFlight.get(runKey);
    if (active) {
      return { result: await active };
    }

    const claim = await claimAutoDay(target);
    if (claim.status === "fresh") {
      return { result: claim.result };
    }
    if (claim.status === "cooldown" || claim.status === "claimed_elsewhere") {
      throw new Error("PSI_COOLDOWN");
    }

    const measurement = startOrJoinMeasurement(target, "cache-miss");
    after(async () => {
      await measurement.catch(() => {});
    });
    return { result: await measurement };
  }

  const active = inFlight.get(runKey);
  if (active) {
    return { result: await active };
  }

  // DB 장애 상태에서는 외부 PSI 호출 전에 차단한다.
  await readLatestResult(target);

  const measurement = startOrJoinMeasurement(target, "manual");
  after(async () => {
    await measurement.catch(() => {});
  });
  return { result: await measurement };
}

import { setTimeout as delay } from "node:timers/promises";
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
const WAIT_TIMEOUT_MS = 90_000;
const DB_TIMEOUT_MS = 10_000;
const POLL_INTERVAL_MS = 2_000;

export interface SinglePSIResponse {
  result: PSIResult | null;
  stale?: boolean;
}

type MeasurementClaim =
  | { status: "claimed" | "running"; runId: string; startedAt: string }
  | { status: "fresh" | "cooldown" };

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
  };
}

export type MeasurementTarget = ReturnType<typeof measurementTarget>;

function readCachedResult(data: unknown, target: MeasurementTarget): PSIResult | undefined {
  const result = data as PSIResult | undefined;
  if (result?.strategy !== target.strategy) return undefined;
  if (!target.isHome && result.url !== target.url) return undefined;
  const { strategy, fetchedAt, url, categories, audits } = result;
  return { strategy, fetchedAt, url, categories, audits };
}

async function fetchPSI(
  target: MeasurementTarget,
  trigger: "background" | "manual" | "cache-miss",
  runId: string,
  cachedFetchedAt?: string,
): Promise<PSIResult | null> {
  const { strategy, url, runKey } = target;
  const startedAt = Date.now();
  let measured = false;
  console.info("PSI measurement started", { strategy, runKey, trigger, runId, cachedFetchedAt, startedAt });
  try {
    const auditUrl = new URL(url);
    auditUrl.searchParams.set(PERFORMANCE_AUDIT_PARAM, "1");
    const params = new URLSearchParams({ url: auditUrl.href, strategy, fields: "lighthouseResult" });
    PSI_CATEGORIES.forEach((c) => params.append("category", c));
    const apiKey = getPageSpeedApiKey();
    if (apiKey) params.set("key", apiKey);

    const res = await fetch(`${PSI_API}?${params}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(MEASUREMENT_TIMEOUT_MS),
    });

    if (!res.ok) {
      console.error(`PSI API error (${strategy}):`, res.status);
      return null;
    }

    const json = (await res.json()) as LighthouseApiResponse;
    const result = parsePSIResponse(json, target);
    measured = true;
    return result;
  } catch (e) {
    console.error(`PSI fetch error (${strategy}):`, e instanceof Error ? e.name : "UnknownError");
    return null;
  } finally {
    console.info("PSI measurement", {
      strategy,
      runKey,
      trigger,
      runId,
      cachedFetchedAt,
      startedAt,
      durationMs: Date.now() - startedAt,
      measured,
    });
  }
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

async function claimMeasurement(runKey: string, manual: boolean) {
  const { data, error } = await getSupabaseAdmin()
    .rpc("claim_pagespeed_measurement", { p_strategy: runKey, p_manual: manual })
    .abortSignal(AbortSignal.timeout(DB_TIMEOUT_MS));
  if (error) throw error;
  return data as MeasurementClaim;
}

async function measureAndSave(
  target: MeasurementTarget,
  trigger: "background" | "manual" | "cache-miss",
  runId: string,
  cachedFetchedAt?: string,
) {
  const result = await fetchPSI(target, trigger, runId, cachedFetchedAt);
  const { data: finished, error } = await getSupabaseAdmin()
    .rpc("finish_pagespeed_measurement", {
      p_strategy: target.runKey,
      p_run_id: runId,
      p_result: result,
    })
    .abortSignal(AbortSignal.timeout(DB_TIMEOUT_MS));
  if (error) throw error;
  if (!finished || !result) throw new Error("PSI_FETCH_FAILED");
  return result;
}

async function waitForMeasurement(
  target: MeasurementTarget,
  runId: string,
  startedAt: string,
  requestSignal: AbortSignal,
) {
  const deadline = Date.now() + WAIT_TIMEOUT_MS;
  const signal = AbortSignal.any([requestSignal, AbortSignal.timeout(WAIT_TIMEOUT_MS)]);

  while (Date.now() < deadline) {
    const { data: run, error } = await getSupabaseAdmin()
      .from("pagespeed_measurement_runs")
      .select("run_id, expires_at, retry_at, last_success_at")
      .eq("strategy", target.runKey)
      .abortSignal(AbortSignal.any([signal, AbortSignal.timeout(DB_TIMEOUT_MS)]))
      .maybeSingle();
    if (error) throw error;

    const joinedRunFinished = run?.run_id === runId && !run.expires_at && !run.retry_at;
    const newerResultExists = run?.last_success_at && Date.parse(run.last_success_at) > Date.parse(startedAt);
    if (joinedRunFinished || newerResultExists) {
      const result = await readLatestResult(target);
      if (result) return result;
      throw new Error("PSI_FETCH_FAILED");
    }

    if (run?.run_id !== runId || !run.expires_at || Date.parse(run.expires_at) <= Date.now()) {
      throw new Error("PSI_FETCH_FAILED");
    }

    await delay(Math.min(POLL_INTERVAL_MS, deadline - Date.now()), undefined, { signal });
  }

  throw new Error("PSI_WAIT_TIMEOUT");
}

export async function fetchSingleStrategyPSI(
  target: MeasurementTarget,
  force: boolean,
  requestSignal: AbortSignal,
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
        try {
          const claim = await claimMeasurement(runKey, false);
          if (claim.status === "claimed") {
            await measureAndSave(target, "background", claim.runId, cachedFetchedAt);
          }
        } catch (error) {
          console.error(`PSI background refresh error (${strategy}):`, error);
        }
      });
      return { result: cached, stale: true };
    }
  }

  const claim = await claimMeasurement(runKey, force);
  switch (claim.status) {
    case "claimed":
      return { result: await measureAndSave(target, force ? "manual" : "cache-miss", claim.runId) };
    case "running":
      return { result: await waitForMeasurement(target, claim.runId, claim.startedAt, requestSignal) };
    case "fresh": {
      const result = await readLatestResult(target);
      if (result) return { result };
      throw new Error("PSI_FETCH_FAILED");
    }
    case "cooldown":
      throw new Error("PSI_COOLDOWN");
  }
}

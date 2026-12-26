import { cache } from "react";
import { getTodayKST } from "./date";
import {
  normalizeHolidayDisplayName,
  type DynamicHolidayMap,
  type HolidaySyncSource,
  type SiteHolidays,
} from "./korean-holidays";
import { siteConfigSource } from "./site-config-local";
import {
  expireSiteConfigCache,
  getSiteHolidays,
  getSiteHolidaysDraft,
  updateSiteHolidays,
} from "./site-config-supabase";

export type { HolidaySyncSource };
export type SyncedHolidaysResult = SiteHolidays;
export type HolidaySyncFailureReason = "missing_key" | "timeout" | "api_error" | "empty_response";

export interface LiveHolidaysFetchResult extends SyncedHolidaysResult {
  failureReason?: HolidaySyncFailureReason;
  failureDetail?: string;
}

const FETCH_TIMEOUT_MS = 5_000;

const KASI_REST_DE_ENDPOINT =
  "https://apis.data.go.kr/B090041/openapi/service/SpcdeInfoService/getRestDeInfo";

function normalizeYmdDigits(digits: string): string | null {
  const clean = digits.trim();
  if (!/^\d{8}$/.test(clean)) return null;
  return `${clean.slice(0, 4)}-${clean.slice(4, 6)}-${clean.slice(6, 8)}`;
}

/** 한국천문연구원 특일 정보(getRestDeInfo) JSON 응답에서 공휴일만 추출한다. */
export function parseKasiHolidayResponse(payload: unknown): DynamicHolidayMap {
  const result: DynamicHolidayMap = {};
  const body = (payload as { response?: { body?: { items?: { item?: unknown } | string } } })
    ?.response?.body;
  const rawItems = typeof body?.items === "object" && body.items !== null
    ? body.items.item
    : undefined;
  const items = Array.isArray(rawItems) ? rawItems : rawItems ? [rawItems] : [];

  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    const record = item as { isHoliday?: unknown; locdate?: unknown; dateName?: unknown };
    if (String(record.isHoliday ?? "").toUpperCase() !== "Y") continue;
    const ymd = normalizeYmdDigits(String(record.locdate ?? ""));
    const name = normalizeHolidayDisplayName(String(record.dateName ?? ""));
    if (ymd && name) {
      result[ymd] = result[ymd] && !result[ymd].includes(name)
        ? `${result[ymd]} · ${name}`
        : name;
    }
  }
  return result;
}

async function fetchKasiYearHolidays(year: number, serviceKey: string): Promise<DynamicHolidayMap> {
  const encodedKey = serviceKey.includes("%") ? serviceKey : encodeURIComponent(serviceKey);
  const url = `${KASI_REST_DE_ENDPOINT}?solYear=${year}&numOfRows=50&_type=json&serviceKey=${encodedKey}`;
  const response = await fetch(url, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(`KASI holiday API HTTP ${response.status}`);
  }
  const json: unknown = await response.json();
  return parseKasiHolidayResponse(json);
}

function collectPresentYears(holidays: DynamicHolidayMap): number[] {
  const set = new Set<number>();
  for (const date of Object.keys(holidays)) {
    const year = Number(date.slice(0, 4));
    if (Number.isInteger(year)) set.add(year);
  }
  return Array.from(set).sort((a, b) => a - b);
}

/** 올해~내후년 대한민국 공휴일(법정·대체·임시공휴일)을 KASI 특일정보 API에서 실시간 조회한다. */
export async function fetchSyncedKoreanHolidaysLive(
  now = new Date(),
): Promise<LiveHolidaysFetchResult> {
  const currentYear = Number(getTodayKST(now).slice(0, 4));
  const targetYears = [currentYear, currentYear + 1, currentYear + 2];
  const serviceKey = process.env.DATA_GO_KR_SERVICE_KEY?.trim();

  if (!serviceKey) {
    console.warn("[korean-holidays] DATA_GO_KR_SERVICE_KEY is not set; skipping KASI sync.");
    return {
      holidays: {},
      source: "static",
      syncedAt: null,
      years: [],
      failureReason: "missing_key",
    };
  }

  let failureReason: HolidaySyncFailureReason = "empty_response";
  let failureDetail: string | undefined;

  try {
    const perYear = await Promise.all(
      targetYears.map((year) =>
        fetchKasiYearHolidays(year, serviceKey).catch((err) => {
          // 아직 미공개된 내후년 연도 오류는 무시하되 올해/내년은 상위에서 검증한다.
          if (year === currentYear) throw err;
          return {} as DynamicHolidayMap;
        }),
      ),
    );
    const merged: DynamicHolidayMap = Object.assign({}, ...perYear);
    const years = collectPresentYears(merged);
    if (years.includes(currentYear) && Object.keys(merged).length > 0) {
      return {
        holidays: merged,
        source: "kasi",
        syncedAt: new Date().toISOString(),
        years,
      };
    }
    failureDetail = years.length === 0 ? "no holidays returned" : `missing currentYear ${currentYear}`;
  } catch (error) {
    const isTimeout = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    failureReason = isTimeout ? "timeout" : "api_error";
    failureDetail = error instanceof Error ? error.message : "unknown";
    console.warn(
      "[korean-holidays] KASI API sync failed; keeping existing cached holidays:",
      failureDetail,
    );
  }

  return {
    holidays: {},
    source: "static",
    syncedAt: null,
    years: [],
    failureReason,
    ...(failureDetail ? { failureDetail } : {}),
  };
}

/**
 * 새 공휴일 응답을 기존 Supabase 캐시와 안전하게 병합한다.
 * - 새 응답에 포함된 연도는 새 응답으로 교체한다.
 * - 올해 이상 연도 중 새 응답에 없는 연도는 기존 캐시 값을 보존한다(미공개 연도/일시 누락 방어).
 */
export function mergeHolidaySnapshots(
  existing: DynamicHolidayMap,
  incoming: DynamicHolidayMap,
  currentYear: number,
): DynamicHolidayMap {
  const incomingYears = new Set(collectPresentYears(incoming));
  const merged: DynamicHolidayMap = {};

  for (const [date, name] of Object.entries(existing)) {
    const year = Number(date.slice(0, 4));
    if (!Number.isInteger(year) || year < currentYear) continue;
    if (!incomingYears.has(year)) {
      merged[date] = name;
    }
  }

  for (const [date, name] of Object.entries(incoming)) {
    const year = Number(date.slice(0, 4));
    if (!Number.isInteger(year) || year < currentYear) continue;
    merged[date] = name;
  }

  return Object.fromEntries(
    Object.entries(merged).sort(([a], [b]) => a.localeCompare(b)),
  );
}

/** KASI 특일정보 API에서 공휴일을 받아 Supabase `site_config.holidays` 단일 원천에 저장한다. */
export async function syncKoreanHolidaysToSupabase(
  updatedBy: string,
  now = new Date(),
): Promise<{
  ok: boolean;
  data: SyncedHolidaysResult;
  preservedPrevious?: boolean;
  reason?: HolidaySyncFailureReason;
  detail?: string;
}> {
  const fetched = await fetchSyncedKoreanHolidaysLive(now);
  const currentYear = Number(getTodayKST(now).slice(0, 4));

  if (fetched.source === "static" || Object.keys(fetched.holidays).length === 0) {
    const fallbackBase: SyncedHolidaysResult = {
      holidays: fetched.holidays,
      source: fetched.source,
      syncedAt: fetched.syncedAt,
      years: fetched.years,
    };
    const existing = await getSiteHolidaysDraft().catch(() => fallbackBase);
    return {
      ok: false,
      data: existing,
      preservedPrevious: Object.keys(existing.holidays).length > 0,
      ...(fetched.failureReason ? { reason: fetched.failureReason } : {}),
      ...(fetched.failureDetail ? { detail: fetched.failureDetail } : {}),
    };
  }

  const existing = await getSiteHolidaysDraft().catch(() => null);
  const mergedHolidays = mergeHolidaySnapshots(
    existing?.holidays ?? {},
    fetched.holidays,
    currentYear,
  );
  const nextData: SyncedHolidaysResult = {
    holidays: mergedHolidays,
    source: fetched.source,
    syncedAt: fetched.syncedAt ?? new Date().toISOString(),
    years: collectPresentYears(mergedHolidays),
  };

  await updateSiteHolidays(nextData, updatedBy);
  return { ok: true, data: nextData };
}

/**
 * 공개 페이지·내부 API·관리자 화면에서 사용하는 단일 원천 공휴일 조회 함수.
 * - snapshot/fixture 모드: 로컬 스냅샷 또는 테스트 픽스처를 네트워크 없이 반환한다.
 * - live 모드: Supabase `site_config.holidays`를 읽으며, 최초 미초기화 상태일 때만 1회 실시간 조회로 보완한다.
 */
export const getSyncedKoreanHolidays = cache(async (): Promise<SyncedHolidaysResult> => {
  const stored = await getSiteHolidays();
  if (siteConfigSource() !== "live" || Object.keys(stored.holidays).length > 0) {
    return stored;
  }

  // 최초 1회 부트스트랩: Supabase에 아직 holidays row가 없으면 실시간 조회 후 저장을 시도한다.
  try {
    const live = await fetchSyncedKoreanHolidaysLive();
    if (live.source !== "static" && Object.keys(live.holidays).length > 0) {
      await updateSiteHolidays(live, "auto-bootstrap").catch(() => {
        // 쓰기 실패 시에도 이번 요청의 실시간 결과는 그대로 반환한다.
      });
      return live;
    }
  } catch {
    // 조회 실패 시 빈 폴백 유지
  }

  return stored;
});

export function revalidateKoreanHolidaysCache() {
  expireSiteConfigCache("holidays");
}

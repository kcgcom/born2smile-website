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

const FETCH_TIMEOUT_MS = 5_000;

const KASI_REST_DE_ENDPOINT =
  "https://apis.data.go.kr/B090041/openapi/service/SpcdeInfoService/getRestDeInfo";
const GOOGLE_OFFICIAL_KR_HOLIDAY_ICS =
  "https://calendar.google.com/calendar/ical/ko.south_korea.official%23holiday%40group.v.calendar.google.com/public/basic.ics";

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

/** Google Calendar 대한민국 공식 공휴일 ICS에서 지정 연도의 공휴일을 추출한다. */
export function parseKoreanHolidayIcs(icsText: string, allowedYears: number[]): DynamicHolidayMap {
  const allowed = new Set(allowedYears.map(String));
  const result: DynamicHolidayMap = {};
  const unfolded = icsText.replace(/\r\n[ \t]/g, "").replace(/\n[ \t]/g, "");
  const events = unfolded.split("BEGIN:VEVENT").slice(1);

  for (const rawEvent of events) {
    const body = rawEvent.split("END:VEVENT")[0] ?? "";
    const lines = body.split(/\r?\n/);
    let startYmd: string | null = null;
    let endYmd: string | null = null;
    let summary = "";
    let description = "";

    for (const line of lines) {
      if (line.startsWith("DTSTART")) {
        const value = line.slice(line.indexOf(":") + 1);
        startYmd = normalizeYmdDigits(value.slice(0, 8));
      } else if (line.startsWith("DTEND")) {
        const value = line.slice(line.indexOf(":") + 1);
        endYmd = normalizeYmdDigits(value.slice(0, 8));
      } else if (line.startsWith("SUMMARY")) {
        summary = normalizeHolidayDisplayName(line.slice(line.indexOf(":") + 1));
      } else if (line.startsWith("DESCRIPTION")) {
        description = line.slice(line.indexOf(":") + 1).trim();
      }
    }

    if (!startYmd || !summary) continue;
    // 비공휴일 기념일 혼입 방어: 설명이 명시된 경우 기념일/관측일만 있는 항목은 제외
    if (description && !description.includes("공휴일") && /(기념일|관측일|Observance)/i.test(description)) {
      continue;
    }

    const startDate = new Date(`${startYmd}T00:00:00Z`);
    const endDate = endYmd ? new Date(`${endYmd}T00:00:00Z`) : new Date(startDate.getTime() + 86_400_000);
    const daySpan = Math.max(
      1,
      Math.min(10, Math.round((endDate.getTime() - startDate.getTime()) / 86_400_000)),
    );

    for (let offset = 0; offset < daySpan; offset += 1) {
      const ymd = new Date(startDate.getTime() + offset * 86_400_000).toISOString().slice(0, 10);
      if (!allowed.has(ymd.slice(0, 4))) continue;
      result[ymd] = result[ymd] && !result[ymd].includes(summary)
        ? `${result[ymd]} · ${summary}`
        : summary;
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

async function fetchGoogleKoreanHolidays(years: number[]): Promise<DynamicHolidayMap> {
  const response = await fetch(GOOGLE_OFFICIAL_KR_HOLIDAY_ICS, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(`Google holiday ICS HTTP ${response.status}`);
  }
  const text = await response.text();
  return parseKoreanHolidayIcs(text, years);
}

function collectPresentYears(holidays: DynamicHolidayMap): number[] {
  const set = new Set<number>();
  for (const date of Object.keys(holidays)) {
    const year = Number(date.slice(0, 4));
    if (Number.isInteger(year)) set.add(year);
  }
  return Array.from(set).sort((a, b) => a - b);
}

/** 올해~내후년 대한민국 공휴일(법정·대체·임시공휴일)을 KASI(폴백: Google ICS)에서 실시간 조회한다. */
export async function fetchSyncedKoreanHolidaysLive(
  now = new Date(),
): Promise<SyncedHolidaysResult> {
  const currentYear = Number(getTodayKST(now).slice(0, 4));
  const targetYears = [currentYear, currentYear + 1, currentYear + 2];
  const serviceKey = process.env.DATA_GO_KR_SERVICE_KEY?.trim();

  if (serviceKey) {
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
    } catch (error) {
      console.warn(
        "[korean-holidays] KASI API sync failed; falling back to Google official ICS:",
        error instanceof Error ? error.message : "unknown",
      );
    }
  }

  try {
    const merged = await fetchGoogleKoreanHolidays(targetYears);
    const years = collectPresentYears(merged);
    if (years.includes(currentYear) && Object.keys(merged).length > 0) {
      return {
        holidays: merged,
        source: "google-ics",
        syncedAt: new Date().toISOString(),
        years,
      };
    }
  } catch (error) {
    console.warn(
      "[korean-holidays] Google ICS sync failed; keeping existing cached holidays:",
      error instanceof Error ? error.message : "unknown",
    );
  }

  return {
    holidays: {},
    source: "static",
    syncedAt: null,
    years: [],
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

/** KASI(폴백: Google ICS)에서 공휴일을 받아 Supabase `site_config.holidays` 단일 원천에 저장한다. */
export async function syncKoreanHolidaysToSupabase(
  updatedBy: string,
  now = new Date(),
): Promise<{
  ok: boolean;
  data: SyncedHolidaysResult;
  preservedPrevious?: boolean;
}> {
  const fetched = await fetchSyncedKoreanHolidaysLive(now);
  const currentYear = Number(getTodayKST(now).slice(0, 4));

  if (fetched.source === "static" || Object.keys(fetched.holidays).length === 0) {
    const existing = await getSiteHolidaysDraft().catch(() => fetched);
    return {
      ok: false,
      data: existing,
      preservedPrevious: Object.keys(existing.holidays).length > 0,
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

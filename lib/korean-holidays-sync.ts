import { cache } from "react";
import { unstable_cache } from "next/cache";
import {
  IMMEDIATE_REVALIDATE_PROFILE,
  safeRevalidateTag,
} from "./cache-tags";
import { getTodayKST } from "./date";
import type { DynamicHolidayMap } from "./korean-holidays";
import { siteConfigSource } from "./site-config-local";

export const CACHE_TAG_KOREAN_HOLIDAYS = "korean-holidays";
const CACHE_TTL_SECONDS = 12 * 60 * 60; // 12시간
const FETCH_TIMEOUT_MS = 5_000;

const KASI_REST_DE_ENDPOINT =
  "https://apis.data.go.kr/B090041/openapi/service/SpcdeInfoService/getRestDeInfo";
const GOOGLE_OFFICIAL_KR_HOLIDAY_ICS =
  "https://calendar.google.com/calendar/ical/ko.south_korea.official%23holiday%40group.v.calendar.google.com/public/basic.ics";

export type HolidaySyncSource = "kasi" | "google-ics" | "static";

export interface SyncedHolidaysResult {
  holidays: DynamicHolidayMap;
  source: HolidaySyncSource;
  syncedAt: string | null;
  years: number[];
}

function normalizeYmdDigits(digits: string): string | null {
  const clean = digits.trim();
  if (!/^\d{8}$/.test(clean)) return null;
  return `${clean.slice(0, 4)}-${clean.slice(4, 6)}-${clean.slice(6, 8)}`;
}

function normalizeHolidayName(raw: string): string {
  return raw
    .replace(/\\,/g, ",")
    .replace(/\\;/g, ";")
    .replace(/\\n/g, " ")
    .replace(/\s+/g, " ")
    .trim();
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
    const name = normalizeHolidayName(String(record.dateName ?? ""));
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
        summary = normalizeHolidayName(line.slice(line.indexOf(":") + 1));
      } else if (line.startsWith("DESCRIPTION")) {
        description = normalizeHolidayName(line.slice(line.indexOf(":") + 1));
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

/** 올해·내년 대한민국 공휴일(임시공휴일 포함)을 실시간 조회한다. */
export async function fetchSyncedKoreanHolidaysLive(
  now = new Date(),
): Promise<SyncedHolidaysResult> {
  const currentYear = Number(getTodayKST(now).slice(0, 4));
  const years = [currentYear, currentYear + 1];
  const serviceKey = process.env.DATA_GO_KR_SERVICE_KEY?.trim();

  if (serviceKey) {
    try {
      const perYear = await Promise.all(
        years.map((year) => fetchKasiYearHolidays(year, serviceKey)),
      );
      const merged: DynamicHolidayMap = Object.assign({}, ...perYear);
      if (Object.keys(merged).length > 0) {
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
    const merged = await fetchGoogleKoreanHolidays(years);
    if (Object.keys(merged).length > 0) {
      return {
        holidays: merged,
        source: "google-ics",
        syncedAt: new Date().toISOString(),
        years,
      };
    }
  } catch (error) {
    console.warn(
      "[korean-holidays] Google ICS sync failed; using static holiday table:",
      error instanceof Error ? error.message : "unknown",
    );
  }

  return {
    holidays: {},
    source: "static",
    syncedAt: null,
    years,
  };
}

const getCachedKoreanHolidaysLive = cache(
  unstable_cache(
    async () => {
      const result = await fetchSyncedKoreanHolidaysLive();
      // 외부 동기화가 모두 실패한 경우 빈 폴백을 12시간 캐시에 고착하지 않는다.
      if (result.source === "static") {
        throw new Error("Korean holiday upstream sync unavailable");
      }
      return result;
    },
    ["korean-holidays-sync-v1"],
    { revalidate: CACHE_TTL_SECONDS, tags: [CACHE_TAG_KOREAN_HOLIDAYS] },
  ),
);

/** 공개 페이지·관리자 화면에서 사용하는 캐시된 공휴일 동기화 조회 함수 */
export const getSyncedKoreanHolidays = cache(async (): Promise<SyncedHolidaysResult> => {
  const currentYear = Number(getTodayKST().slice(0, 4));
  const years = [currentYear, currentYear + 1];

  // 개발 스냅샷·테스트 fixture·오프라인 빌드에서는 외부 네트워크를 호출하지 않는다.
  if (siteConfigSource() !== "live") {
    return {
      holidays: {},
      source: "static",
      syncedAt: null,
      years,
    };
  }

  try {
    return await getCachedKoreanHolidaysLive();
  } catch {
    return {
      holidays: {},
      source: "static",
      syncedAt: null,
      years,
    };
  }
});

export function revalidateKoreanHolidaysCache() {
  return safeRevalidateTag(
    CACHE_TAG_KOREAN_HOLIDAYS,
    "korean-holidays-sync",
    IMMEDIATE_REVALIDATE_PROFILE,
  );
}

import type { SiteHours } from "./site-config-supabase";

/** 공휴일 맵 (YYYY-MM-DD → 공휴일명) */
export type DynamicHolidayMap = Record<string, string>;

export type HolidaySyncSource = "kasi" | "google-ics" | "static";

export interface SiteHolidays {
  holidays: DynamicHolidayMap;
  source: HolidaySyncSource;
  syncedAt: string | null;
  years: number[];
}

/**
 * KASI / Google 공식 공휴일 명칭을 환자에게 친숙한 한국어 표기로 정규화한다.
 * 예: "1월1일" → "신정", "기독탄신일" → "성탄절", "대체공휴일(노동절)" → "노동절 대체공휴일"
 */
export function normalizeHolidayDisplayName(raw: string): string {
  const trimmed = raw
    .replace(/\\,/g, ",")
    .replace(/\\;/g, ";")
    .replace(/\\n/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!trimmed) return "";

  const substituteParen = trimmed.match(/^대체공휴일\((.+)\)$/);
  if (substituteParen) {
    const base = normalizeHolidayDisplayName(substituteParen[1]);
    return base ? `${base} 대체공휴일` : "대체공휴일";
  }

  const googleSubstitute = trimmed.match(/^쉬는 날\s+(.+)$/);
  if (googleSubstitute) {
    const base = normalizeHolidayDisplayName(googleSubstitute[1]);
    return base ? `${base} 대체공휴일` : "대체공휴일";
  }

  const normalizedPart = (part: string): string => {
    const value = part.trim();
    switch (value) {
      case "1월1일":
      case "새해첫날":
        return "신정";
      case "기독탄신일":
      case "크리스마스":
        return "성탄절";
      case "전국동시지방선거":
        return "지방선거일";
      default:
        return value;
    }
  };

  if (trimmed.includes(" · ")) {
    return trimmed
      .split(" · ")
      .map(normalizedPart)
      .filter(Boolean)
      .join(" · ");
  }

  return normalizedPart(trimmed);
}

/**
 * KST 달력 날짜(YYYY-MM-DD)가 단일 원천 공휴일 맵(holidays)에 포함되면 공휴일명을 반환한다.
 */
export function getKoreanHoliday(
  ymd: string,
  holidays?: DynamicHolidayMap | null,
): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return null;
  const name = holidays?.[ymd]?.trim();
  return name || null;
}

/** 병원 설정에 공휴일 휴진 정책이 활성화되어 있는지 판별한다. */
export function isPublicHolidayAutoCloseEnabled(hours: Pick<SiteHours, "closedDays">): boolean {
  return hours.closedDays.includes("공휴일");
}

/**
 * 테스트(fixture 모드) 전용 최소 공휴일 픽스처.
 * 운영(live)과 스냅샷(snapshot) 모드에서는 사용하지 않고 Supabase `site_config.holidays`만 사용한다.
 */
export const FIXTURE_KOREAN_HOLIDAYS: DynamicHolidayMap = {
  "2026-03-02": "삼일절 대체공휴일",
  "2026-05-01": "노동절",
  "2026-07-17": "제헌절",
  "2026-12-25": "성탄절",
  "2027-01-01": "신정",
  "2027-05-03": "노동절 대체공휴일",
};

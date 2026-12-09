import type { SiteHours } from "./site-config-supabase";

/** 연도별 음력·대체공휴일 테이블 지원 마지막 연도 */
export const HOLIDAY_COVERAGE_END_YEAR = 2030;

/** 동적으로 동기화된 공휴일 맵 (YYYY-MM-DD → 공휴일명) */
export type DynamicHolidayMap = Record<string, string>;

/** 매년 반복되는 양력 고정 휴일 (법정 공휴일 8일 + 근로자의 날 5월 1일) */
const FIXED_SOLAR_HOLIDAYS: Record<string, string> = {
  "01-01": "신정",
  "03-01": "삼일절",
  "05-01": "근로자의 날",
  "05-05": "어린이날",
  "06-06": "현충일",
  "08-15": "광복절",
  "10-03": "개천절",
  "10-09": "한글날",
  "12-25": "성탄절",
};

/**
 * 음력 기반 공휴일(설날·부처님오신날·추석), 대체공휴일, 확정된 법정 선거일 (2026~2030).
 * 갑작스러운 정부 지정 임시공휴일은 동적 공휴일 동기화(천문연구원 API / Google 공식 공휴일) 또는
 * 관리자 휴진일 예외(exceptions)·긴급 공지로 반영한다.
 */
const YEARLY_HOLIDAYS: Record<string, string> = {
  // 2026년
  "2026-02-16": "설날 연휴",
  "2026-02-17": "설날",
  "2026-02-18": "설날 연휴",
  "2026-03-02": "삼일절 대체공휴일",
  "2026-05-24": "부처님오신날",
  "2026-05-25": "부처님오신날 대체공휴일",
  "2026-06-03": "지방선거일",
  "2026-08-17": "광복절 대체공휴일",
  "2026-09-24": "추석 연휴",
  "2026-09-25": "추석",
  "2026-09-26": "추석 연휴",
  "2026-10-05": "개천절 대체공휴일",

  // 2027년
  "2027-02-06": "설날 연휴",
  "2027-02-07": "설날",
  "2027-02-08": "설날 연휴",
  "2027-02-09": "설날 대체공휴일",
  "2027-05-13": "부처님오신날",
  "2027-08-16": "광복절 대체공휴일",
  "2027-09-14": "추석 연휴",
  "2027-09-15": "추석",
  "2027-09-16": "추석 연휴",
  "2027-10-04": "개천절 대체공휴일",
  "2027-10-11": "한글날 대체공휴일",
  "2027-12-27": "성탄절 대체공휴일",

  // 2028년
  "2028-01-25": "설날 연휴",
  "2028-01-26": "설날",
  "2028-01-27": "설날 연휴",
  "2028-04-12": "국회의원선거일",
  "2028-05-02": "부처님오신날",
  "2028-10-02": "추석 연휴",
  "2028-10-03": "추석 · 개천절",
  "2028-10-04": "추석 연휴",
  "2028-10-05": "추석 대체공휴일",

  // 2029년
  "2029-02-12": "설날 연휴",
  "2029-02-13": "설날",
  "2029-02-14": "설날 연휴",
  "2029-05-07": "어린이날 대체공휴일",
  "2029-05-20": "부처님오신날",
  "2029-05-21": "부처님오신날 대체공휴일",
  "2029-09-21": "추석 연휴",
  "2029-09-22": "추석",
  "2029-09-23": "추석 연휴",
  "2029-09-24": "추석 대체공휴일",

  // 2030년
  "2030-02-01": "설날 연휴",
  "2030-02-02": "설날",
  "2030-02-03": "설날 연휴",
  "2030-02-04": "설날 대체공휴일",
  "2030-05-06": "어린이날 대체공휴일",
  "2030-05-09": "부처님오신날",
  "2030-09-11": "추석 연휴",
  "2030-09-12": "추석",
  "2030-09-13": "추석 연휴",
};

/** 내장 정적 테이블 기준으로 공휴일·근로자의 날 여부를 조회한다. */
export function getStaticKoreanHoliday(ymd: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return null;
  if (YEARLY_HOLIDAYS[ymd]) return YEARLY_HOLIDAYS[ymd];
  return FIXED_SOLAR_HOLIDAYS[ymd.slice(5)] ?? null;
}

/**
 * KST 달력 날짜(YYYY-MM-DD)가 공휴일(법정·임시·근로자의 날)이면 휴일명을 반환한다.
 * 기존 법정 공휴일은 내장 테이블의 친숙한 명칭(신정·성탄절·근로자의 날 등)을 유지하고,
 * 임시공휴일 및 2031년 이후 공휴일은 동적 동기화 맵(dynamicHolidays)에서 보완한다.
 */
export function getKoreanHoliday(
  ymd: string,
  dynamicHolidays?: DynamicHolidayMap | null,
): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return null;
  const staticName = getStaticKoreanHoliday(ymd);
  if (staticName) return staticName;
  const dynamic = dynamicHolidays?.[ymd]?.trim();
  return dynamic || null;
}

/** 정적 테이블에는 없으나 동적 동기화로 새로 감지된 임시공휴일인지 판별한다. */
export function isNewlyDetectedTemporaryHoliday(
  ymd: string,
  dynamicHolidays?: DynamicHolidayMap | null,
): boolean {
  if (!dynamicHolidays?.[ymd]?.trim()) return false;
  return getStaticKoreanHoliday(ymd) === null;
}

/** 오늘부터 지정 일수 이내에 새로 감지된 임시공휴일 목록을 날짜순으로 반환한다. */
export function listUpcomingTemporaryHolidays(
  todayYmd: string,
  dynamicHolidays?: DynamicHolidayMap | null,
  withinDays = 90,
): Array<{ date: string; name: string }> {
  if (!dynamicHolidays || !/^\d{4}-\d{2}-\d{2}$/.test(todayYmd)) return [];
  const start = new Date(`${todayYmd}T00:00:00Z`);
  const end = new Date(start.getTime() + withinDays * 86_400_000).toISOString().slice(0, 10);

  return Object.entries(dynamicHolidays)
    .filter(([date, name]) =>
      /^\d{4}-\d{2}-\d{2}$/.test(date)
      && Boolean(name.trim())
      && date >= todayYmd
      && date <= end
      && getStaticKoreanHoliday(date) === null,
    )
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, name]) => ({ date, name: name.trim() }));
}

/** 병원 설정에 공휴일 휴진 정책이 활성화되어 있는지 판별한다. */
export function isPublicHolidayAutoCloseEnabled(hours: Pick<SiteHours, "closedDays">): boolean {
  return hours.closedDays.includes("공휴일");
}

/** 공휴일 테이블 만료가 임박했는지(만료 연도 하반기 이후) 확인한다. */
export function isHolidayTableExpiringSoon(todayYmd: string): boolean {
  const year = Number(todayYmd.slice(0, 4));
  const month = Number(todayYmd.slice(5, 7));
  if (!Number.isFinite(year) || !Number.isFinite(month)) return false;
  return year > HOLIDAY_COVERAGE_END_YEAR || (year === HOLIDAY_COVERAGE_END_YEAR && month >= 7);
}

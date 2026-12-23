export type SeasonThemeId = "default" | "winter-night";

export interface SeasonSchedule {
  id: Exclude<SeasonThemeId, "default">;
  label: string;
  startMonth: number;
  startDay: number;
  endMonth: number;
  endDay: number;
}

/**
 * 매년 KST 기준으로 자동 활성화되는 시즌 테마 목록.
 * 새 시즌 테마(예: 봄, 명절 등)를 추가할 때 이 테이블에 기간을 등록한다.
 */
export const SEASON_THEME_SCHEDULES: readonly SeasonSchedule[] = [
  {
    id: "winter-night",
    label: "연말·성탄절 겨울 밤하늘",
    startMonth: 12,
    startDay: 15,
    endMonth: 12,
    endDay: 31,
  },
];

function getKstMonthDay(date: Date = new Date()): { month: number; day: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    month: "numeric",
    day: "numeric",
  }).formatToParts(date);

  const month = Number(parts.find((part) => part.type === "month")?.value);
  const day = Number(parts.find((part) => part.type === "day")?.value);
  return { month, day };
}

function isMonthDayInSchedule(month: number, day: number, schedule: SeasonSchedule): boolean {
  const current = month * 100 + day;
  const start = schedule.startMonth * 100 + schedule.startDay;
  const end = schedule.endMonth * 100 + schedule.endDay;

  if (start <= end) {
    return current >= start && current <= end;
  }
  // 연말~연초를 걸치는 기간(예: 12/28 ~ 1/3) 지원
  return current >= start || current <= end;
}

/**
 * KST 기준 현재 활성화된 시즌 테마 ID를 반환한다.
 */
export function resolveActiveSeasonThemeKst(date: Date = new Date()): SeasonThemeId {
  const { month, day } = getKstMonthDay(date);
  const matched = SEASON_THEME_SCHEDULES.find((schedule) =>
    isMonthDayInSchedule(month, day, schedule),
  );
  return matched ? matched.id : "default";
}

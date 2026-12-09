import type { PublicSiteHours, SiteHours } from "./site-config-supabase";
import { KST_OFFSET_MS as CLINIC_KST_OFFSET_MS, resolveClinicStatus } from "./clinic-status";

export const KST_OFFSET_MS = CLINIC_KST_OFFSET_MS;

/**
 * KST(한국 표준시) 기준 오늘 날짜를 YYYY-MM-DD 형식으로 반환합니다.
 * UTC 기준 new Date().toISOString().slice(0,10) 사용 시
 * KST 00:00~08:59 사이에 전날 날짜가 반환되는 문제를 방지합니다.
 */
export function getTodayKST(now = new Date()): string {
  return new Date(now.getTime() + KST_OFFSET_MS).toISOString().slice(0, 10);
}

/** YYYY-MM-DD 날짜에 일수를 더한 YYYY-MM-DD를 반환합니다(로컬 시간대 무관). */
export function addDaysYMD(ymd: string, days: number): string {
  const date = new Date(`${ymd}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** KST 기준 현재 기간과 직전 동일 길이 비교 기간을 계산합니다. */
export function getKstComparisonPeriod(days: number, endOffsetDays = -1, now = new Date()): {
  start: string;
  end: string;
  compareStart: string;
  compareEnd: string;
} {
  const end = addDaysYMD(getTodayKST(now), endOffsetDays);
  const start = addDaysYMD(end, -(days - 1));
  const compareEnd = addDaysYMD(start, -1);
  const compareStart = addDaysYMD(compareEnd, -(days - 1));
  return { start, end, compareStart, compareEnd };
}

const DATE_TIME_KST = new Intl.DateTimeFormat("ko-KR", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Seoul",
});

export function formatDateTimeKST(value: string | null): string {
  return value ? DATE_TIME_KST.format(new Date(value)) : "—";
}

export type ClinicStatus = "open" | "lunch" | "closed";

export interface ClinicStatusInfo {
  status: ClinicStatus;
  message: string;
}

/** 운영 진료시간과 날짜별 예외를 KST 기준으로 평가한다. */
export function getClinicStatus(hours: SiteHours | PublicSiteHours, now = new Date()): ClinicStatusInfo {
  const detail = resolveClinicStatus(hours, now);
  if (detail.status === "open" || detail.status === "closing_soon") {
    return { status: "open", message: detail.message };
  }
  if (detail.status === "lunch") {
    return { status: "lunch", message: detail.message };
  }
  const message = detail.reason === "exception_closed" && detail.nextOpenLabel
    ? detail.nextOpenLabel
    : detail.message;
  return { status: "closed", message };
}

import type { EmergencyNotice } from "./emergency-notice";
import {
  getKoreanHoliday,
  isPublicHolidayAutoCloseEnabled,
  type DynamicHolidayMap,
} from "./korean-holidays";
import type { PublicSiteHours, SiteHours } from "./site-config-supabase";
import { DAY_NAMES, DAYS, getIntervals } from "./clinic-hours";

export const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

const DAY_EN_TO_KO: Record<string, string> = Object.fromEntries(
  Object.entries(DAY_NAMES).map(([ko, en]) => [en, ko]),
);

const SHORT_WEEKDAY_KO = ["일", "월", "화", "수", "목", "금", "토"] as const;

/** 진료 마감 임박 안내 기준 (분) */
export const CLOSING_SOON_MINUTES = 30;

/** 진료 시작 전 준비 중 표시 기준 (분, 09:30 시작 기준 09:00) */
export const PREPARE_BEFORE_OPEN_MINUTES = 30;

function toMinutes(hhmm: string): number {
  const [hours, minutes] = hhmm.split(":").map(Number);
  return hours * 60 + minutes;
}

export type ClinicStatus = "open" | "closing_soon" | "lunch" | "closed" | "unknown";

export type ClinicStatusReason =
  | "regular_open"
  | "night_open"
  | "closing_soon"
  | "lunch"
  | "preparing"
  | "before_open"
  | "after_close"
  | "regular_closed"
  | "holiday"
  | "exception_closed"
  | "emergency_closed"
  | "emergency_hidden"
  | "unverified";

export interface UpcomingClinicNotice {
  date: string;
  label: string;
  open: boolean;
}

export interface WeeklyDayStatus {
  date: string;
  dayShortKo: string;
  open: boolean;
  isToday: boolean;
  isNight: boolean;
  shortStatus: "진료" | "야간" | "휴진";
  label: string;
}

export interface ClinicStatusDetail {
  status: ClinicStatus;
  reason: ClinicStatusReason;
  badgeLabel: string;
  summary: string;
  message: string;
  todayYmd: string;
  todayWeekdayKo: string;
  todayTimeLabel: string | null;
  todayIsOpen: boolean;
  todayHasLunch: boolean;
  holidayName: string | null;
  nextOpenLabel: string | null;
  upcomingException: UpcomingClinicNotice | null;
  weekSchedule: WeeklyDayStatus[];
  hideBadge: boolean;
  isPhoneLikelyAvailable: boolean;
}

export interface ResolveClinicStatusOptions {
  emergencyNotice?: EmergencyNotice | null;
  dynamicHolidays?: DynamicHolidayMap | null;
}

function getKstParts(now: Date) {
  const kst = new Date(now.getTime() + KST_OFFSET_MS);
  const ymd = kst.toISOString().slice(0, 10);
  const time = kst.toISOString().slice(11, 16);
  const weekdayIndex = kst.getUTCDay();
  const weekdayEn = DAYS[weekdayIndex];
  const weekdayKo = DAY_EN_TO_KO[weekdayEn] ?? "";
  return { kst, ymd, time, weekdayIndex, weekdayEn, weekdayKo };
}

export function formatKoreanTime(time: string): string {
  const [hours, minutes] = time.split(":").map(Number);
  return `${hours < 12 ? "오전" : "오후"} ${hours % 12 || 12}:${String(minutes).padStart(2, "0")}`;
}

function formatKoreanDateWithWeekday(ymd: string): string {
  const date = new Date(`${ymd}T00:00:00Z`);
  const month = date.getUTCMonth() + 1;
  const day = date.getUTCDate();
  const weekday = SHORT_WEEKDAY_KO[date.getUTCDay()];
  return `${month}월 ${day}일(${weekday})`;
}

interface DayEvaluation {
  intervals: Array<{ opens: string; closes: string }> | null;
  isException: boolean;
  exceptionNote?: string;
  holidayName: string | null;
  regularNote?: string;
  timeLabel: string | null;
  open: boolean;
}

/** 병원 기본 정책(공휴일 휴진)과 중복되는 법정·동적 공휴일 휴진 예외인지 판별한다. */
export function isRedundantPublicHolidayClosure(
  hours: Pick<SiteHours, "closedDays">,
  exception: Pick<SiteHours["exceptions"][number], "date" | "open">,
  dynamicHolidays?: DynamicHolidayMap | null,
): boolean {
  return (
    !exception.open
    && isPublicHolidayAutoCloseEnabled(hours)
    && getKoreanHoliday(exception.date, dynamicHolidays) !== null
  );
}

function addDaysIso(ymd: string, days: number): string {
  const date = new Date(`${ymd}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** 푸터에서 노출할 예정 임시 휴진·변경 진료 최대 기간 (일) */
export const FOOTER_EXCEPTION_HORIZON_DAYS = 30;

/**
 * 공개 UI("임시 휴진 · 변경 진료")에 표시할 실제 예외 일정만 추려 날짜순으로 반환한다.
 * - 정기휴일인 공휴일 휴진(open=false)은 제외한다(공휴일 단축·특별 진료 open=true는 유지).
 * - todayYmd가 주어지면 이미 지난 과거 날짜는 제외한다.
 * - todayYmd와 maxDaysAhead가 함께 주어지면 지정 일수 이내의 가까운 일정만 반환한다.
 */
export function getVisibleScheduleExceptions(
  hours: Pick<SiteHours, "closedDays" | "exceptions">,
  options?: {
    todayYmd?: string | null;
    dynamicHolidays?: DynamicHolidayMap | null;
    maxDaysAhead?: number | null;
  },
): SiteHours["exceptions"] {
  const todayYmd = options?.todayYmd ?? null;
  const dynamicHolidays = options?.dynamicHolidays ?? null;
  const maxDate =
    todayYmd && typeof options?.maxDaysAhead === "number" && options.maxDaysAhead >= 0
      ? addDaysIso(todayYmd, options.maxDaysAhead)
      : null;

  return hours.exceptions
    .filter((exception) => {
      if (isRedundantPublicHolidayClosure(hours, exception, dynamicHolidays)) return false;
      if (todayYmd && /^\d{4}-\d{2}-\d{2}$/.test(exception.date)) {
        if (exception.date < todayYmd) return false;
        if (maxDate && exception.date > maxDate) return false;
      }
      return true;
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}

function evaluateDay(
  hours: SiteHours,
  date: string,
  dynamicHolidays?: DynamicHolidayMap | null,
): DayEvaluation {
  const dayEn = DAYS[new Date(`${date}T00:00:00Z`).getUTCDay()];
  const holidayName = isPublicHolidayAutoCloseEnabled(hours)
    ? getKoreanHoliday(date, dynamicHolidays)
    : null;
  const exception = hours.exceptions.find((item) => item.date === date);
  if (exception && !isRedundantPublicHolidayClosure(hours, exception, dynamicHolidays)) {
    if (!exception.open) {
      return {
        intervals: [],
        isException: true,
        exceptionNote: exception.note?.trim() || undefined,
        holidayName,
        timeLabel: "임시 휴진",
        open: false,
      };
    }
    const intervals = getIntervals(exception.time, dayEn, hours.lunchTime).filter(
      (item) => item.opens < item.closes,
    );
    return {
      intervals: intervals.length ? intervals : null,
      isException: true,
      exceptionNote: exception.note?.trim() || undefined,
      holidayName,
      timeLabel: exception.note?.trim()
        ? `${exception.time} (${exception.note.trim()})`
        : exception.time || null,
      open: true,
    };
  }

  if (holidayName) {
    return {
      intervals: [],
      isException: false,
      holidayName,
      timeLabel: `${holidayName} 휴진`,
      open: false,
    };
  }

  const regular = hours.schedule.find((item) => DAY_NAMES[item.day] === dayEn);
  if (!regular) {
    return {
      intervals: null,
      isException: false,
      holidayName: null,
      timeLabel: null,
      open: false,
    };
  }
  if (!regular.open) {
    return {
      intervals: [],
      isException: false,
      holidayName: null,
      regularNote: regular.note?.trim() || undefined,
      timeLabel: "휴진",
      open: false,
    };
  }
  const intervals = getIntervals(regular.time, dayEn, hours.lunchTime).filter(
    (item) => item.opens < item.closes,
  );
  return {
    intervals: intervals.length ? intervals : null,
    isException: false,
    holidayName: null,
    regularNote: regular.note?.trim() || undefined,
    timeLabel: regular.note?.trim() ? `${regular.time} (${regular.note.trim()})` : regular.time,
    open: true,
  };
}

function findNextOpenLabel(
  hours: SiteHours,
  fromDate: string,
  dynamicHolidays?: DynamicHolidayMap | null,
): string | null {
  const cursor = new Date(`${fromDate}T00:00:00Z`);
  for (let i = 1; i <= 14; i += 1) {
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    const nextDate = cursor.toISOString().slice(0, 10);
    const evaluated = evaluateDay(hours, nextDate, dynamicHolidays);
    if (evaluated.intervals === null) return null;
    if (evaluated.intervals.length > 0) {
      const dayLabel = i === 1 ? "내일" : `${cursor.getUTCMonth() + 1}월 ${cursor.getUTCDate()}일`;
      return `${dayLabel} ${formatKoreanTime(evaluated.intervals[0].opens)} 진료 시작`;
    }
  }
  return null;
}

function findUpcomingException(
  hours: SiteHours,
  todayYmd: string,
  dynamicHolidays?: DynamicHolidayMap | null,
): UpcomingClinicNotice | null {
  const cursor = new Date(`${todayYmd}T00:00:00Z`);
  const autoHoliday = isPublicHolidayAutoCloseEnabled(hours);
  const exceptionsByDate = new Map(
    hours.exceptions
      .filter((item) => /^\d{4}-\d{2}-\d{2}$/.test(item.date))
      .map((item) => [item.date, item]),
  );

  for (let offset = 0; offset <= 7; offset += 1) {
    const checkDate = new Date(cursor.getTime() + offset * 86_400_000).toISOString().slice(0, 10);
    const dateLabel = offset === 0 ? "오늘" : formatKoreanDateWithWeekday(checkDate);
    const exception = exceptionsByDate.get(checkDate);
    if (exception && !isRedundantPublicHolidayClosure(hours, exception, dynamicHolidays)) {
      const statusText = exception.open ? (exception.time || "변경 진료") : "휴진";
      const noteSuffix = exception.note?.trim() ? ` (${exception.note.trim()})` : "";
      return {
        date: checkDate,
        label: `${dateLabel} ${statusText}${noteSuffix}`,
        open: exception.open,
      };
    }

    if (autoHoliday && offset > 0) {
      const holidayName = getKoreanHoliday(checkDate, dynamicHolidays);
      if (holidayName) {
        return {
          date: checkDate,
          label: `${dateLabel} ${holidayName} 휴진`,
          open: false,
        };
      }
    }
  }

  return null;
}

const WEEK_ORDER_SHORT_KO = ["월", "화", "수", "목", "금", "토", "일"] as const;

function buildWeekSchedule(
  hours: SiteHours,
  todayYmd: string,
  dynamicHolidays?: DynamicHolidayMap | null,
  emergencyClosedToday = false,
): WeeklyDayStatus[] {
  const todayUtc = new Date(`${todayYmd}T00:00:00Z`);
  const utcDay = todayUtc.getUTCDay();
  const mondayOffset = utcDay === 0 ? -6 : 1 - utcDay;

  return WEEK_ORDER_SHORT_KO.map((dayShortKo, index) => {
    const date = new Date(todayUtc.getTime() + (mondayOffset + index) * 86_400_000);
    const ymd = date.toISOString().slice(0, 10);
    const isToday = ymd === todayYmd;

    if (isToday && emergencyClosedToday) {
      return {
        date: ymd,
        dayShortKo,
        open: false,
        isToday,
        isNight: false,
        shortStatus: "휴진",
        label: `${dayShortKo}요일 임시 휴진`,
      };
    }

    const evaluated = evaluateDay(hours, ymd, dynamicHolidays);
    const isClosed = !evaluated.open || (evaluated.intervals !== null && evaluated.intervals.length === 0);
    if (isClosed) {
      const reasonText = evaluated.holidayName
        ? `${evaluated.holidayName} 휴진`
        : evaluated.timeLabel || "휴진";
      return {
        date: ymd,
        dayShortKo,
        open: false,
        isToday,
        isNight: false,
        shortStatus: "휴진",
        label: `${dayShortKo}요일 ${reasonText}`,
      };
    }

    const lastInterval = evaluated.intervals?.[evaluated.intervals.length - 1];
    const isNight =
      Boolean(evaluated.regularNote?.includes("야간") || evaluated.exceptionNote?.includes("야간"))
      || Boolean(lastInterval && lastInterval.closes >= "19:30");

    return {
      date: ymd,
      dayShortKo,
      open: true,
      isToday,
      isNight,
      shortStatus: isNight ? "야간" : "진료",
      label: `${dayShortKo}요일 ${evaluated.timeLabel || "진료"}`,
    };
  });
}

/** 운영 진료시간·예외·법정 공휴일·긴급 공지 오버라이드를 KST 기준으로 평가해 상세 상태를 반환한다. */
export function resolveClinicStatus(
  hours: PublicSiteHours,
  now = new Date(),
  options?: ResolveClinicStatusOptions,
): ClinicStatusDetail {
  const core = resolveClinicStatusCore(hours, now, options);
  const weekSchedule =
    hours.needsVisitConfirmation || core.hideBadge
      ? []
      : buildWeekSchedule(
          hours,
          core.todayYmd,
          options?.dynamicHolidays ?? null,
          core.reason === "emergency_closed",
        );
  return { ...core, weekSchedule };
}

function resolveClinicStatusCore(
  hours: PublicSiteHours,
  now = new Date(),
  options?: ResolveClinicStatusOptions,
): Omit<ClinicStatusDetail, "weekSchedule"> {
  const { ymd, time, weekdayKo } = getKstParts(now);
  const dynamicHolidays = options?.dynamicHolidays ?? null;
  const upcomingException = findUpcomingException(hours, ymd, dynamicHolidays);

  const baseUnknown: Omit<ClinicStatusDetail, "weekSchedule"> = {
    status: "unknown",
    reason: "unverified",
    badgeLabel: "전화 확인",
    summary: "방문 전 진료시간을 전화로 확인해 주세요",
    message: "진료 시간을 확인해 주세요",
    todayYmd: ymd,
    todayWeekdayKo: weekdayKo,
    todayTimeLabel: null,
    todayIsOpen: false,
    todayHasLunch: false,
    holidayName: null,
    nextOpenLabel: null,
    upcomingException,
    hideBadge: false,
    isPhoneLikelyAvailable: false,
  };

  if (hours.needsVisitConfirmation) {
    return baseUnknown;
  }

  const activeEmergency = options?.emergencyNotice
    && Date.parse(options.emergencyNotice.expiresAt) > now.getTime()
    ? options.emergencyNotice
    : null;
  const override = activeEmergency?.statusOverride ?? "none";

  if (override === "hide") {
    return {
      ...baseUnknown,
      reason: "emergency_hidden",
      badgeLabel: "진료 안내",
      summary: "상단 진료 안내를 확인해 주세요",
      message: "진료 안내를 확인해 주세요",
      hideBadge: true,
    };
  }

  const todayEval = evaluateDay(hours, ymd, dynamicHolidays);
  const todayIsOpen = Boolean(todayEval.intervals && todayEval.intervals.length > 0);
  const todayHasLunch = Boolean(todayEval.intervals && todayEval.intervals.length > 1);

  if (override === "closed") {
    const nextOpenLabel = findNextOpenLabel(hours, ymd, dynamicHolidays);
    const summary = nextOpenLabel
      ? `긴급 안내 · ${nextOpenLabel}`
      : "상단 진료 안내를 확인해 주세요";
    return {
      status: "closed",
      reason: "emergency_closed",
      badgeLabel: "임시 휴진",
      summary,
      message: `임시 휴진 · ${nextOpenLabel ?? "진료 안내 확인"}`,
      todayYmd: ymd,
      todayWeekdayKo: weekdayKo,
      todayTimeLabel: "임시 휴진",
      todayIsOpen: false,
      todayHasLunch: false,
      holidayName: todayEval.holidayName,
      nextOpenLabel,
      upcomingException,
      hideBadge: false,
      isPhoneLikelyAvailable: false,
    };
  }

  if (todayEval.intervals === null) {
    return {
      ...baseUnknown,
      todayTimeLabel: todayEval.timeLabel,
    };
  }

  const activeInterval = todayEval.intervals.find(
    (item) => item.opens <= time && time < item.closes,
  );
  if (activeInterval) {
    const finalInterval = todayEval.intervals[todayEval.intervals.length - 1];
    const finalClose = finalInterval.closes;
    const isFinalInterval = activeInterval === finalInterval;
    const minutesUntilClose = toMinutes(finalClose) - toMinutes(time);
    const isNightDay =
      Boolean(todayEval.regularNote?.includes("야간") || todayEval.exceptionNote?.includes("야간"))
      || finalClose >= "19:30";

    if (isFinalInterval && minutesUntilClose > 0 && minutesUntilClose <= CLOSING_SOON_MINUTES) {
      const closeLabel = formatKoreanTime(finalClose);
      return {
        status: "closing_soon",
        reason: "closing_soon",
        badgeLabel: "곧 마감",
        summary: `${closeLabel} 마감 · 방문 전 전화 확인`,
        message: `곧 진료 마감 · ${closeLabel}까지`,
        todayYmd: ymd,
        todayWeekdayKo: weekdayKo,
        todayTimeLabel: todayEval.timeLabel,
        todayIsOpen,
        todayHasLunch,
        holidayName: null,
        nextOpenLabel: null,
        upcomingException,
        hideBadge: false,
        isPhoneLikelyAvailable: true,
      };
    }

    const closeLabel = formatKoreanTime(finalClose);
    if (isNightDay && time >= "18:30") {
      const summary = `오늘 ${closeLabel} 마감`;
      return {
        status: "open",
        reason: "night_open",
        badgeLabel: "야간진료 중",
        summary,
        message: `야간진료 중 · ${summary}`,
        todayYmd: ymd,
        todayWeekdayKo: weekdayKo,
        todayTimeLabel: todayEval.timeLabel,
        todayIsOpen,
        todayHasLunch,
        holidayName: null,
        nextOpenLabel: null,
        upcomingException,
        hideBadge: false,
        isPhoneLikelyAvailable: true,
      };
    }

    const summary = isNightDay ? `오늘 야간진료 · ${closeLabel} 마감` : `오늘 ${closeLabel} 마감`;
    return {
      status: "open",
      reason: "regular_open",
      badgeLabel: "진료 중",
      summary,
      message: `진료 중 · ${summary}`,
      todayYmd: ymd,
      todayWeekdayKo: weekdayKo,
      todayTimeLabel: todayEval.timeLabel,
      todayIsOpen,
      todayHasLunch,
      holidayName: null,
      nextOpenLabel: null,
      upcomingException,
      hideBadge: false,
      isPhoneLikelyAvailable: true,
    };
  }

  const nextIntervalToday = todayEval.intervals.find((item) => item.opens > time);
  if (nextIntervalToday) {
    const hadEarlierInterval = todayEval.intervals.some((item) => item.closes <= time);
    if (hadEarlierInterval) {
      const resumeText = `${formatKoreanTime(nextIntervalToday.opens)} 진료 재개`;
      return {
        status: "lunch",
        reason: "lunch",
        badgeLabel: "점심시간",
        summary: resumeText,
        message: `점심시간 · ${resumeText}`,
        todayYmd: ymd,
        todayWeekdayKo: weekdayKo,
        todayTimeLabel: todayEval.timeLabel,
        todayIsOpen,
        todayHasLunch,
        holidayName: null,
        nextOpenLabel: `오늘 ${resumeText}`,
        upcomingException,
        hideBadge: false,
        isPhoneLikelyAvailable: false,
      };
    }

    const startText = `오늘 ${formatKoreanTime(nextIntervalToday.opens)} 진료 시작`;
    const minutesUntilOpen = toMinutes(nextIntervalToday.opens) - toMinutes(time);
    const isPreparing =
      minutesUntilOpen > 0 && minutesUntilOpen <= PREPARE_BEFORE_OPEN_MINUTES;
    return {
      status: "closed",
      reason: isPreparing ? "preparing" : "before_open",
      badgeLabel: isPreparing ? "준비 중" : "진료 종료",
      summary: startText,
      message: startText,
      todayYmd: ymd,
      todayWeekdayKo: weekdayKo,
      todayTimeLabel: todayEval.timeLabel,
      todayIsOpen,
      todayHasLunch,
      holidayName: null,
      nextOpenLabel: startText,
      upcomingException,
      hideBadge: false,
      isPhoneLikelyAvailable: false,
    };
  }

  const nextOpenLabel = findNextOpenLabel(hours, ymd, dynamicHolidays);
  if (nextOpenLabel === null) {
    return {
      ...baseUnknown,
      todayTimeLabel: todayEval.timeLabel,
      todayIsOpen,
      todayHasLunch,
    };
  }

  if (todayEval.intervals.length === 0) {
    if (todayEval.isException) {
      const notePrefix = todayEval.exceptionNote ? `${todayEval.exceptionNote} · ` : "";
      return {
        status: "closed",
        reason: "exception_closed",
        badgeLabel: "임시 휴진",
        summary: `${notePrefix}${nextOpenLabel}`,
        message: `임시 휴진 · ${nextOpenLabel}`,
        todayYmd: ymd,
        todayWeekdayKo: weekdayKo,
        todayTimeLabel: todayEval.timeLabel,
        todayIsOpen: false,
        todayHasLunch: false,
        holidayName: todayEval.holidayName,
        nextOpenLabel,
        upcomingException,
        hideBadge: false,
        isPhoneLikelyAvailable: false,
      };
    }

    if (todayEval.holidayName) {
      return {
        status: "closed",
        reason: "holiday",
        badgeLabel: "공휴일 휴진",
        summary: `${todayEval.holidayName} · ${nextOpenLabel}`,
        message: `${todayEval.holidayName} 휴진 · ${nextOpenLabel}`,
        todayYmd: ymd,
        todayWeekdayKo: weekdayKo,
        todayTimeLabel: todayEval.timeLabel,
        todayIsOpen: false,
        todayHasLunch: false,
        holidayName: todayEval.holidayName,
        nextOpenLabel,
        upcomingException,
        hideBadge: false,
        isPhoneLikelyAvailable: false,
      };
    }

    return {
      status: "closed",
      reason: "regular_closed",
      badgeLabel: "정기 휴진",
      summary: `${weekdayKo} · ${nextOpenLabel}`,
      message: nextOpenLabel,
      todayYmd: ymd,
      todayWeekdayKo: weekdayKo,
      todayTimeLabel: todayEval.timeLabel,
      todayIsOpen: false,
      todayHasLunch: false,
      holidayName: null,
      nextOpenLabel,
      upcomingException,
      hideBadge: false,
      isPhoneLikelyAvailable: false,
    };
  }

  return {
    status: "closed",
    reason: "after_close",
    badgeLabel: "진료 종료",
    summary: nextOpenLabel,
    message: nextOpenLabel,
    todayYmd: ymd,
    todayWeekdayKo: weekdayKo,
    todayTimeLabel: todayEval.timeLabel,
    todayIsOpen,
    todayHasLunch,
    holidayName: null,
    nextOpenLabel,
    upcomingException,
    hideBadge: false,
    isPhoneLikelyAvailable: false,
  };
}

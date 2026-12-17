import { z } from "zod";
import {
  fetchBusinessProfileAccessToken,
  getBusinessProfileConfig,
} from "./admin-business-profile";
import { addDaysYMD, getTodayKST } from "./date";
import { fetchSyncedKoreanHolidaysLive } from "./korean-holidays-sync";
import { getSiteHours, type SiteHours } from "./site-config-supabase";
import {
  SPECIAL_HOURS_HORIZON_DAYS,
  type GoogleDate,
  type GoogleTimeOfDay,
  type SpecialHourDesiredItem,
  type SpecialHourDiffItem,
  type SpecialHourPeriod,
  type SpecialHoursSyncPreview,
  type SpecialHoursSyncResult,
} from "./business-profile-special-hours-shared";

export * from "./business-profile-special-hours-shared";

const specialHoursResponseSchema = z.object({
  specialHours: z
    .object({
      specialHourPeriods: z
        .array(
          z.object({
            startDate: z.object({
              year: z.number(),
              month: z.number(),
              day: z.number(),
            }),
            endDate: z
              .object({
                year: z.number(),
                month: z.number(),
                day: z.number(),
              })
              .optional(),
            openTime: z
              .object({
                hours: z.number().optional(),
                minutes: z.number().optional(),
              })
              .optional(),
            closeTime: z
              .object({
                hours: z.number().optional(),
                minutes: z.number().optional(),
              })
              .optional(),
            closed: z.boolean().optional(),
          }),
        )
        .optional(),
    })
    .optional(),
});

export function parseDateToGoogleDate(ymd: string): GoogleDate {
  const [year, month, day] = ymd.split("-").map(Number);
  return { year, month, day };
}

export function formatGoogleDate(date?: GoogleDate): string | null {
  if (!date) return null;
  return `${date.year}-${String(date.month).padStart(2, "0")}-${String(date.day).padStart(2, "0")}`;
}

function formatGoogleTime(time?: GoogleTimeOfDay): string {
  const h = time?.hours ?? 0;
  const m = time?.minutes ?? 0;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function parseTimeRangeToGoogleTimes(timeStr: string): {
  openTime: GoogleTimeOfDay;
  closeTime: GoogleTimeOfDay;
  openLabel: string;
  closeLabel: string;
} | null {
  const match = timeStr.match(/(\d{1,2}):(\d{2})\s*[-~]\s*(\d{1,2}):(\d{2})/);
  if (!match) return null;

  const oh = Number(match[1]);
  const om = Number(match[2]);
  const ch = Number(match[3]);
  const cm = Number(match[4]);

  const validTime = (h: number, m: number) =>
    Number.isInteger(h) && Number.isInteger(m) && h >= 0 && h <= 24 && m >= 0 && m <= 59 && !(h === 24 && m > 0);
  if (!validTime(oh, om) || !validTime(ch, cm)) return null;
  if (oh * 60 + om >= ch * 60 + cm) return null;

  const pad = (h: number, m: number) => `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  return {
    openTime: { hours: oh, minutes: om },
    closeTime: { hours: ch, minutes: cm },
    openLabel: pad(oh, om),
    closeLabel: pad(ch, cm),
  };
}

function summarizePeriod(period: SpecialHourPeriod): string {
  if (period.closed) return "휴진";
  return `${formatGoogleTime(period.openTime)} - ${formatGoogleTime(period.closeTime)}`;
}

function summarizeDesired(item: SpecialHourDesiredItem): string {
  if (item.closed) return "휴진";
  return `${item.openTime ?? "00:00"} - ${item.closeTime ?? "00:00"}`;
}

function toSpecialHourPeriod(item: SpecialHourDesiredItem): SpecialHourPeriod {
  const date = parseDateToGoogleDate(item.date);
  if (item.closed) {
    return {
      startDate: date,
      endDate: date,
      closed: true,
    };
  }
  const [oh, om] = (item.openTime ?? "00:00").split(":").map(Number);
  const [ch, cm] = (item.closeTime ?? "00:00").split(":").map(Number);
  return {
    startDate: date,
    endDate: date,
    openTime: { hours: oh, minutes: om },
    closeTime: { hours: ch, minutes: cm },
    closed: false,
  };
}

export function buildDesiredSpecialHours(params: {
  today: string;
  horizonDays?: number;
  holidays: Record<string, string>;
  exceptions: SiteHours["exceptions"];
}): SpecialHourDesiredItem[] {
  const horizonEnd = addDaysYMD(params.today, params.horizonDays ?? SPECIAL_HOURS_HORIZON_DAYS);
  const byDate = new Map<string, SpecialHourDesiredItem>();

  for (const [date, name] of Object.entries(params.holidays)) {
    if (date < params.today || date > horizonEnd) continue;
    byDate.set(date, {
      date,
      closed: true,
      label: name,
      source: "holiday",
    });
  }

  for (const exception of params.exceptions) {
    if (exception.date < params.today || exception.date > horizonEnd) continue;
    const label = exception.note?.trim() || (exception.open ? "단축·변경 진료" : "임시 휴진");

    if (!exception.open) {
      byDate.set(exception.date, {
        date: exception.date,
        closed: true,
        label,
        source: "exception",
      });
      continue;
    }

    const parsed = parseTimeRangeToGoogleTimes(exception.time);
    if (!parsed) continue;
    byDate.set(exception.date, {
      date: exception.date,
      closed: false,
      openTime: parsed.openLabel,
      closeTime: parsed.closeLabel,
      label,
      source: "exception",
    });
  }

  return Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
}

export function reconcileSpecialHourPeriods(params: {
  today: string;
  horizonEnd: string;
  existingPeriods: SpecialHourPeriod[];
  desiredItems: SpecialHourDesiredItem[];
}): {
  nextPeriods: SpecialHourPeriod[];
  diffs: SpecialHourDiffItem[];
  googleCountInWindow: number;
  hasChanges: boolean;
} {
  const preserved: SpecialHourPeriod[] = [];
  const existingInWindow = new Map<string, SpecialHourPeriod[]>();

  for (const period of params.existingPeriods) {
    const ymd = formatGoogleDate(period.startDate);
    if (!ymd) continue;
    if (ymd < params.today || ymd > params.horizonEnd) {
      preserved.push(period);
      continue;
    }
    const list = existingInWindow.get(ymd) ?? [];
    list.push(period);
    existingInWindow.set(ymd, list);
  }

  const desiredByDate = new Map(params.desiredItems.map((item) => [item.date, item]));
  const diffs: SpecialHourDiffItem[] = [];

  for (const desired of params.desiredItems) {
    const existingList = existingInWindow.get(desired.date);
    const targetSummary = summarizeDesired(desired);

    if (!existingList || existingList.length === 0) {
      diffs.push({
        date: desired.date,
        label: desired.label,
        source: desired.source,
        action: "add",
        currentSummary: "미등록",
        targetSummary,
      });
      continue;
    }

    const currentSummary = existingList.map(summarizePeriod).join(", ");
    const matchesSingle = existingList.length === 1 && currentSummary === targetSummary;
    if (!matchesSingle) {
      diffs.push({
        date: desired.date,
        label: desired.label,
        source: desired.source,
        action: "update",
        currentSummary,
        targetSummary,
      });
    }
  }

  for (const [date, existingList] of existingInWindow.entries()) {
    if (desiredByDate.has(date)) continue;
    diffs.push({
      date,
      label: "구글 단독 등록 일정",
      source: "google-only",
      action: "remove",
      currentSummary: existingList.map(summarizePeriod).join(", "),
      targetSummary: "삭제(정상 진료)",
    });
  }

  diffs.sort((a, b) => a.date.localeCompare(b.date));

  const nextPeriods = [...preserved, ...params.desiredItems.map(toSpecialHourPeriod)].sort((a, b) => {
    const da = formatGoogleDate(a.startDate) ?? "";
    const db = formatGoogleDate(b.startDate) ?? "";
    return da.localeCompare(db);
  });

  return {
    nextPeriods,
    diffs,
    googleCountInWindow: existingInWindow.size,
    hasChanges: diffs.length > 0,
  };
}

async function fetchGoogleSpecialHours(
  accessToken: string,
  locationId: string,
): Promise<SpecialHourPeriod[]> {
  const url = new URL(`https://mybusinessbusinessinformation.googleapis.com/v1/locations/${locationId}`);
  url.searchParams.set("readMask", "specialHours");

  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    throw new Error(`Google specialHours 조회 실패 (HTTP ${response.status})`);
  }
  const parsed = specialHoursResponseSchema.parse(await response.json());
  return parsed.specialHours?.specialHourPeriods ?? [];
}

async function patchGoogleSpecialHours(
  accessToken: string,
  locationId: string,
  periods: SpecialHourPeriod[],
  validateOnly = false,
): Promise<void> {
  const url = new URL(`https://mybusinessbusinessinformation.googleapis.com/v1/locations/${locationId}`);
  url.searchParams.set("updateMask", "specialHours");
  if (validateOnly) {
    url.searchParams.set("validateOnly", "true");
  }

  const response = await fetch(url, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      specialHours: {
        specialHourPeriods: periods,
      },
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`Google specialHours 반영 실패 (HTTP ${response.status})${detail ? `: ${detail.slice(0, 200)}` : ""}`);
  }
}

export async function getSpecialHoursSyncPreview(
  horizonDays = SPECIAL_HOURS_HORIZON_DAYS,
): Promise<SpecialHoursSyncPreview> {
  const today = getTodayKST();
  const horizonEnd = addDaysYMD(today, horizonDays);
  const config = getBusinessProfileConfig();

  const [hours, holidayResult] = await Promise.all([
    getSiteHours(),
    fetchSyncedKoreanHolidaysLive(),
  ]);

  const desiredItems = buildDesiredSpecialHours({
    today,
    horizonDays,
    holidays: holidayResult.holidays,
    exceptions: hours.exceptions,
  });
  const holidaySyncSafe = holidayResult.source !== "static";

  if (!config) {
    return {
      configured: false,
      today,
      horizonEnd,
      holidaySource: holidayResult.source,
      holidaySyncSafe,
      desiredItems,
      googleCountInWindow: 0,
      diffs: [],
      hasChanges: false,
    };
  }

  try {
    const accessToken = await fetchBusinessProfileAccessToken(config);
    const existingPeriods = await fetchGoogleSpecialHours(accessToken, config.locationId);
    const reconciled = reconcileSpecialHourPeriods({
      today,
      horizonEnd,
      existingPeriods,
      desiredItems,
    });

    return {
      configured: true,
      today,
      horizonEnd,
      holidaySource: holidayResult.source,
      holidaySyncSafe,
      desiredItems,
      googleCountInWindow: reconciled.googleCountInWindow,
      diffs: reconciled.diffs,
      hasChanges: reconciled.hasChanges,
    };
  } catch (error) {
    return {
      configured: true,
      today,
      horizonEnd,
      holidaySource: holidayResult.source,
      holidaySyncSafe,
      desiredItems,
      googleCountInWindow: 0,
      diffs: [],
      hasChanges: false,
      error: error instanceof Error ? error.message : "구글 특별 영업시간 조회에 실패했습니다.",
    };
  }
}

export async function syncBusinessProfileSpecialHours(options?: {
  dryRun?: boolean;
  horizonDays?: number;
}): Promise<SpecialHoursSyncResult> {
  const config = getBusinessProfileConfig();
  if (!config) {
    return { status: "unconfigured" };
  }

  const today = getTodayKST();
  const horizonDays = options?.horizonDays ?? SPECIAL_HOURS_HORIZON_DAYS;
  const horizonEnd = addDaysYMD(today, horizonDays);

  const [hours, holidayResult] = await Promise.all([
    getSiteHours(),
    fetchSyncedKoreanHolidaysLive(),
  ]);

  const desiredItems = buildDesiredSpecialHours({
    today,
    horizonDays,
    holidays: holidayResult.holidays,
    exceptions: hours.exceptions,
  });

  const accessToken = await fetchBusinessProfileAccessToken(config);
  const existingPeriods = await fetchGoogleSpecialHours(accessToken, config.locationId);
  const reconciled = reconcileSpecialHourPeriods({
    today,
    horizonEnd,
    existingPeriods,
    desiredItems,
  });

  if (holidayResult.source === "static") {
    return {
      status: "skipped",
      reason: "holiday-source-static",
      message: "공휴일 실시간 조회(특일 API·Google ICS)에 실패해 정적 폴백 상태이므로 구글 프로필 덮어쓰기를 건너뛰었습니다.",
      diffs: reconciled.diffs,
    };
  }

  if (!reconciled.hasChanges) {
    return {
      status: "unchanged",
      today,
      horizonEnd,
      holidaySource: holidayResult.source,
      desiredCount: desiredItems.length,
    };
  }

  const dryRun = Boolean(options?.dryRun);
  await patchGoogleSpecialHours(accessToken, config.locationId, reconciled.nextPeriods, dryRun);

  return {
    status: dryRun ? "validated" : "synced",
    today,
    horizonEnd,
    holidaySource: holidayResult.source,
    appliedCount: reconciled.diffs.length,
    diffs: reconciled.diffs,
  };
}

import type { HolidaySyncSource } from "./korean-holidays-sync";

export const SPECIAL_HOURS_HORIZON_DAYS = 180;
export const NAVER_SMARTPLACE_URL = "https://new.smartplace.naver.com/";
export const KAKAO_BUSINESS_URL = "https://business.kakao.com/space/198921/dashboard";

export interface GoogleDate {
  year: number;
  month: number;
  day: number;
}

export interface GoogleTimeOfDay {
  hours?: number;
  minutes?: number;
}

export interface SpecialHourPeriod {
  startDate: GoogleDate;
  endDate?: GoogleDate;
  openTime?: GoogleTimeOfDay;
  closeTime?: GoogleTimeOfDay;
  closed?: boolean;
}

export interface SpecialHourDesiredItem {
  date: string;
  closed: boolean;
  openTime?: string;
  closeTime?: string;
  label: string;
  source: "holiday" | "exception";
}

export interface SpecialHourDiffItem {
  date: string;
  label: string;
  source: "holiday" | "exception" | "google-only";
  action: "add" | "update" | "remove";
  currentSummary: string;
  targetSummary: string;
}

export interface SpecialHoursSyncPreview {
  configured: boolean;
  today: string;
  horizonEnd: string;
  holidaySource: HolidaySyncSource;
  holidaySyncSafe: boolean;
  desiredItems: SpecialHourDesiredItem[];
  googleCountInWindow: number;
  diffs: SpecialHourDiffItem[];
  hasChanges: boolean;
  error?: string;
}

export type SpecialHoursSyncResult =
  | { status: "unconfigured" }
  | { status: "skipped"; reason: "holiday-source-static"; message: string; diffs: SpecialHourDiffItem[] }
  | { status: "unchanged"; today: string; horizonEnd: string; holidaySource: HolidaySyncSource; desiredCount: number }
  | { status: "validated" | "synced"; today: string; horizonEnd: string; holidaySource: HolidaySyncSource; appliedCount: number; diffs: SpecialHourDiffItem[] };

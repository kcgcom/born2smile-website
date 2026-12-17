import { z } from "zod";
import type { SiteHours } from "./site-config-supabase";

export const BUSINESS_PROFILE_PERIODS = [
  { value: "30d", label: "30일", days: 30 },
  { value: "90d", label: "90일", days: 90 },
  { value: "180d", label: "180일", days: 180 },
] as const;

export type BusinessProfilePeriod = (typeof BUSINESS_PROFILE_PERIODS)[number]["value"];

export function parseBusinessProfilePeriod(raw?: string | null): BusinessProfilePeriod {
  if (raw === "90d" || raw === "180d") return raw;
  return "30d";
}

function getPeriodDays(period: BusinessProfilePeriod): number {
  return BUSINESS_PROFILE_PERIODS.find((item) => item.value === period)?.days ?? 30;
}

const GROUPS = [
  { label: "지도 노출", metrics: ["BUSINESS_IMPRESSIONS_DESKTOP_MAPS", "BUSINESS_IMPRESSIONS_MOBILE_MAPS"] },
  { label: "검색 노출", metrics: ["BUSINESS_IMPRESSIONS_DESKTOP_SEARCH", "BUSINESS_IMPRESSIONS_MOBILE_SEARCH"] },
  { label: "길찾기 요청", metrics: ["BUSINESS_DIRECTION_REQUESTS"] },
  { label: "전화 버튼 클릭", metrics: ["CALL_CLICKS"] },
  { label: "웹사이트 클릭", metrics: ["WEBSITE_CLICKS"] },
] as const;

const WEEKDAY_MAP = [
  { google: "MONDAY", korean: "월요일" },
  { google: "TUESDAY", korean: "화요일" },
  { google: "WEDNESDAY", korean: "수요일" },
  { google: "THURSDAY", korean: "목요일" },
  { google: "FRIDAY", korean: "금요일" },
  { google: "SATURDAY", korean: "토요일" },
  { google: "SUNDAY", korean: "일요일" },
] as const;

const STAR_RATING_MAP: Record<string, number> = {
  ONE: 1,
  TWO: 2,
  THREE: 3,
  FOUR: 4,
  FIVE: 5,
};

const performanceResponseSchema = z.object({
  multiDailyMetricTimeSeries: z.array(z.object({
    dailyMetricTimeSeries: z.array(z.object({
      dailyMetric: z.string(),
      timeSeries: z.object({
        datedValues: z.array(z.object({
          date: z.object({ year: z.number().int(), month: z.number().int(), day: z.number().int() }),
          value: z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int()).optional(),
        })).default([]),
      }),
    })),
  })).default([]),
});

const numericStringSchema = z.union([
  z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int()),
  z.number().int(),
]);

const searchKeywordsResponseSchema = z.object({
  searchKeywordsCounts: z.array(z.object({
    searchKeyword: z.string(),
    insightsValue: z.object({
      value: numericStringSchema.optional(),
      threshold: numericStringSchema.optional(),
    }).optional(),
  })).default([]),
});

const timeOfDaySchema = z.object({
  hours: z.number().int().min(0).max(24).optional(),
  minutes: z.number().int().min(0).max(59).optional(),
});

const businessInfoResponseSchema = z.object({
  title: z.string().optional(),
  phoneNumbers: z.object({
    primaryPhone: z.string().optional(),
  }).optional(),
  websiteUri: z.string().optional(),
  regularHours: z.object({
    periods: z.array(z.object({
      openDay: z.string(),
      openTime: timeOfDaySchema.optional(),
      closeDay: z.string().optional(),
      closeTime: timeOfDaySchema.optional(),
    })).default([]),
  }).optional(),
  metadata: z.object({
    mapsUri: z.string().optional(),
    newReviewUri: z.string().optional(),
  }).optional(),
});

const accountsResponseSchema = z.object({
  accounts: z.array(z.object({
    name: z.string(),
  })).default([]),
});

const reviewsResponseSchema = z.object({
  averageRating: z.number().optional(),
  totalReviewCount: z.number().int().optional(),
  reviews: z.array(z.object({
    reviewId: z.string().optional(),
    name: z.string().optional(),
    reviewer: z.object({
      displayName: z.string().optional(),
      isAnonymous: z.boolean().optional(),
    }).optional(),
    starRating: z.string().optional(),
    comment: z.string().optional(),
    createTime: z.string().optional(),
    updateTime: z.string().optional(),
    reviewReply: z.object({
      comment: z.string().optional(),
      updateTime: z.string().optional(),
    }).optional(),
  })).default([]),
});

export interface BusinessProfileMetric {
  label: string;
  current: number | null;
  previous: number | null;
  changePercent?: number | null;
}

export interface BusinessProfileDailyPoint {
  date: string;
  mapsImpressions: number;
  searchImpressions: number;
  totalImpressions: number;
  directionRequests: number;
  callClicks: number;
  websiteClicks: number;
  totalActions: number;
}

export interface BusinessProfileDeviceBreakdown {
  mapsMobile: number;
  mapsDesktop: number;
  searchMobile: number;
  searchDesktop: number;
  totalImpressions: number;
  mobileShare: number | null;
  mapsShare: number | null;
}

export interface BusinessProfileActionSummary {
  totalImpressions: number;
  totalActions: number;
  actionRate: number | null;
}

export interface BusinessProfileKeywordItem {
  keyword: string;
  impressions: number | null;
  threshold: number | null;
}

export type BusinessProfileKeywordsSection =
  | { status: "ok"; periodLabel: string; items: BusinessProfileKeywordItem[] }
  | { status: "unavailable"; message: string };

export interface BusinessProfileReviewItem {
  id: string;
  reviewerName: string;
  rating: number;
  comment: string | null;
  createTime: string | null;
  updateTime: string | null;
  hasReply: boolean;
  replyComment: string | null;
  replyUpdateTime: string | null;
}

export type BusinessProfileReviewsSection =
  | {
      status: "ok";
      averageRating: number | null;
      totalReviewCount: number;
      unrepliedCount: number;
      recentCount: number;
      items: BusinessProfileReviewItem[];
    }
  | { status: "unavailable"; message: string };

export interface BusinessProfileRawInfo {
  title: string | null;
  primaryPhone: string | null;
  websiteUri: string | null;
  mapsUri: string | null;
  newReviewUri: string | null;
  regularHours: Array<{
    openDay: string;
    openTime: string;
    closeTime: string;
  }>;
}

export interface BusinessProfileCheckItem {
  field: "phone" | "website" | "hours";
  label: string;
  matched: boolean;
  googleValue: string;
  siteValue: string;
  note?: string;
}

export interface BusinessProfileHoursDiff {
  day: string;
  googleTime: string;
  siteTime: string;
  matched: boolean;
  note?: string;
}

export type BusinessProfileConsistencySection =
  | {
      status: "ok";
      title: string | null;
      mapsUri: string | null;
      newReviewUri: string | null;
      mismatchCount: number;
      checks: BusinessProfileCheckItem[];
      hoursDiffs: BusinessProfileHoursDiff[];
    }
  | { status: "unavailable"; message: string };

export interface SiteProfileReference {
  phone: string;
  websiteUrl: string;
  schedule: SiteHours["schedule"];
}

export interface BusinessProfilePerformanceReady {
  configured: true;
  period?: BusinessProfilePeriod;
  start: string;
  end: string;
  previousStart: string;
  previousEnd: string;
  metrics: BusinessProfileMetric[];
  deviceBreakdown?: BusinessProfileDeviceBreakdown;
  actionSummary?: BusinessProfileActionSummary;
  dailyTrend?: BusinessProfileDailyPoint[];
  keywords?: BusinessProfileKeywordsSection;
  reviews?: BusinessProfileReviewsSection;
  profileCheck?: BusinessProfileConsistencySection;
}

export type BusinessProfilePerformance =
  | { configured: false }
  | BusinessProfilePerformanceReady;

export interface BusinessProfileConfig {
  locationId: string;
  accountId: string | null;
  clientId: string;
  clientSecret: string;
  refreshToken: string;
}

export function getBusinessProfileConfig(): BusinessProfileConfig | null {
  const locationId = process.env.GOOGLE_BUSINESS_PROFILE_LOCATION_ID?.trim();
  const accountId = process.env.GOOGLE_BUSINESS_PROFILE_ACCOUNT_ID?.trim() || null;
  const clientId = process.env.GOOGLE_BUSINESS_PROFILE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_BUSINESS_PROFILE_CLIENT_SECRET?.trim();
  const refreshToken = process.env.GOOGLE_BUSINESS_PROFILE_REFRESH_TOKEN?.trim();
  if (!locationId || !clientId || !clientSecret || !refreshToken) return null;
  if (!/^\d+$/.test(locationId)) throw new Error("Invalid Business Profile location ID");
  if (accountId && !/^\d+$/.test(accountId)) throw new Error("Invalid Business Profile account ID");
  return { locationId, accountId, clientId, clientSecret, refreshToken };
}

function offsetDate(date: string, days: number) {
  const utc = new Date(`${date}T00:00:00Z`);
  utc.setUTCDate(utc.getUTCDate() + days);
  return utc.toISOString().slice(0, 10);
}

function formatDateParts(date: { year: number; month: number; day: number }) {
  return `${date.year}-${String(date.month).padStart(2, "0")}-${String(date.day).padStart(2, "0")}`;
}

function formatTimeOfDay(value?: { hours?: number; minutes?: number }) {
  const hours = value?.hours ?? 0;
  const minutes = value?.minutes ?? 0;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

function computeChangePercent(current: number | null, previous: number | null): number | null {
  if (current === null || previous === null || previous === 0) return null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

export function normalizePhoneDigits(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("82")) {
    const rest = digits.slice(2);
    if (!rest) return "";
    if (rest.startsWith("0")) return rest;
    // 한국 대표번호(15xx/16xx/18xx)는 0을 붙이지 않음
    if (/^(15|16|18)\d{6}$/.test(rest)) return rest;
    return `0${rest}`;
  }
  return digits;
}

export function normalizeWebsiteUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  try {
    const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const url = new URL(withScheme);
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    const pathname = url.pathname.replace(/\/+$/, "");
    return `${host}${pathname}`;
  } catch {
    return trimmed.toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/+$/, "");
  }
}

function parseSiteTimeBounds(time: string): { open: string; close: string } | null {
  const match = time.match(/(\d{1,2}:\d{2})\s*[-~]\s*(\d{1,2}:\d{2})/);
  if (!match) return null;
  const pad = (t: string) => {
    const [h, m] = t.split(":");
    return `${h.padStart(2, "0")}:${m.padStart(2, "0")}`;
  };
  return { open: pad(match[1]), close: pad(match[2]) };
}

export function compareBusinessProfileWithSite(
  googleProfile: BusinessProfileRawInfo,
  site: SiteProfileReference,
): Extract<BusinessProfileConsistencySection, { status: "ok" }> {
  const checks: BusinessProfileCheckItem[] = [];

  // 1. 전화번호 비교
  const googlePhone = googleProfile.primaryPhone?.trim() || "";
  const sitePhone = site.phone.trim();
  const phoneMatched = Boolean(googlePhone) && normalizePhoneDigits(googlePhone) === normalizePhoneDigits(sitePhone);
  checks.push({
    field: "phone",
    label: "전화번호",
    matched: phoneMatched,
    googleValue: googlePhone || "미등록",
    siteValue: sitePhone || "미설정",
  });

  // 2. 웹사이트 주소 비교
  const googleWebsite = googleProfile.websiteUri?.trim() || "";
  const siteWebsite = site.websiteUrl.trim();
  const websiteMatched = Boolean(googleWebsite) && normalizeWebsiteUrl(googleWebsite) === normalizeWebsiteUrl(siteWebsite);
  checks.push({
    field: "website",
    label: "웹사이트 주소",
    matched: websiteMatched,
    googleValue: googleWebsite || "미등록",
    siteValue: siteWebsite,
  });

  // 3. 요일별 정기 진료시간 비교
  const googleByDay = new Map<string, Array<{ openTime: string; closeTime: string }>>();
  for (const period of googleProfile.regularHours) {
    const list = googleByDay.get(period.openDay) ?? [];
    list.push({ openTime: period.openTime, closeTime: period.closeTime });
    googleByDay.set(period.openDay, list);
  }
  const siteByDay = new Map(site.schedule.map((item) => [item.day, item]));

  const hoursDiffs: BusinessProfileHoursDiff[] = WEEKDAY_MAP.map(({ google, korean }) => {
    const periods = (googleByDay.get(google) ?? []).sort((a, b) => a.openTime.localeCompare(b.openTime));
    const siteEntry = siteByDay.get(korean);
    const siteOpen = Boolean(siteEntry?.open);
    const siteTime = siteOpen ? (siteEntry?.time ?? "") : "휴진";
    const googleTime = periods.length > 0
      ? periods.map((p) => `${p.openTime} - ${p.closeTime}`).join(", ")
      : "휴진";

    if (!siteOpen && periods.length === 0) {
      return { day: korean, googleTime, siteTime, matched: true };
    }
    if (!siteOpen || periods.length === 0) {
      return { day: korean, googleTime, siteTime, matched: false };
    }

    const siteBounds = parseSiteTimeBounds(siteTime);
    if (!siteBounds) {
      return { day: korean, googleTime, siteTime, matched: false };
    }
    const firstOpen = periods[0].openTime;
    const lastClose = periods[periods.length - 1].closeTime;
    const boundsMatch = firstOpen === siteBounds.open && lastClose === siteBounds.close;
    return {
      day: korean,
      googleTime,
      siteTime,
      matched: boundsMatch,
      note: boundsMatch && periods.length > 1 ? "점심시간 분리 등록" : undefined,
    };
  });

  const mismatchedDays = hoursDiffs.filter((item) => !item.matched);
  const splitLunchDays = hoursDiffs.filter((item) => item.matched && item.note);
  checks.push({
    field: "hours",
    label: "정기 진료시간",
    matched: mismatchedDays.length === 0,
    googleValue: mismatchedDays.length === 0
      ? "7개 요일 모두 일치"
      : `${mismatchedDays.map((d) => d.day.replace("요일", "")).join("·")}요일 불일치`,
    siteValue: "사이트 기본 진료시간 기준",
    note: mismatchedDays.length === 0 && splitLunchDays.length > 0
      ? "구글 프로필에 점심시간이 분리 등록되어 있습니다."
      : undefined,
  });

  return {
    status: "ok",
    title: googleProfile.title,
    mapsUri: googleProfile.mapsUri,
    newReviewUri: googleProfile.newReviewUri,
    mismatchCount: checks.filter((item) => !item.matched).length,
    checks,
    hoursDiffs,
  };
}

export function buildPerformanceAnalytics(
  payload: z.infer<typeof performanceResponseSchema>,
  start: string,
  end: string,
  previousStart: string,
  previousEnd: string,
) {
  const series = new Map(payload.multiDailyMetricTimeSeries.flatMap((group) =>
    group.dailyMetricTimeSeries.map((item) => [item.dailyMetric, item.timeSeries.datedValues] as const),
  ));

  function metricTotal(metricNames: readonly string[], from: string, to: string): number | null {
    let sum = 0;
    for (const metric of metricNames) {
      const values = series.get(metric);
      if (!values) return null;
      const window = values.filter(({ date }) => {
        const day = formatDateParts(date);
        return day >= from && day <= to;
      });
      if (!window.length) return null;
      for (const { value } of window) sum += value ?? 0;
    }
    return sum;
  }

  const metrics: BusinessProfileMetric[] = GROUPS.map(({ label, metrics: groupMetrics }) => {
    const current = metricTotal(groupMetrics, start, end);
    const previous = metricTotal(groupMetrics, previousStart, previousEnd);
    return {
      label,
      current,
      previous,
      changePercent: computeChangePercent(current, previous),
    };
  });

  const mapsMobile = metricTotal(["BUSINESS_IMPRESSIONS_MOBILE_MAPS"], start, end) ?? 0;
  const mapsDesktop = metricTotal(["BUSINESS_IMPRESSIONS_DESKTOP_MAPS"], start, end) ?? 0;
  const searchMobile = metricTotal(["BUSINESS_IMPRESSIONS_MOBILE_SEARCH"], start, end) ?? 0;
  const searchDesktop = metricTotal(["BUSINESS_IMPRESSIONS_DESKTOP_SEARCH"], start, end) ?? 0;
  const totalImpressions = mapsMobile + mapsDesktop + searchMobile + searchDesktop;
  const mobileTotal = mapsMobile + searchMobile;
  const mapsTotal = mapsMobile + mapsDesktop;

  const deviceBreakdown: BusinessProfileDeviceBreakdown = {
    mapsMobile,
    mapsDesktop,
    searchMobile,
    searchDesktop,
    totalImpressions,
    mobileShare: totalImpressions > 0 ? Math.round((mobileTotal / totalImpressions) * 1000) / 10 : null,
    mapsShare: totalImpressions > 0 ? Math.round((mapsTotal / totalImpressions) * 1000) / 10 : null,
  };

  const directions = metricTotal(["BUSINESS_DIRECTION_REQUESTS"], start, end) ?? 0;
  const calls = metricTotal(["CALL_CLICKS"], start, end) ?? 0;
  const websites = metricTotal(["WEBSITE_CLICKS"], start, end) ?? 0;
  const totalActions = directions + calls + websites;

  const actionSummary: BusinessProfileActionSummary = {
    totalImpressions,
    totalActions,
    actionRate: totalImpressions > 0 ? Math.round((totalActions / totalImpressions) * 1000) / 10 : null,
  };

  // 현재 기간 일별 시계열 조합
  const dailyMap = new Map<string, BusinessProfileDailyPoint>();
  const ensureDay = (day: string): BusinessProfileDailyPoint => {
    let entry = dailyMap.get(day);
    if (!entry) {
      entry = {
        date: day,
        mapsImpressions: 0,
        searchImpressions: 0,
        totalImpressions: 0,
        directionRequests: 0,
        callClicks: 0,
        websiteClicks: 0,
        totalActions: 0,
      };
      dailyMap.set(day, entry);
    }
    return entry;
  };

  for (const [metricName, values] of series.entries()) {
    for (const item of values) {
      const day = formatDateParts(item.date);
      if (day < start || day > end) continue;
      const point = ensureDay(day);
      const val = item.value ?? 0;
      if (metricName === "BUSINESS_IMPRESSIONS_DESKTOP_MAPS" || metricName === "BUSINESS_IMPRESSIONS_MOBILE_MAPS") {
        point.mapsImpressions += val;
        point.totalImpressions += val;
      } else if (metricName === "BUSINESS_IMPRESSIONS_DESKTOP_SEARCH" || metricName === "BUSINESS_IMPRESSIONS_MOBILE_SEARCH") {
        point.searchImpressions += val;
        point.totalImpressions += val;
      } else if (metricName === "BUSINESS_DIRECTION_REQUESTS") {
        point.directionRequests += val;
        point.totalActions += val;
      } else if (metricName === "CALL_CLICKS") {
        point.callClicks += val;
        point.totalActions += val;
      } else if (metricName === "WEBSITE_CLICKS") {
        point.websiteClicks += val;
        point.totalActions += val;
      }
    }
  }

  const dailyTrend = Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date));

  return { metrics, deviceBreakdown, actionSummary, dailyTrend };
}

export function parseSearchKeywordsPayload(
  raw: unknown,
  periodLabel: string,
): Extract<BusinessProfileKeywordsSection, { status: "ok" }> {
  const parsed = searchKeywordsResponseSchema.parse(raw);
  const items: BusinessProfileKeywordItem[] = parsed.searchKeywordsCounts
    .map((entry) => ({
      keyword: entry.searchKeyword,
      impressions: entry.insightsValue?.value ?? null,
      threshold: entry.insightsValue?.threshold ?? null,
    }))
    .sort((a, b) => {
      const aVal = a.impressions ?? -1;
      const bVal = b.impressions ?? -1;
      if (aVal !== bVal) return bVal - aVal;
      return (b.threshold ?? 0) - (a.threshold ?? 0);
    })
    .slice(0, 20);
  return { status: "ok", periodLabel, items };
}

export function parseReviewsPayload(
  raw: unknown,
): Extract<BusinessProfileReviewsSection, { status: "ok" }> {
  const parsed = reviewsResponseSchema.parse(raw);
  const items: BusinessProfileReviewItem[] = parsed.reviews.map((review, index) => {
    const rating = review.starRating ? (STAR_RATING_MAP[review.starRating] ?? 0) : 0;
    const replyComment = review.reviewReply?.comment?.trim() || null;
    return {
      id: review.reviewId || review.name || `review-${index}`,
      reviewerName: review.reviewer?.isAnonymous ? "익명" : (review.reviewer?.displayName?.trim() || "구글 사용자"),
      rating,
      comment: review.comment?.trim() || null,
      createTime: review.createTime ?? null,
      updateTime: review.updateTime ?? null,
      hasReply: Boolean(replyComment),
      replyComment,
      replyUpdateTime: review.reviewReply?.updateTime ?? null,
    };
  });

  return {
    status: "ok",
    averageRating: typeof parsed.averageRating === "number" ? Math.round(parsed.averageRating * 10) / 10 : null,
    totalReviewCount: parsed.totalReviewCount ?? items.length,
    unrepliedCount: items.filter((item) => !item.hasReply).length,
    recentCount: items.length,
    items,
  };
}

export function parseBusinessInfoPayload(raw: unknown): BusinessProfileRawInfo {
  const parsed = businessInfoResponseSchema.parse(raw);
  return {
    title: parsed.title?.trim() || null,
    primaryPhone: parsed.phoneNumbers?.primaryPhone?.trim() || null,
    websiteUri: parsed.websiteUri?.trim() || null,
    mapsUri: parsed.metadata?.mapsUri?.trim() || null,
    newReviewUri: parsed.metadata?.newReviewUri?.trim() || null,
    regularHours: (parsed.regularHours?.periods ?? []).map((period) => ({
      openDay: period.openDay,
      openTime: formatTimeOfDay(period.openTime),
      closeTime: formatTimeOfDay(period.closeTime),
    })),
  };
}

async function fetchSearchKeywords(
  accessToken: string,
  locationId: string,
  start: string,
  end: string,
): Promise<BusinessProfileKeywordsSection> {
  const [startYear, startMonth] = start.split("-").map(Number);
  const [endYear, endMonth] = end.split("-").map(Number);
  const periodLabel = startYear === endYear && startMonth === endMonth
    ? `${startYear}.${String(startMonth).padStart(2, "0")}`
    : `${startYear}.${String(startMonth).padStart(2, "0")} ~ ${endYear}.${String(endMonth).padStart(2, "0")}`;

  const url = new URL(`https://businessprofileperformance.googleapis.com/v1/locations/${locationId}/searchkeywords/impressions/monthly`);
  url.searchParams.set("monthlyRange.start_month.year", String(startYear));
  url.searchParams.set("monthlyRange.start_month.month", String(startMonth));
  url.searchParams.set("monthlyRange.end_month.year", String(endYear));
  url.searchParams.set("monthlyRange.end_month.month", String(endMonth));
  url.searchParams.set("pageSize", "50");

  try {
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      return { status: "unavailable", message: "구글 프로필 유입 검색어를 불러오지 못했습니다." };
    }
    return parseSearchKeywordsPayload(await response.json(), periodLabel);
  } catch {
    return { status: "unavailable", message: "구글 프로필 유입 검색어를 불러오지 못했습니다." };
  }
}

async function fetchRawBusinessInfo(
  accessToken: string,
  locationId: string,
): Promise<{ status: "ok"; info: BusinessProfileRawInfo } | { status: "unavailable"; message: string }> {
  const url = new URL(`https://mybusinessbusinessinformation.googleapis.com/v1/locations/${locationId}`);
  url.searchParams.set("readMask", "title,phoneNumbers,websiteUri,regularHours,metadata");

  try {
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      return {
        status: "unavailable",
        message: "Business Information API가 활성화되어 있는지 확인해 주세요.",
      };
    }
    return { status: "ok", info: parseBusinessInfoPayload(await response.json()) };
  } catch {
    return {
      status: "unavailable",
      message: "구글 병원 프로필 등록 정보를 불러오지 못했습니다.",
    };
  }
}

async function resolveAccountId(accessToken: string, configuredAccountId: string | null): Promise<string | null> {
  if (configuredAccountId) return configuredAccountId;
  try {
    const response = await fetch("https://mybusinessaccountmanagement.googleapis.com/v1/accounts", {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) return null;
    const parsed = accountsResponseSchema.parse(await response.json());
    for (const account of parsed.accounts) {
      const match = account.name.match(/^accounts\/(\d+)$/);
      if (match) return match[1];
    }
    return null;
  } catch {
    return null;
  }
}

async function fetchReviewsSummary(
  accessToken: string,
  config: BusinessProfileConfig,
): Promise<BusinessProfileReviewsSection> {
  const accountId = await resolveAccountId(accessToken, config.accountId);
  if (!accountId) {
    return {
      status: "unavailable",
      message: "리뷰 조회를 위해 GOOGLE_BUSINESS_PROFILE_ACCOUNT_ID 설정 또는 Account Management API 활성화가 필요합니다.",
    };
  }

  const url = new URL(`https://mybusiness.googleapis.com/v4/accounts/${accountId}/locations/${config.locationId}/reviews`);
  url.searchParams.set("pageSize", "20");
  url.searchParams.set("orderBy", "updateTime desc");

  try {
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      return {
        status: "unavailable",
        message: "구글 리뷰 목록을 불러오지 못했습니다. (My Business v4 리뷰 API 권한 확인 필요)",
      };
    }
    return parseReviewsPayload(await response.json());
  } catch {
    return {
      status: "unavailable",
      message: "구글 리뷰 목록을 불러오지 못했습니다.",
    };
  }
}

export interface BusinessProfileRawBundle {
  period: BusinessProfilePeriod;
  start: string;
  end: string;
  previousStart: string;
  previousEnd: string;
  metrics: BusinessProfileMetric[];
  deviceBreakdown: BusinessProfileDeviceBreakdown;
  actionSummary: BusinessProfileActionSummary;
  dailyTrend: BusinessProfileDailyPoint[];
  keywords: BusinessProfileKeywordsSection;
  reviews: BusinessProfileReviewsSection;
  rawInfo: { status: "ok"; info: BusinessProfileRawInfo } | { status: "unavailable"; message: string };
}

export async function fetchBusinessProfileAccessToken(config: BusinessProfileConfig): Promise<string> {
  const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      refresh_token: config.refreshToken,
      grant_type: "refresh_token",
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!tokenResponse.ok) throw new Error("Business Profile token refresh failed");
  const { access_token: accessToken } = z.object({ access_token: z.string().min(1) }).parse(await tokenResponse.json());
  return accessToken;
}

export async function fetchBusinessProfileRawBundle(
  config: BusinessProfileConfig,
  today: string,
  period: BusinessProfilePeriod = "30d",
): Promise<BusinessProfileRawBundle> {
  const days = getPeriodDays(period);
  const end = offsetDate(today, -3);
  const start = offsetDate(end, -(days - 1));
  const previousEnd = offsetDate(start, -1);
  const previousStart = offsetDate(previousEnd, -(days - 1));

  const accessToken = await fetchBusinessProfileAccessToken(config);

  const perfUrl = new URL(`https://businessprofileperformance.googleapis.com/v1/locations/${config.locationId}:fetchMultiDailyMetricsTimeSeries`);
  for (const group of GROUPS) {
    for (const metric of group.metrics) perfUrl.searchParams.append("dailyMetrics", metric);
  }
  for (const [boundary, date] of [["start_date", previousStart], ["end_date", end]]) {
    const [year, month, day] = date.split("-").map(Number);
    for (const [part, value] of Object.entries({ year, month, day })) {
      perfUrl.searchParams.set(`dailyRange.${boundary}.${part}`, String(value));
    }
  }

  const [perfResponse, keywords, rawInfo, reviews] = await Promise.all([
    fetch(perfUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    }),
    fetchSearchKeywords(accessToken, config.locationId, start, end),
    fetchRawBusinessInfo(accessToken, config.locationId),
    fetchReviewsSummary(accessToken, config),
  ]);

  if (!perfResponse.ok) throw new Error("Business Profile performance request failed");
  const payload = performanceResponseSchema.parse(await perfResponse.json());
  const { metrics, deviceBreakdown, actionSummary, dailyTrend } = buildPerformanceAnalytics(
    payload,
    start,
    end,
    previousStart,
    previousEnd,
  );

  return {
    period,
    start,
    end,
    previousStart,
    previousEnd,
    metrics,
    deviceBreakdown,
    actionSummary,
    dailyTrend,
    keywords,
    reviews,
    rawInfo,
  };
}

export function assembleBusinessProfilePerformance(
  bundle: BusinessProfileRawBundle,
  siteReference?: SiteProfileReference,
): BusinessProfilePerformanceReady {
  const profileCheck: BusinessProfileConsistencySection = bundle.rawInfo.status === "ok" && siteReference
    ? compareBusinessProfileWithSite(bundle.rawInfo.info, siteReference)
    : bundle.rawInfo.status === "unavailable"
      ? { status: "unavailable", message: bundle.rawInfo.message }
      : { status: "unavailable", message: "사이트 기준 정보를 확인하지 못했습니다." };

  return {
    configured: true,
    period: bundle.period,
    start: bundle.start,
    end: bundle.end,
    previousStart: bundle.previousStart,
    previousEnd: bundle.previousEnd,
    metrics: bundle.metrics,
    deviceBreakdown: bundle.deviceBreakdown,
    actionSummary: bundle.actionSummary,
    dailyTrend: bundle.dailyTrend,
    keywords: bundle.keywords,
    reviews: bundle.reviews,
    profileCheck,
  };
}

export async function fetchBusinessProfilePerformance(
  config: BusinessProfileConfig,
  today: string,
  options?: { period?: BusinessProfilePeriod; siteReference?: SiteProfileReference },
): Promise<BusinessProfilePerformanceReady> {
  const bundle = await fetchBusinessProfileRawBundle(config, today, options?.period ?? "30d");
  return assembleBusinessProfilePerformance(bundle, options?.siteReference);
}

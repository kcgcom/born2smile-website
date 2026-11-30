import { addDaysYMD, getTodayKST } from "@/lib/date";
import type { CategoryKeywords, KeywordCategorySlug, SearchIntent } from "@/lib/keyword-taxonomy/types";
import type { CategoryTrendData } from "@/lib/trend-analysis";
import type { TaxonomyCodeDiff } from "@/lib/admin-taxonomy-refresh";
import type { TrendOverviewCategory, TrendSummaryData } from "../shared";

export interface TaxonomyGovernanceState {
  active: { version: number | null; keywords: number; subgroups: number };
  pending: { version: number; keywords: number; subgroups: number } | null;
  pendingCandidateCount: number;
  versions: Array<{
    version: number;
    status: "pending" | "active" | "archived";
    changeSummary: string;
    createdBy: string;
    createdAt: string;
  }>;
  diff: TaxonomyCodeDiff | null;
  codeDiff: TaxonomyCodeDiff;
  codeMatchesActive: boolean;
  codeMatchesPending: boolean;
}

export interface RefreshConfirmation {
  kind: "stage-code" | "pending";
  isConflict: boolean;
  version: number | null;
  title: string;
  diff: TaxonomyCodeDiff;
}

export type TrendSummaryResult = { weightedAvg: number; stdDev: number; count: number } | null;

export const INTENT_LABELS: Record<SearchIntent, string> = {
  informational: "정보",
  commercial: "비교/검토",
  transactional: "전환",
  navigational: "탐색",
};

export const INTENT_OPTION_LABELS: Record<SearchIntent, string> = {
  informational: "정보형",
  commercial: "비교/검토",
  transactional: "전환형",
  navigational: "탐색형",
};

export const INTENT_COLORS: Record<SearchIntent, string> = {
  informational: "bg-blue-100 text-blue-700",
  commercial: "bg-amber-100 text-amber-700",
  transactional: "bg-green-100 text-green-700",
  navigational: "bg-purple-100 text-purple-700",
};

export const INTENT_BAR_COLORS: Record<SearchIntent, string> = {
  informational: "bg-blue-400",
  commercial: "bg-amber-400",
  transactional: "bg-green-400",
  navigational: "bg-purple-400",
};

export const SUB_GROUP_COLORS = [
  "#2563EB", "#C9962B", "#16A34A", "#9333EA", "#0891B2",
  "#DC2626", "#EA580C", "#D946EF", "#65A30D",
];

const KST_MONTH_DAY_TIME = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  month: "numeric",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

const KST_MONTH_DAY = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  month: "numeric",
  day: "numeric",
});

export function formatSnapshotDate(value: string): string {
  return KST_MONTH_DAY_TIME.format(new Date(value));
}

export function formatCandidateDate(value: string): string {
  return KST_MONTH_DAY.format(new Date(value));
}

export function getIntentDistribution(cat: CategoryKeywords) {
  const counts: Record<SearchIntent, number> = {
    informational: 0,
    commercial: 0,
    transactional: 0,
    navigational: 0,
  };
  for (const sg of cat.subGroups) {
    counts[sg.searchIntent] += 1;
  }
  return counts;
}

/** 시계열 데이터에서 최근 N일에 해당하는 데이터만 추출 */
export function sliceTimeSeries(
  subGroups: CategoryTrendData["subGroups"],
  days: number,
): CategoryTrendData["subGroups"] {
  const cutoffStr = addDaysYMD(getTodayKST(), -days);
  return subGroups.map((sg) => ({
    ...sg,
    data: sg.data.filter((d) => d.period >= cutoffStr),
  }));
}

/** 플랫폼 평균 대비 정규화 변화율 및 추세 방향 계산 */
export function calcNormalizedChangeRate(
  changeRate: number,
  platformAvg: number | null | undefined,
): { pct: number; trend: "rising" | "falling" | "stable" } {
  const pct = platformAvg != null
    ? ((1 + changeRate / 100) / (1 + platformAvg / 100) - 1) * 100
    : changeRate;
  const trend = pct > 0.5 ? "rising" : pct < -0.5 ? "falling" : "stable";
  return { pct, trend };
}

export function mergeTrendOverview(
  volumeData: TrendSummaryData | undefined | null,
  trendShortData: TrendSummaryData | undefined | null,
  trendLongData: TrendSummaryData | undefined | null,
) {
  const validVolume = volumeData?.taxonomyMeta ? volumeData : null;
  const validShort = trendShortData?.taxonomyMeta ? trendShortData : null;
  if (!validVolume && !validShort) return null;
  return {
    ...(validVolume ?? validShort)!,
    shortTermDetail: validShort?.shortTermDetail ?? validVolume?.shortTermDetail,
    longTermDetail: trendLongData?.longTermDetail ?? validShort?.longTermDetail,
    categories: (validShort?.categories ?? validVolume?.categories)?.map((cat) => {
      const volCat = validVolume?.categories?.find((c) => c.slug === cat.slug);
      return {
        ...cat,
        monthlyTotalVolume: cat.monthlyTotalVolume ?? volCat?.monthlyTotalVolume,
        subGroupVolumes: cat.subGroupVolumes ?? volCat?.subGroupVolumes,
      };
    }),
  };
}

export function calcCategoryChangeRates(
  detail: CategoryTrendData[] | undefined,
  categories: TrendOverviewCategory[] | undefined,
): Map<KeywordCategorySlug, number> {
  const map = new Map<KeywordCategorySlug, number>();
  if (!detail) return map;
  for (const catData of detail) {
    const catOverview = categories?.find((c) => c.slug === catData.slug);
    const sgVolumes = catOverview?.subGroupVolumes;
    if (!sgVolumes) continue;
    let totalVol = 0;
    let weightedSum = 0;
    for (const sg of catData.subGroups) {
      const vol = sgVolumes[sg.name] ?? 0;
      if (vol <= 0) continue;
      weightedSum += sg.changeRate * vol;
      totalVol += vol;
    }
    if (totalVol > 0) map.set(catData.slug, weightedSum / totalVol);
  }
  return map;
}

export function calcWeightedTrendSummary(
  detail: CategoryTrendData[] | undefined,
  categories: TrendOverviewCategory[] | undefined,
): TrendSummaryResult {
  if (!detail || detail.length === 0) return null;
  const items: Array<{ changeRate: number; volume: number }> = [];
  for (const cat of detail) {
    const catOverview = categories?.find((c) => c.slug === cat.slug);
    if (!catOverview) continue;
    const volumeMap = catOverview.subGroupVolumes;
    for (const sg of cat.subGroups) {
      const volume = volumeMap?.[sg.name] ?? 0;
      if (volume <= 0) continue;
      items.push({ changeRate: sg.changeRate, volume });
    }
  }
  if (items.length === 0) return null;
  const totalVolume = items.reduce((s, i) => s + i.volume, 0);
  const weightedAvg = items.reduce((s, i) => s + i.changeRate * i.volume, 0) / totalVolume;
  const simpleAvg = items.reduce((s, i) => s + i.changeRate, 0) / items.length;
  const variance = items.reduce((s, i) => s + Math.pow(i.changeRate - simpleAvg, 2), 0) / items.length;
  return { weightedAvg, stdDev: Math.sqrt(variance), count: items.length };
}

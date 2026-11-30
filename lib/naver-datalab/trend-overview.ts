import { createCachedFetcher, CACHE_TTL } from "@/app/api/admin/_lib/cache";
import { fetchNaverDatalabByCategory, type NaverDatalabData } from "@/lib/admin-naver-datalab";
import type { CategoryKeywords, KeywordCategorySlug } from "@/lib/keyword-taxonomy/types";
import { getActiveKeywordTaxonomy } from "@/lib/admin-keyword-taxonomy";
import {
  analyzeTrend,
  analyzeContentGap,
  buildSyntheticCategoryData,
  type CategoryTrendData,
  type VolumeDataEntry,
} from "@/lib/trend-analysis";
import { getAllPublishedPosts } from "@/lib/blog-supabase";
import { buildSubGroupVolumes, fetchVolumeOverviewData } from "./volume-overview";
import { getActiveDatalabSnapshot, type TrendDetailScope } from "./datalab-snapshot";

export type { TrendDetailScope };

export const VALID_PERIODS = ["1m", "3m", "1y", "3y", "10y"] as const;
export type TrendOverviewMode = "volume" | "trend" | "strategy";

const SHORT_TERM_PERIOD = "6m";
const LONG_TERM_PERIOD = "3y";
const RATE_LIMIT_DELAY_MS = 500;

export interface TrendOverviewCategory {
  category: KeywordCategorySlug;
  slug: KeywordCategorySlug;
  overallTrend: "rising" | "falling" | "stable" | null;
  changeRate: number | null;
  topSubGroup: string | null;
  subGroupCount: number | null;
  risingCount: number | null;
  fallingCount: number | null;
  stableCount: number | null;
  monthlyTotalVolume: number | null | undefined;
  subGroupVolumes: Record<string, number> | null;
  error: string | null;
}

export interface TrendOverviewBaseData {
  mode: TrendOverviewMode;
  period: { start: string; end: string } | null;
  categories: TrendOverviewCategory[];
  successfulCategoryData: CategoryTrendData[];
  /** 6개월 일별 시계열 (1m/3m 기간 선택용) */
  shortTermDetail: CategoryTrendData[];
  /** 3년 주별 시계열 (1y/3y 기간 선택용) */
  longTermDetail: CategoryTrendData[];
  volumeData: Record<string, VolumeDataEntry> | undefined;
  volumeSource: "searchad" | "datalab-fallback";
  volumeCoverage: number | null;
  keywordTaxonomy: CategoryKeywords[];
  taxonomyMeta: { version: number | null; source: "supabase" | "code-fallback"; createdAt: string | null };
}

export interface TrendOverviewWithGapData extends TrendOverviewBaseData {
  contentGap: ReturnType<typeof analyzeContentGap>;
}

function createRateLimiter(delayMs: number) {
  let lastCallTime = 0;
  return async <T>(fn: () => Promise<T>): Promise<T> => {
    const elapsed = Date.now() - lastCallTime;
    if (lastCallTime > 0 && elapsed < delayMs) {
      await new Promise((resolve) => setTimeout(resolve, delayMs - elapsed));
    }
    lastCallTime = Date.now();
    return fn();
  };
}

async function mapSettledSequential<T, R>(
  items: T[],
  worker: (item: T, index: number) => Promise<R>,
): Promise<PromiseSettledResult<R>[]> {
  const results: PromiseSettledResult<R>[] = [];
  for (let i = 0; i < items.length; i++) {
    try {
      results.push({ status: "fulfilled", value: await worker(items[i], i) });
    } catch (error) {
      results.push({ status: "rejected", reason: error });
    }
  }
  return results;
}

function enrichSubGroups(groups: NaverDatalabData["groups"]) {
  return groups.map((group) => {
    const { direction, changeRate, currentAvg } = analyzeTrend(group.data);
    return {
      name: group.title,
      trend: direction,
      changeRate,
      currentAvg,
      data: group.data,
    };
  });
}

function createEmptyCategoryOverview(
  ck: CategoryKeywords,
  volumeData: Record<string, VolumeDataEntry> | undefined,
  error: string | null,
): TrendOverviewCategory {
  const { monthlyTotalVolume, subGroupVolumes } = buildSubGroupVolumes(
    ck.category,
    ck.subGroups.map((sg) => sg.name),
    volumeData,
  );
  return {
    category: ck.category,
    slug: ck.slug,
    overallTrend: null,
    changeRate: null,
    topSubGroup: null,
    subGroupCount: ck.subGroups.length,
    risingCount: null,
    fallingCount: null,
    stableCount: null,
    monthlyTotalVolume,
    subGroupVolumes,
    error,
  };
}

export async function getTrendOverviewBaseData(
  mode: TrendOverviewMode,
  force = false,
  detail: TrendDetailScope = "both",
): Promise<TrendOverviewBaseData> {
  const activeTaxonomy = await getActiveKeywordTaxonomy();
  const keywordTaxonomy = activeTaxonomy.taxonomy;
  const fetchDatalab = mode === "strategy" || mode === "trend";
  const fetchVolume = mode === "strategy" || mode === "volume";

  const scheduleApiCall = createRateLimiter(RATE_LIMIT_DELAY_MS);

  const fetchCategoryData = (period: string) =>
    mapSettledSequential(keywordTaxonomy, async (ck) => {
      if (force) {
        const raw = await scheduleApiCall(() => fetchNaverDatalabByCategory(ck.subGroups, period));
        return { ck, raw };
      }
      const getData = createCachedFetcher(
        `naver-trend-${ck.slug}-${period}-taxonomy-${activeTaxonomy.version ?? "code"}`,
        () => scheduleApiCall(() => fetchNaverDatalabByCategory(ck.subGroups, period)),
        CACHE_TTL.NAVER_DATALAB,
      );
      const raw = await getData();
      return { ck, raw };
    });

  const needShort = fetchDatalab && (detail === "both" || detail === "short");
  const needLong = fetchDatalab && (detail === "both" || detail === "long");

  // DataLab 단기/장기를 직렬 호출 (API 속도 제한 방지), SearchAd 볼륨은 병렬 실행
  const storedDatalab = fetchDatalab && activeTaxonomy.version != null
    ? await getActiveDatalabSnapshot(activeTaxonomy.version, keywordTaxonomy, detail)
    : null;
  const volumeResultPromise = fetchVolume
    ? fetchVolumeOverviewData(keywordTaxonomy, activeTaxonomy.version)
    : Promise.resolve(undefined);
  const shortTermResults = needShort
    ? storedDatalab?.shortTerm ?? await fetchCategoryData(SHORT_TERM_PERIOD)
    : null;
  const longTermResults = needLong
    ? storedDatalab?.longTerm ?? await fetchCategoryData(LONG_TERM_PERIOD)
    : null;
  const volumeResult = await volumeResultPromise;

  const volumeData = volumeResult && "data" in volumeResult ? volumeResult.data : undefined;
  const volumeCoverage = volumeResult && "coverage" in volumeResult ? volumeResult.coverage : null;

  let successfulCategoryData: CategoryTrendData[];
  let categories: TrendOverviewCategory[];
  let periodDates: { start: string; end: string } | null = null;

  if (shortTermResults) {
    successfulCategoryData = [];

    categories = shortTermResults.map((result, index) => {
      const ck = keywordTaxonomy[index];
      if (result.status === "rejected") {
        const message = result.reason instanceof Error ? result.reason.message : "데이터를 불러올 수 없습니다";
        return createEmptyCategoryOverview(ck, volumeData, message);
      }

      const enrichedSubGroups = enrichSubGroups(result.value.raw.groups);
      const risingCount = enrichedSubGroups.filter((sg) => sg.trend === "rising").length;
      const fallingCount = enrichedSubGroups.filter((sg) => sg.trend === "falling").length;
      const stableCount = enrichedSubGroups.filter((sg) => sg.trend === "stable").length;

      const overallTrend =
        risingCount > fallingCount && risingCount > stableCount
          ? "rising"
          : fallingCount > risingCount && fallingCount > stableCount
            ? "falling"
            : "stable";

      const changeRate = enrichedSubGroups.reduce(
        (max, sg) => (Math.abs(sg.changeRate) > Math.abs(max) ? sg.changeRate : max),
        0,
      );
      const topSubGroup = enrichedSubGroups.reduce(
        (top, sg) => (sg.currentAvg > top.currentAvg ? sg : top),
        enrichedSubGroups[0],
      );

      successfulCategoryData.push({
        category: ck.category,
        slug: ck.slug,
        subGroups: enrichedSubGroups,
      });

      const { monthlyTotalVolume, subGroupVolumes } = buildSubGroupVolumes(
        ck.category,
        enrichedSubGroups.map((sg) => sg.name),
        volumeData,
      );

      return {
        category: ck.category,
        slug: ck.slug,
        overallTrend,
        changeRate,
        topSubGroup: topSubGroup?.name ?? null,
        subGroupCount: enrichedSubGroups.length,
        risingCount,
        fallingCount,
        stableCount,
        monthlyTotalVolume,
        subGroupVolumes,
        error: null,
      };
    });

    const firstSuccess = shortTermResults.find((result) => result.status === "fulfilled");
    if (firstSuccess && firstSuccess.status === "fulfilled") {
      periodDates = firstSuccess.value.raw.period;
    }
  } else {
    successfulCategoryData = buildSyntheticCategoryData(keywordTaxonomy);
    categories = keywordTaxonomy.map((ck) => createEmptyCategoryOverview(ck, volumeData, null));
  }

  categories.sort((a, b) => {
    const av = a.monthlyTotalVolume;
    const bv = b.monthlyTotalVolume;
    if (av != null && bv != null) return bv - av;
    if (av != null) return -1;
    if (bv != null) return 1;
    return Math.abs(b.changeRate ?? 0) - Math.abs(a.changeRate ?? 0);
  });

  const longTermDetail: CategoryTrendData[] = longTermResults
    ? longTermResults
      .map((result, index) => {
        if (result.status === "rejected") return null;
        const ck = keywordTaxonomy[index];
        return {
          category: ck.category,
          slug: ck.slug,
          subGroups: enrichSubGroups(result.value.raw.groups),
        };
      })
      .filter((value): value is CategoryTrendData => value != null)
    : [];

  return {
    mode,
    period: periodDates,
    categories,
    successfulCategoryData,
    shortTermDetail: successfulCategoryData,
    longTermDetail,
    volumeData,
    volumeSource: volumeData ? "searchad" : "datalab-fallback",
    volumeCoverage,
    keywordTaxonomy,
    taxonomyMeta: {
      version: activeTaxonomy.version,
      source: activeTaxonomy.source,
      createdAt: activeTaxonomy.createdAt,
    },
  };
}

export async function getTrendOverviewWithGapData(
  mode: TrendOverviewMode,
  force = false,
  detail: TrendDetailScope = "both",
): Promise<TrendOverviewWithGapData> {
  const isStrategyMode = mode === "strategy";

  const [baseData, publishedPosts] = await Promise.all([
    getTrendOverviewBaseData(mode, force, detail),
    isStrategyMode ? getAllPublishedPosts() : Promise.resolve([]),
  ]);

  const contentGap = isStrategyMode
    ? analyzeContentGap(
      baseData.successfulCategoryData,
      publishedPosts,
      baseData.keywordTaxonomy,
      baseData.volumeData,
    )
    : [];

  return {
    ...baseData,
    contentGap,
  };
}

import type {
  CategoryKeywords,
  KeywordCategorySlug,
} from "@/lib/keyword-taxonomy/types";
import type { CategoryTrendData } from "@/lib/trend-analysis";

// ---------------------------------------------------------------
// 공유 타입 (insight/analytics 컴포넌트 간 공유)
// ---------------------------------------------------------------

export interface MetricValue {
  value: number;
  change: number | null;
}

export interface TrendOverviewCategory {
  category: KeywordCategorySlug;
  slug: KeywordCategorySlug;
  overallTrend?: "rising" | "falling" | "stable" | null;
  changeRate?: number | null;
  topSubGroup?: string | null;
  subGroupCount?: number | null;
  risingCount?: number | null;
  fallingCount?: number | null;
  stableCount?: number | null;
  monthlyTotalVolume?: number | null;
  subGroupVolumes?: Record<string, number> | null;
  error: string | null;
}

export interface TrendSummaryData {
  mode: "volume" | "trend";
  period: { start: string; end: string } | null;
  categories: TrendOverviewCategory[];
  contentGap: [];
  /** 6개월 일별 시계열 (1m/3m 기간 선택용) */
  shortTermDetail?: CategoryTrendData[];
  /** 3년 주별 시계열 (1y/3y 기간 선택용) */
  longTermDetail?: CategoryTrendData[];
  volumeSource: "searchad" | "datalab-fallback";
  volumeCoverage: number | null;
  keywordTaxonomy: CategoryKeywords[];
  taxonomyMeta: { version: number | null; source: "supabase" | "code-fallback"; createdAt: string | null };
}

// ---------------------------------------------------------------
// 공유 포맷 유틸리티
// ---------------------------------------------------------------

export { formatDuration } from "@/lib/format";

"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import {
  BarChart3,
  Layers,
  Loader2,
  Minus,
  Tag,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import {
  getBlogCategoryForKeywordTopic,
  getKeywordCategoryLabel,
  type CategoryKeywords,
  type KeywordCategorySlug,
  type KeywordSubGroup,
  type SearchIntent,
} from "@/lib/keyword-taxonomy/types";
import { isBlogCategorySlug } from "@/lib/blog";
import { AdminActionButton } from "@/components/admin/AdminChrome";
import type { CategoryTrendData } from "@/lib/trend-analysis";
import type { TrendOverviewCategory } from "../shared";
import {
  INTENT_BAR_COLORS,
  INTENT_COLORS,
  INTENT_LABELS,
  SUB_GROUP_COLORS,
  calcNormalizedChangeRate,
  getIntentDistribution,
  sliceTimeSeries,
  type TrendSummaryResult,
} from "./taxonomy-metrics";

interface SubGroupChartProps {
  subGroups: CategoryTrendData["subGroups"];
}

const SubGroupLineChart = dynamic(
  () =>
    import("recharts").then((mod) => {
      function Chart({ subGroups }: SubGroupChartProps) {
        const periodMap = new Map<string, Record<string, number | string>>();
        for (const sg of subGroups) {
          for (const d of sg.data) {
            if (!periodMap.has(d.period)) periodMap.set(d.period, { period: d.period });
            periodMap.get(d.period)![sg.name] = d.ratio;
          }
        }
        const chartData = Array.from(periodMap.values()).sort((a, b) =>
          (a.period as string).localeCompare(b.period as string),
        );

        return (
          <mod.ResponsiveContainer width="100%" height={260}>
            <mod.LineChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: -20 }}>
              <mod.CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <mod.XAxis dataKey="period" tick={{ fontSize: 11 }} tickLine={false} />
              <mod.YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
              <mod.Tooltip
                formatter={(value, name) => [
                  typeof value === "number" ? value.toFixed(1) : String(value ?? ""),
                  String(name ?? ""),
                ]}
                contentStyle={{ fontSize: 12 }}
              />
              <mod.Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
              {subGroups.map((sg, idx) => (
                <mod.Line
                  key={sg.name}
                  type="monotone"
                  dataKey={sg.name}
                  name={sg.name}
                  stroke={SUB_GROUP_COLORS[idx % SUB_GROUP_COLORS.length]}
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 4 }}
                />
              ))}
            </mod.LineChart>
          </mod.ResponsiveContainer>
        );
      }
      return Chart;
    }),
  { ssr: false },
);

function TrendIcon({ trend }: { trend: "rising" | "falling" | "stable" }) {
  if (trend === "rising") return <TrendingUp size={14} className="text-green-600" />;
  if (trend === "falling") return <TrendingDown size={14} className="text-red-600" />;
  return <Minus size={14} className="text-gray-400" />;
}

function IntentBar({ cat }: { cat: CategoryKeywords }) {
  const dist = getIntentDistribution(cat);
  const total = cat.subGroups.length;
  if (total === 0) return null;

  const segments = (Object.entries(dist) as [SearchIntent, number][]).filter(([, v]) => v > 0);

  return (
    <div className="flex items-center gap-2">
      <div className="flex h-1.5 flex-1 overflow-hidden rounded-full bg-gray-100">
        {segments.map(([intent, count]) => (
          <div
            key={intent}
            className={`${INTENT_BAR_COLORS[intent]} transition-all`}
            style={{ width: `${(count / total) * 100}%` }}
          />
        ))}
      </div>
      <div className="flex gap-1">
        {segments.map(([intent, count]) => (
          <span
            key={intent}
            className={`rounded px-1 py-0.5 text-[10px] font-medium ${INTENT_COLORS[intent]}`}
          >
            {INTENT_LABELS[intent]} {count}
          </span>
        ))}
      </div>
    </div>
  );
}

export function CategoryCard({
  cat,
  isSelected,
  onClick,
  trendInfo,
}: {
  cat: CategoryKeywords;
  isSelected: boolean;
  onClick: () => void;
  trendInfo?: TrendOverviewCategory;
}) {
  const totalKw = cat.subGroups.reduce((s, g) => s + g.keywords.length, 0);
  const contentCategories = [...new Set(cat.subGroups.map((group) => getBlogCategoryForKeywordTopic(cat.slug, group.name)))];
  const isAnalysisOnly = contentCategories.length !== 1 || contentCategories[0] !== cat.slug;

  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-xl border bg-white p-4 text-left transition-all hover:shadow-md ${
        isSelected
          ? "border-primary ring-2 ring-primary/20 shadow-md"
          : "border-gray-200 hover:border-gray-300"
      }`}
    >
      <h3 className="text-sm font-semibold text-[var(--foreground)]">
        {getKeywordCategoryLabel(cat.slug)}
      </h3>
      {isAnalysisOnly && (
        <p className="mt-0.5 text-[10px] font-medium text-amber-700">
          발행 · {contentCategories.map(getKeywordCategoryLabel).join(" · ")}
        </p>
      )}

      {trendInfo?.monthlyTotalVolume != null ? (
        <div className="mt-1" title="카테고리 내 모든 핵심 키워드의 주제 검색량 합계">
          <span className="text-[10px] font-medium text-[var(--muted)]">주제 검색량</span>
          <p className="text-lg font-bold leading-tight text-[var(--foreground)] tabular-nums">
            {trendInfo.monthlyTotalVolume.toLocaleString("ko-KR")}
            <span className="ml-0.5 text-xs font-normal text-[var(--muted)]">/월</span>
          </p>
        </div>
      ) : (
        <p className="mt-0.5 text-xs text-gray-400">{cat.slug}</p>
      )}

      <div className="mt-2 flex items-center gap-4 text-xs text-gray-500">
        <span className="flex items-center gap-1">
          <Layers size={12} />
          {cat.subGroups.length}개 그룹
        </span>
        <span className="flex items-center gap-1">
          <Tag size={12} />
          {totalKw}개
        </span>
      </div>

      <div className="mt-3">
        <IntentBar cat={cat} />
      </div>
    </button>
  );
}

function SubGroupPanel({ sg, filter }: { sg: KeywordSubGroup; filter: string }) {
  const q = filter.trim().toLowerCase();

  return (
    <div className="rounded-xl border border-gray-200 bg-white">
      <div className="flex items-center gap-2 px-5 py-3">
        <span className="flex-1 text-sm font-semibold">{sg.name}</span>
        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${INTENT_COLORS[sg.searchIntent]}`}>
          {INTENT_LABELS[sg.searchIntent]}
        </span>
        <span className="text-xs text-gray-400">{sg.keywords.length}개</span>
      </div>

      <div className="border-t border-gray-100 px-5 py-3">
        <div className="flex flex-wrap gap-1.5">
          {sg.keywords.map((kw) => {
            const isMatch = q && kw.toLowerCase().includes(q);
            return (
              <span
                key={kw}
                className={`inline-block rounded-md px-2 py-1 text-xs ${
                  isMatch
                    ? "bg-yellow-100 font-medium text-yellow-800"
                    : "border border-primary/20 bg-primary/10 font-medium text-primary"
                }`}
              >
                {kw}
              </span>
            );
          })}
        </div>
        <p className="mt-2 text-[11px] text-gray-400">
          모든 핵심 키워드의 검색량을 합산해 주제 검색량을 계산합니다.
        </p>
      </div>
    </div>
  );
}

const TREND_PERIODS = [
  { value: "1m", label: "1개월", days: 30, source: "short" as const, unit: "일별" as const },
  { value: "3m", label: "3개월", days: 90, source: "short" as const, unit: "일별" as const },
  { value: "1y", label: "1년", days: 365, source: "long" as const, unit: "주별" as const },
  { value: "3y", label: "3년", days: 1095, source: "long" as const, unit: "주별" as const },
];

function TrendView({
  slug,
  volumeMap,
  shortTermDetail,
  longTermDetail,
  loading,
  shortTermSummary,
  longTermSummary,
}: {
  slug: KeywordCategorySlug;
  volumeMap: Map<string, number>;
  shortTermDetail: CategoryTrendData[] | undefined;
  longTermDetail: CategoryTrendData[] | undefined;
  loading: boolean;
  shortTermSummary: TrendSummaryResult;
  longTermSummary: TrendSummaryResult;
}) {
  const router = useRouter();
  const [selectedPeriod, setSelectedPeriod] = useState("3m");

  const periodConfig = TREND_PERIODS.find((p) => p.value === selectedPeriod) ?? TREND_PERIODS[1];
  const sourceData = periodConfig.source === "short" ? shortTermDetail : longTermDetail;
  const detail = sourceData?.find((c) => c.slug === slug);

  const slicedSubGroups = useMemo(() => {
    if (!detail) return [];
    const sliced = sliceTimeSeries(detail.subGroups, periodConfig.days);
    return [...sliced].sort((a, b) => {
      const va = volumeMap.get(a.name) ?? -1;
      const vb = volumeMap.get(b.name) ?? -1;
      if (va !== -1 || vb !== -1) return vb - va;
      return b.currentAvg - a.currentAvg;
    });
  }, [detail, periodConfig.days, volumeMap]);

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-8 text-sm text-[var(--muted)]">
        <Loader2 size={16} className="animate-spin" />
        트렌드 데이터 로딩 중...
      </div>
    );
  }

  if (!detail || slicedSubGroups.length === 0) {
    return <p className="py-6 text-center text-sm text-gray-400">트렌드 데이터가 없습니다.</p>;
  }

  const activeSummary = periodConfig.source === "short" ? shortTermSummary : longTermSummary;
  const maxAvg = Math.max(...slicedSubGroups.map((s) => s.currentAvg), 1);

  return (
    <div className="space-y-4">
      {activeSummary && (
        <div
          className={`rounded-xl border-2 px-4 py-3 ${
            activeSummary.weightedAvg > 0
              ? "border-green-200 bg-green-50"
              : activeSummary.weightedAvg < 0
                ? "border-red-200 bg-red-50"
                : "border-gray-200 bg-gray-50"
          }`}
        >
          <div className="flex items-center gap-3">
            <span className="text-sm font-medium text-gray-700">네이버 검색 트렌드</span>
            <span
              className={`text-2xl font-bold tabular-nums ${
                activeSummary.weightedAvg > 0 ? "text-green-600" : activeSummary.weightedAvg < 0 ? "text-red-600" : "text-gray-500"
              }`}
            >
              {activeSummary.weightedAvg > 0 ? "▲" : activeSummary.weightedAvg < 0 ? "▼" : "—"}{" "}
              {activeSummary.weightedAvg > 0 ? "+" : ""}{activeSummary.weightedAvg.toFixed(1)}%
            </span>
            <span className="text-xs text-[var(--muted)]">
              편차 {activeSummary.stdDev.toFixed(1)}%
              {activeSummary.stdDev < 10 ? " · 균일" : " · 편차 큼"}
            </span>
            <span className="text-xs text-[var(--muted)]">서브그룹 {activeSummary.count}개</span>
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-gray-400">
            네이버 DataLab 상대 트렌드 변화율을 검색광고 API 월간 검색량으로 가중평균한 추정치입니다. 검색량이 많은 키워드의 변화가 더 크게 반영됩니다.
          </p>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex gap-1">
          {TREND_PERIODS.map((p) => (
            <button
              key={p.value}
              type="button"
              onClick={() => setSelectedPeriod(p.value)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                selectedPeriod === p.value
                  ? "bg-primary text-white"
                  : "bg-gray-100 text-gray-600 hover:bg-gray-200"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
        {slicedSubGroups[0]?.data.length > 0 && (() => {
          const firstDate = slicedSubGroups[0].data[0].period;
          const lastDate = slicedSubGroups[0].data[slicedSubGroups[0].data.length - 1].period;

          if (periodConfig.unit === "주별") {
            const toWeekLabel = (dateStr: string) => {
              const d = new Date(dateStr);
              return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${Math.ceil(d.getDate() / 7)}주`;
            };
            return (
              <span className="rounded-full bg-[var(--background)] px-2.5 py-1 text-xs text-[var(--muted)]">
                {toWeekLabel(firstDate)} ~ {toWeekLabel(lastDate)} · 주별
              </span>
            );
          }

          return (
            <span className="rounded-full bg-[var(--background)] px-2.5 py-1 text-xs text-[var(--muted)]">
              {firstDate} ~ {lastDate} · {periodConfig.unit}
            </span>
          );
        })()}
      </div>

      <div className="rounded-xl border border-gray-200 bg-white p-4">
        <SubGroupLineChart subGroups={slicedSubGroups} />
      </div>

      <div className="space-y-2 rounded-xl border border-gray-200 bg-white px-5 py-4">
        <div className="mb-2 flex items-center justify-between gap-3">
          <h4 className="text-xs font-semibold text-[var(--muted)]">서브그룹별 트렌드</h4>
          <span className="text-[10px] text-[var(--muted)]">검색량 숫자 = 핵심 키워드 전체의 주제 검색량</span>
        </div>
        {slicedSubGroups.map((sg, idx) => {
          const vol = volumeMap.get(sg.name);
          const barWidth = `${Math.max((sg.currentAvg / maxAvg) * 100, 2)}%`;
          const barColor = SUB_GROUP_COLORS[idx % SUB_GROUP_COLORS.length];
          const normalized = calcNormalizedChangeRate(sg.changeRate, activeSummary?.weightedAvg);

          return (
            <div key={sg.name} className="flex items-center gap-3">
              <span className="w-24 shrink-0 truncate text-xs text-[var(--muted)]" title={sg.name}>
                {sg.name}
              </span>
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--border)]">
                <div className="h-2 rounded-full transition-all" style={{ width: barWidth, backgroundColor: barColor }} />
              </div>
              <span className="w-16 shrink-0 text-right text-xs text-[var(--muted)] tabular-nums">
                {vol != null ? vol.toLocaleString("ko-KR") : sg.currentAvg.toFixed(1)}
              </span>
              <span
                className={`w-14 shrink-0 text-right text-xs tabular-nums ${
                  sg.changeRate > 0 ? "text-green-600" : sg.changeRate < 0 ? "text-red-600" : "text-gray-400"
                }`}
              >
                {sg.changeRate > 0 ? "+" : ""}{sg.changeRate.toFixed(1)}%
              </span>
              <span
                className={`w-16 shrink-0 text-right text-xs tabular-nums ${
                  normalized.trend === "rising" ? "text-blue-600" : normalized.trend === "falling" ? "text-orange-500" : "text-gray-400"
                }`}
                title="플랫폼 대비 정규화 변화율"
              >
                {normalized.pct > 0 ? "+" : ""}{normalized.pct.toFixed(1)}%
              </span>
              <TrendIcon trend={normalized.trend} />
            </div>
          );
        })}
      </div>

      <div className="flex gap-2">
        <AdminActionButton
          tone="primary"
          onClick={() => router.push("/admin/content/strategy")}
          className="min-h-8 px-3 py-1 text-xs"
        >
          콘텐츠 전략
        </AdminActionButton>
        {isBlogCategorySlug(slug) && (
          <AdminActionButton
            tone="dark"
            onClick={() => router.push(`/admin/content/posts/new?category=${slug}`)}
            className="min-h-8 px-3 py-1 text-xs"
          >
            포스트 작성
          </AdminActionButton>
        )}
      </div>
    </div>
  );
}

export function CategoryDetail({
  cat,
  filter,
  volumeMap,
  shortTermDetail,
  longTermDetail,
  loading,
  shortTermSummary,
  longTermSummary,
  changeRate,
  platformAvg,
}: {
  cat: CategoryKeywords;
  filter: string;
  volumeMap: Map<string, number>;
  shortTermDetail: CategoryTrendData[] | undefined;
  longTermDetail: CategoryTrendData[] | undefined;
  loading: boolean;
  shortTermSummary: TrendSummaryResult;
  longTermSummary: TrendSummaryResult;
  changeRate?: number;
  platformAvg?: number;
}) {
  const [showTrend, setShowTrend] = useState(false);
  const totalKw = cat.subGroups.reduce((s, g) => s + g.keywords.length, 0);
  const contentCategories = [...new Set(cat.subGroups.map((group) => getBlogCategoryForKeywordTopic(cat.slug, group.name)))];
  const isAnalysisOnly = contentCategories.length !== 1 || contentCategories[0] !== cat.slug;

  const filteredGroups = useMemo(() => {
    if (!filter.trim()) return cat.subGroups;
    const q = filter.trim().toLowerCase();
    return cat.subGroups.filter(
      (sg) =>
        sg.name.toLowerCase().includes(q)
        || sg.keywords.some((kw) => kw.toLowerCase().includes(q)),
    );
  }, [cat.subGroups, filter]);

  const normalized = changeRate != null && platformAvg != null
    ? calcNormalizedChangeRate(changeRate, platformAvg)
    : null;

  return (
    <section className="space-y-4">
      <div className="flex items-center gap-3">
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <h3 className="text-base font-bold">
              {getKeywordCategoryLabel(cat.slug)}
              <span className="ml-2 text-sm font-normal text-gray-400">{cat.slug}</span>
            </h3>
            {changeRate != null && (
              <div className="flex items-center gap-1.5">
                <span
                  className={`rounded-full px-2.5 py-0.5 text-sm font-semibold tabular-nums ${
                    changeRate > 0 ? "bg-green-100 text-green-700" : changeRate < 0 ? "bg-red-100 text-red-700" : "bg-gray-100 text-gray-500"
                  }`}
                >
                  {changeRate > 0 ? "+" : ""}{changeRate.toFixed(1)}%
                </span>
                {normalized && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium tabular-nums ${
                      normalized.trend === "rising"
                        ? "bg-blue-50 text-blue-600"
                        : normalized.trend === "falling"
                          ? "bg-orange-50 text-orange-500"
                          : "bg-gray-50 text-gray-400"
                    }`}
                    title="전체 대비 정규화 변화율"
                  >
                    {normalized.pct > 0 ? "+" : ""}{normalized.pct.toFixed(1)}%
                  </span>
                )}
              </div>
            )}
          </div>
          <p className="text-xs text-gray-500">
            {cat.subGroups.length}개 서브그룹 · {totalKw}개 키워드
            {isAnalysisOnly ? ` · 공개 콘텐츠는 ${contentCategories.map(getKeywordCategoryLabel).join("·")}에 발행` : ""}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowTrend(!showTrend)}
          className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
            showTrend
              ? "bg-primary text-white"
              : "border border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
          }`}
        >
          <BarChart3 size={14} />
          트렌드
        </button>
      </div>

      {showTrend ? (
        <TrendView
          slug={cat.slug}
          volumeMap={volumeMap}
          shortTermDetail={shortTermDetail}
          longTermDetail={longTermDetail}
          loading={loading}
          shortTermSummary={shortTermSummary}
          longTermSummary={longTermSummary}
        />
      ) : filteredGroups.length === 0 ? (
        <p className="py-6 text-center text-sm text-gray-400">
          &ldquo;{filter}&rdquo; 검색 결과가 없습니다.
        </p>
      ) : (
        <div className="space-y-3">
          {filteredGroups.map((sg) => (
            <SubGroupPanel key={sg.name} sg={sg} filter={filter} />
          ))}
        </div>
      )}
    </section>
  );
}

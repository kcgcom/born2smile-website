"use client";

import { ReportToolbar } from "./ReportToolbar";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { getSearchPageLabel } from "@/lib/search-page";
import type { AdminBlogPost } from "./blog/blog-helpers";
import { DataFreshness } from "./DataFreshness";
import { ListTree } from "lucide-react";
import { isBlogCategorySlug } from "@/lib/blog/category-slugs";
import { useAdminApi } from "./useAdminApi";
import { MetricCard } from "./MetricCard";
import { PeriodSelector } from "./PeriodSelector";
import { DataTable } from "./DataTable";
import { AdminErrorState } from "./AdminErrorState";
import { AdminLoadingSkeleton } from "./AdminLoadingSkeleton";
import { ApiSourceBadge } from "./insight/ApiSourceBadge";
import { AdminSurface } from "@/components/admin/AdminChrome";
import { AdminDisclosureSection } from "@/components/admin/AdminDisclosureSection";
import { BlogSearchConsoleSection } from "./search/BlogSearchConsoleSection";
import type { SearchConsoleData } from "./search/search-types";
import { formatCtr } from "./search/search-utils";
import { REPORT_PERIODS, useReportPeriod } from "./useReportPeriod";
import { useSearchTableSort } from "./search/search-hooks";
import { PageQueryDrilldown, QueryPageDrilldown } from "./search/search-components";
import { ClusteredKeywordTable } from "./search/ClusteredKeywordTable";

const SITEMAP_STATUS_COPY: Record<
  SearchConsoleData["sitemap"]["status"],
  { label: string; className: string }
> = {
  healthy: { label: "정상", className: "border-emerald-200 bg-emerald-50 text-emerald-700" },
  pending: { label: "처리 중", className: "border-blue-200 bg-blue-50 text-blue-700" },
  warning: { label: "경고", className: "border-amber-200 bg-amber-50 text-amber-800" },
  error: { label: "오류", className: "border-red-200 bg-red-50 text-red-700" },
  unavailable: { label: "조회 불가", className: "border-slate-200 bg-slate-50 text-slate-600" },
};

function formatSitemapDate(value: string | null): string {
  if (!value) return "기록 없음";

  return new Intl.DateTimeFormat("ko-KR", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Seoul",
  }).format(new Date(value));
}

// ---------------------------------------------------------------
// Main component
// ---------------------------------------------------------------

export function SearchTab() {
  const router = useRouter();
  const [period, setPeriod] = useReportPeriod();
  const [selectedQuery, setSelectedQuery] = useState<string | null>(null);
  const [selectedTopPage, setSelectedTopPage] = useState<string | null>(null);
  const [clustered, setClustered] = useState(true);

  const { data, loading, error, refetch, isValidating, updatedAt } = useAdminApi<SearchConsoleData>(
    `/api/admin/search-console?period=${period}&includeClusters=true`,
  );

  const { data: posts } = useAdminApi<AdminBlogPost[]>("/api/admin/blog-posts");
  const titleMap = new Map((posts ?? []).map(post => [post.slug, post.title]));

  const querySort = useSearchTableSort(data?.topQueries ?? []);
  const pageSort = useSearchTableSort(data?.topPages ?? []);

  const handlePeriodChange = (value: string) => {
    setPeriod(value);
    setSelectedQuery(null);
    setSelectedTopPage(null);
  };

  const handleEditBlog = (slug: string) => {
    router.push(`/admin/content/posts/${encodeURIComponent(slug)}`);
  };

  const handleCreateRelatedPost = (category?: string | null) => {
    if (category && isBlogCategorySlug(category)) {
      router.push(`/admin/content/posts/new?category=${encodeURIComponent(category)}`);
      return;
    }
    router.push("/admin/content/posts/new");
  };

  const selectedQueryPages = selectedQuery
    ? data?.queryTopPages[selectedQuery] ?? []
    : [];
  const selectedTopPageQueries = selectedTopPage
    ? data?.pageTopQueries[selectedTopPage] ?? []
    : [];
  const selectedTopPageMetrics = selectedTopPage
    ? data?.topPages.find((item) => item.page === selectedTopPage)
    : undefined;

  return (
    <div className="space-y-6">
      <h1 className="sr-only">검색 성과</h1>
      <ReportToolbar>
        <ApiSourceBadge sources={["searchConsole"]} />

        <div className="flex flex-wrap items-center gap-3">
          <PeriodSelector periods={REPORT_PERIODS} selected={period} onChange={handlePeriodChange} />
          {data?.siteUrl && (
            <details className="relative text-xs text-[var(--muted)]">
              <summary className="inline-flex min-h-11 cursor-pointer items-center rounded-full bg-[var(--background)] px-2.5 py-1 font-medium lg:min-h-9">
                데이터 정보
              </summary>
              <div className="mt-2 max-w-full rounded-2xl border border-[var(--border)] bg-white p-4 sm:absolute sm:right-0 sm:top-full sm:z-20 sm:w-80 sm:max-w-none sm:shadow-lg">
                <p className="break-all">속성: {data.siteUrl}</p>
                {data.configuredSiteUrl !== data.siteUrl && <p className="mt-1">설정 속성에서 자동 전환됨</p>}
              </div>
            </details>
          )}
        </div>

        <DataFreshness dataAsOf={data?.dataAsOf} period={data?.period} comparePeriod={data?.comparePeriod} metricHelp="CTR의 %p 차이가 아닙니다. 평균 순위는 숫자가 낮을수록 좋습니다." expectedDelayDays={3} updatedAt={updatedAt} isValidating={isValidating} onRefresh={refetch} />
      </ReportToolbar>

      {error && <AdminErrorState message={error} onRetry={refetch} />}
      {loading && <AdminLoadingSkeleton variant="metrics" />}

      {!loading && !error && data && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <MetricCard
              label="총 노출"
              value={data.summary.impressions.value.toLocaleString("ko-KR")}
              change={data.summary.impressions.change}
            />
            <MetricCard
              label="총 클릭"
              value={data.summary.clicks.value.toLocaleString("ko-KR")}
              change={data.summary.clicks.change}
            />
            <MetricCard
              label="평균 CTR"
              value={`${data.summary.ctr.value}%`}
              change={data.summary.ctr.change}
            />
            <MetricCard
              label="평균 순위"
              value={data.summary.position.value}
              change={data.summary.position.change}
              invertChange={true}
            />
          </div>

          <div className="flex flex-col gap-3 rounded-2xl border border-[var(--border)] bg-white px-4 py-3 shadow-sm lg:flex-row lg:items-center lg:justify-between">
            <div className="flex min-w-0 items-center gap-3">
              <ListTree className="h-4 w-4 shrink-0 text-[var(--color-primary)]" aria-hidden="true" />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-[var(--foreground)]">Sitemap</span>
                  <span className={`inline-flex rounded-md border px-2 py-0.5 text-xs font-semibold ${SITEMAP_STATUS_COPY[data.sitemap.status].className}`}>
                    {SITEMAP_STATUS_COPY[data.sitemap.status].label}
                  </span>
                </div>
                <p className="mt-0.5 break-keep text-xs text-[var(--muted)]">
                  <span className="whitespace-nowrap">
                    {data.sitemap.submittedUrlCount == null ? "URL 수 확인 불가" : `${data.sitemap.submittedUrlCount.toLocaleString("ko-KR")}개`}
                  </span>
                  {" · "}
                  <span className="whitespace-nowrap">마지막 다운로드 {formatSitemapDate(data.sitemap.lastDownloaded)}</span>
                  {" · "}
                  <span className="whitespace-nowrap">경고 {data.sitemap.warnings}</span>
                  {" · "}
                  <span className="whitespace-nowrap">오류 {data.sitemap.errors}</span>
                </p>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2 text-xs text-[var(--muted)] sm:gap-3">
              <Link
                href="/admin/system/sitemap"
                className="inline-flex min-h-11 items-center rounded-lg border border-slate-200 bg-slate-50 px-3 font-semibold text-[var(--color-primary)] underline-offset-2 hover:underline lg:min-h-8 lg:border-0 lg:bg-transparent lg:px-0"
              >
                사이트맵 점검
              </Link>
              <details className="relative">
                <summary className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white px-3 font-medium hover:text-[var(--foreground)] lg:inline lg:min-h-0 lg:min-w-0 lg:border-0 lg:bg-transparent lg:px-0">상세</summary>
                <div className="mt-2 space-y-1 rounded-xl border border-slate-200 bg-white p-3 text-slate-700 lg:absolute lg:right-0 lg:top-full lg:z-20 lg:w-96 lg:shadow-lg">
                  <p className="break-all">{data.sitemap.path}</p>
                  <p>마지막 제출 {formatSitemapDate(data.sitemap.lastSubmitted)}</p>
                  <p>상태 확인 {formatSitemapDate(data.sitemap.checkedAt)}</p>
                </div>
              </details>
            </div>
          </div>

          <AdminSurface tone="white" className="rounded-2xl p-5 sm:p-6">
            <h2 className="mb-4 text-lg font-bold text-[var(--foreground)]">사이트 검색 성과</h2>

            <div className="space-y-5">
              <AdminDisclosureSection
                title="일반 페이지별 검색 성과"
                countLabel={`${data.topPages.length}개`}
              >
                <DataTable mobileCards
                  columns={[
                    {
                      key: "page",
                      label: "페이지",
                      align: "left",
                      render: (row) => {
                        const page = String((row as { page: string }).page);
                        const isSelected = selectedTopPage === page;
                        return (
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedTopPage((current) =>
                                current === page ? null : page,
                              )
                            }
                            className={`block max-w-[220px] text-left focus-visible:outline-2 focus-visible:outline-blue-700 sm:max-w-xs ${
                              isSelected
                                ? "font-medium text-[var(--color-primary)]"
                                : "text-[var(--foreground)] hover:text-[var(--color-primary)]"
                            }`}
                            title={page}
                          >
                            {getSearchPageLabel(page)}
                            <span className="mt-1 block break-all text-xs font-normal text-slate-600">{page}</span>
                          </button>
                        );
                      },
                    },
                    { key: "impressions", label: "노출", align: "right", sortable: true },
                    { key: "clicks", label: "클릭", align: "right", sortable: true },
                    {
                      key: "ctr",
                      label: "CTR (%)",
                      align: "right",
                      sortable: true,
                      render: (row) => formatCtr((row as SearchConsoleData["topPages"][number]).ctr),
                    },
                    { key: "position", label: "순위", align: "right", sortable: true },
                  ]}
                  rows={pageSort.sortedRows as unknown as Record<string, unknown>[]}
                  keyField="page"
                  emptyMessage="페이지 데이터가 없습니다"
                  sortKey={pageSort.sortKey}
                  sortDirection={pageSort.sortDirection}
                  onSort={pageSort.handleSort}
                />
                {selectedTopPage && (
                  <PageQueryDrilldown
                    page={selectedTopPage}
                    queries={selectedTopPageQueries}
                    onClose={() => setSelectedTopPage(null)}
                    metrics={selectedTopPageMetrics}
                  />
                )}
              </AdminDisclosureSection>

              <AdminDisclosureSection
                title="상위 검색 키워드"
                countLabel={`${data.topQueries.length}개`}
                headerRight={
                  <button
                    type="button"
                    onClick={() => setClustered((v) => !v)}
                    aria-pressed={clustered}
                    className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
                      clustered
                        ? "bg-blue-100 text-blue-700"
                        : "bg-[var(--background)] text-[var(--muted)] hover:bg-[var(--border)]"
                    }`}
                  >
                    {clustered ? "✓ 유사 키워드 묶기" : "유사 키워드 묶기"}
                  </button>
                }
              >
                {clustered ? (
                  <ClusteredKeywordTable
                    queries={data.topQueries}
                    semanticClusters={data.semanticClusters}
                    onSelectQuery={(q) =>
                      setSelectedQuery((current) => (current === q ? null : q))
                    }
                    selectedQuery={selectedQuery}
                  />
                ) : (
                  <DataTable mobileCards
                    columns={[
                      {
                        key: "query",
                        label: "키워드",
                        align: "left",
                        render: (row) => {
                          const query = String((row as { query: string }).query);
                          const isSelected = selectedQuery === query;
                          return (
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedQuery((current) =>
                                  current === query ? null : query,
                                )
                              }
                              className={`block max-w-[220px] truncate text-left sm:max-w-xs ${
                                isSelected
                                  ? "font-medium text-[var(--color-primary)]"
                                  : "text-[var(--foreground)] hover:text-[var(--color-primary)]"
                              }`}
                              title={query}
                            >
                              {query}
                            </button>
                          );
                        },
                      },
                      { key: "impressions", label: "노출", align: "right", sortable: true },
                      { key: "clicks", label: "클릭", align: "right", sortable: true },
                      {
                        key: "ctr",
                        label: "CTR (%)",
                        align: "right",
                        sortable: true,
                        render: (row) => formatCtr((row as SearchConsoleData["topQueries"][number]).ctr),
                      },
                      { key: "position", label: "순위", align: "right", sortable: true },
                    ]}
                    rows={querySort.sortedRows as unknown as Record<string, unknown>[]}
                    keyField="query"
                    emptyMessage="검색 키워드 데이터가 없습니다"
                    sortKey={querySort.sortKey}
                    sortDirection={querySort.sortDirection}
                    onSort={querySort.handleSort}
                    scrollClassName="max-h-[36rem] overflow-y-auto"
                    stickyHeader={true}
                  />
                )}
                {selectedQuery && (
                  <QueryPageDrilldown
                    query={selectedQuery}
                    pages={selectedQueryPages}
                    onClose={() => setSelectedQuery(null)}
                    onEditBlog={handleEditBlog}
                    onCreatePost={handleCreateRelatedPost}
                  />
                )}
              </AdminDisclosureSection>
            </div>
          </AdminSurface>

          <BlogSearchConsoleSection
            data={data}
            titleMap={titleMap}
            onEditBlog={handleEditBlog}
            onCreatePost={handleCreateRelatedPost}
          />
        </>
      )}
    </div>
  );
}

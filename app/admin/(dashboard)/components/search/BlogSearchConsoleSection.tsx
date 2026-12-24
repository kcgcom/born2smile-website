"use client";

import { useMemo, useState } from "react";
import { AdminDisclosureSection } from "@/components/admin/AdminDisclosureSection";
import { AdminSurface } from "@/components/admin/AdminChrome";
import { DataTable } from "../DataTable";
import { MetricCard } from "../MetricCard";
import type { SearchConsoleData } from "./search-types";
import { formatCtr, getEditableBlogSlug } from "./search-utils";
import { useSearchTableSort } from "./search-hooks";
import { PageQueryDrilldown, QueryPageDrilldown } from "./search-components";
import { ClusteredKeywordTable } from "./ClusteredKeywordTable";

type BlogQueryRow = {
  query: string;
  page: string;
  impressions: number;
  clicks: number;
  ctr: number;
  position: number;
};

type BlogSearchConsoleSectionProps = {
  data: SearchConsoleData;
  titleMap: Map<string, string>;
  onEditBlog: (slug: string) => void;
  onCreatePost: (category?: string | null) => void;
};

function getBlogPageLabel(page: string) {
  const slug = getEditableBlogSlug(page);
  return slug ?? page;
}

export function BlogSearchConsoleSection({
  data,
  titleMap,
  onEditBlog,
  onCreatePost,
}: BlogSearchConsoleSectionProps) {
  const [selectedPage, setSelectedPage] = useState<string | null>(null);
  const [selectedQuery, setSelectedQuery] = useState<string | null>(null);
  const [clustered, setClustered] = useState(true);

  const pageSort = useSearchTableSort(data.blogPages);
  const queryRows = useMemo<BlogQueryRow[]>(() => {
    return Object.entries(data.blogQueryTopPages).map(([query, pages]) => {
      const topPage = pages[0];
      const metrics = data.blogQueryMetrics[query];
      return {
        query,
        page: topPage?.page ?? "",
        impressions: metrics?.impressions ?? 0,
        clicks: metrics?.clicks ?? 0,
        ctr: metrics?.ctr ?? 0,
        position: metrics?.position ?? 0,
      };
    });
  }, [data.blogQueryMetrics, data.blogQueryTopPages]);
  const querySort = useSearchTableSort(queryRows);

  const selectedPageQueries = selectedPage ? data.pageTopQueries[selectedPage] ?? [] : [];
  const selectedPageMetrics = selectedPage
    ? data.blogPages.find((item) => item.page === selectedPage)
    : undefined;
  const selectedQueryPages = selectedQuery ? data.blogQueryTopPages[selectedQuery] ?? [] : [];

  return (
    <section>
      <AdminSurface tone="white" className="rounded-2xl p-5 sm:p-6">
        <div className="mb-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <h2 className="text-lg font-bold text-[var(--foreground)]">블로그 검색 성과</h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:min-w-[440px]">
            <MetricCard variant="compact" label="블로그 총 노출" value={data.blogSummary.impressions.toLocaleString("ko-KR")} />
            <MetricCard variant="compact" label="블로그 총 클릭" value={data.blogSummary.clicks.toLocaleString("ko-KR")} />
            <MetricCard variant="compact" label="블로그 CTR" value={`${data.blogSummary.ctr}%`} />
            <MetricCard variant="compact" label="블로그 평균 순위" value={data.blogSummary.position} />
          </div>
        </div>

        <div className="space-y-5">
      <AdminDisclosureSection
        title="블로그 페이지별 검색 성과"
        countLabel={`${data.blogPages.length}개`}
        defaultOpen={true}
      >
        <DataTable mobileCards
          columns={[
            {
              key: "page",
              label: "블로그 글",
              align: "left",
              render: (row) => {
                const page = String((row as { page: string }).page);
                const isSelected = selectedPage === page;
                const slug = getEditableBlogSlug(page);
                return (
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => setSelectedPage((current) => (current === page ? null : page))}
                      className={`block max-w-[220px] truncate text-left focus-visible:outline-2 focus-visible:outline-blue-700 sm:max-w-xs ${
                        isSelected
                          ? "font-medium text-[var(--color-primary)]"
                          : "text-[var(--foreground)] hover:text-[var(--color-primary)]"
                      }`}
                      title={page}
                    >
                      {titleMap.get(slug ?? "") ?? slug ?? page}
                    </button>
                    <p className="mt-1 truncate text-xs text-[var(--muted)]">{page}</p>
                  </div>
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
              render: (row) => formatCtr((row as SearchConsoleData["blogPages"][number]).ctr),
            },
            { key: "position", label: "순위", align: "right", sortable: true },
          ]}
          rows={pageSort.sortedRows as unknown as Record<string, unknown>[]}
          keyField="page"
          emptyMessage="블로그 검색 성과 데이터가 없습니다"
          sortKey={pageSort.sortKey}
          sortDirection={pageSort.sortDirection}
          onSort={pageSort.handleSort}
        />
        {selectedPage && (
          <PageQueryDrilldown
            page={selectedPage}
            queries={selectedPageQueries}
            onClose={() => setSelectedPage(null)}
            metrics={selectedPageMetrics}
          />
        )}
      </AdminDisclosureSection>

      <AdminDisclosureSection
        title="블로그 유입 키워드"
        countLabel={`${queryRows.length}개`}
        headerRight={
          <button
            type="button"
            onClick={() => setClustered((v) => !v)}
            aria-pressed={clustered}
            className={`inline-flex min-h-11 items-center rounded-full px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 lg:min-h-9 ${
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
            queries={queryRows}
            semanticClusters={data.blogSemanticClusters}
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
                  const representativePage = String((row as { page: string }).page);
                  const isSelected = selectedQuery === query;

                  return (
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => setSelectedQuery((current) => (current === query ? null : query))}
                        className={`block max-w-[220px] truncate text-left sm:max-w-xs ${
                          isSelected
                            ? "font-medium text-[var(--color-primary)]"
                            : "text-[var(--foreground)] hover:text-[var(--color-primary)]"
                        }`}
                        title={query}
                      >
                        {query}
                      </button>
                      <p className="mt-1 truncate text-xs text-[var(--muted)]">
                        연결 글 {titleMap.get(getEditableBlogSlug(representativePage) ?? "") ?? getBlogPageLabel(representativePage)}
                      </p>
                    </div>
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
                render: (row) => formatCtr((row as BlogQueryRow).ctr),
              },
              { key: "position", label: "순위", align: "right", sortable: true },
            ]}
            rows={querySort.sortedRows as unknown as Record<string, unknown>[]}
            keyField="query"
            emptyMessage="블로그 유입 키워드 데이터가 없습니다"
            sortKey={querySort.sortKey}
            sortDirection={querySort.sortDirection}
            onSort={querySort.handleSort}
          />
        )}
        {selectedQuery && (
          <QueryPageDrilldown
            query={selectedQuery}
            pages={selectedQueryPages}
            onClose={() => setSelectedQuery(null)}
            onEditBlog={onEditBlog}
            onCreatePost={onCreatePost}
          />
        )}
      </AdminDisclosureSection>
        </div>
      </AdminSurface>
    </section>
  );
}

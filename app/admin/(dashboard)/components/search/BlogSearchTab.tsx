"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { ReportToolbar } from "../ReportToolbar";
import { DataFreshness } from "../DataFreshness";
import { PeriodSelector } from "../PeriodSelector";
import { AdminErrorState } from "../AdminErrorState";
import { AdminLoadingSkeleton } from "../AdminLoadingSkeleton";
import { ApiSourceBadge } from "../insight/ApiSourceBadge";
import { useAdminApi } from "../useAdminApi";
import type { AdminBlogPost } from "../blog/blog-helpers";
import { getAdminPreviewUrl, getBlogPostUrl, isBlogCategorySlug } from "@/lib/blog/category-slugs";
import { getTodayKST } from "@/lib/date";
import { REPORT_PERIODS, useReportPeriod } from "../useReportPeriod";
import { BlogSearchConsoleSection } from "./BlogSearchConsoleSection";
import type { SearchConsoleData } from "./search-types";

export function BlogSearchTab() {
  const router = useRouter();
  const [period, setPeriod] = useReportPeriod();

  const { data, loading, error, refetch, isValidating, updatedAt } = useAdminApi<SearchConsoleData>(
    `/api/admin/search-console?period=${period}&includeClusters=true`,
  );
  const { data: posts } = useAdminApi<AdminBlogPost[]>("/api/admin/blog-posts");
  const postBySlug = useMemo(
    () => new Map((posts ?? []).map((post) => [post.slug, post])),
    [posts],
  );
  const titleMap = useMemo(
    () => new Map((posts ?? []).map((post) => [post.slug, post.title])),
    [posts],
  );

  const handleEditBlog = (slug: string) => {
    const target = postBySlug.get(slug);
    if (target) {
      const isPublic = target.published && target.date <= getTodayKST();
      router.push(isPublic ? getBlogPostUrl(target.slug, target.category) : getAdminPreviewUrl(target.slug, target.category));
      return;
    }
    router.push(`/admin/content/posts?q=${encodeURIComponent(slug)}`);
  };

  const handleCreateRelatedPost = (category?: string | null) => {
    if (category && isBlogCategorySlug(category)) {
      router.push(`/admin/content/tasks?new=1&target=${encodeURIComponent(`/treatments/${category}`)}`);
      return;
    }
    router.push("/admin/content/tasks?new=1");
  };

  return (
    <div className="space-y-6">
      <h1 className="sr-only">블로그 검색</h1>
      <ReportToolbar>
        <ApiSourceBadge sources={["searchConsole"]} />

        <div className="flex flex-wrap items-center gap-3">
          <PeriodSelector periods={REPORT_PERIODS} selected={period} onChange={setPeriod} />
          {data?.siteUrl && (
            <details className="relative text-xs text-[var(--muted)]">
              <summary className="inline-flex min-h-11 cursor-pointer items-center rounded-full bg-[var(--background)] px-2.5 py-1 font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 lg:min-h-9">
                데이터 정보
              </summary>
              <div className="mt-2 max-w-full rounded-2xl border border-[var(--border)] bg-white p-4 sm:absolute sm:right-0 sm:top-full sm:z-20 sm:w-80 sm:max-w-none sm:shadow-lg">
                <p className="break-all">속성: {data.siteUrl}</p>
                {data.configuredSiteUrl !== data.siteUrl && <p className="mt-1">설정 속성에서 자동 전환됨</p>}
              </div>
            </details>
          )}
        </div>

        <DataFreshness
          dataAsOf={data?.dataAsOf}
          period={data?.period}
          comparePeriod={data?.comparePeriod}
          metricHelp="CTR의 %p 차이가 아닙니다. 평균 순위는 숫자가 낮을수록 좋습니다."
          expectedDelayDays={3}
          updatedAt={updatedAt}
          isValidating={isValidating}
          onRefresh={refetch}
        />
      </ReportToolbar>

      {error && <AdminErrorState message={error} onRetry={refetch} />}
      {loading && <AdminLoadingSkeleton variant="full" />}

      {!loading && !error && data && (
        <BlogSearchConsoleSection
          key={period}
          data={data}
          titleMap={titleMap}
          onEditBlog={handleEditBlog}
          onCreatePost={handleCreateRelatedPost}
        />
      )}
    </div>
  );
}

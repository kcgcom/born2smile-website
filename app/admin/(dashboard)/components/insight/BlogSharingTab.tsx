"use client";

import { ChevronDown, MousePointerClick, Route, ScrollText } from "lucide-react";
import { useMemo, useState } from "react";
import { ReportToolbar } from "../ReportToolbar";
import { formatShareYield, SHARE_YIELD_DESCRIPTION } from "../analytics-display";
import { DataTable } from "../DataTable";
import { MetricCard } from "../MetricCard";
import { PeriodSelector } from "../PeriodSelector";
import { REPORT_PERIODS, useReportPeriod } from "../useReportPeriod";
import { ApiSourceBadge } from "./ApiSourceBadge";
import { forceRefetchAdminApi, useAdminApi } from "../useAdminApi";
import type { AdminBlogPost } from "../blog/blog-helpers";
import type { ConversionData } from "@/lib/admin-posthog";
import {
  ConversionSectionTitle,
  PERIOD_LABELS,
  PostHogReportStates,
  PostHogToolbarStatus,
  SHARE_SOURCE_LABELS,
} from "./conversion-shared";

export function BlogSharingTab() {
  const [period, setPeriod] = useReportPeriod();
  const [retryingDetails, setRetryingDetails] = useState(false);
  const [retryError, setRetryError] = useState<string | null>(null);
  const endpoint = `/api/admin/posthog/conversion?period=${period}`;
  const { data: response, loading, isValidating, error, refetch } = useAdminApi<ConversionData>(
    endpoint,
  );
  const data = response?.period === period ? response : null;
  const { data: postsData } = useAdminApi<AdminBlogPost[]>("/api/admin/blog-posts");
  const slugToTitleMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const post of postsData ?? []) map.set(post.slug, post.title);
    return map;
  }, [postsData]);
  const slugToCategoryMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const post of postsData ?? []) map.set(post.slug, post.category);
    return map;
  }, [postsData]);

  const handleRetryDetails = async () => {
    setRetryingDetails(true);
    setRetryError(null);
    try {
      await forceRefetchAdminApi<ConversionData>(endpoint);
    } catch (retryFailure) {
      setRetryError(
        retryFailure instanceof Error
          ? retryFailure.message
          : "상세 데이터를 다시 불러오지 못했습니다.",
      );
    } finally {
      setRetryingDetails(false);
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="sr-only">공유·기여</h1>
      <ReportToolbar>
        <ApiSourceBadge sources={["posthog"]} />

        <PeriodSelector
          periods={REPORT_PERIODS}
          selected={period}
          disabled={isValidating || retryingDetails}
          onChange={(value) => {
            setRetryError(null);
            setPeriod(value);
          }}
        />

        <PostHogToolbarStatus
          data={data}
          period={period}
          fallbackLabel="PostHog 블로그 공유·기여 데이터"
          loading={loading}
          isValidating={isValidating}
          disabled={isValidating || retryingDetails}
          onRefresh={refetch}
        />
      </ReportToolbar>

      <PostHogReportStates
        data={data}
        loading={loading}
        error={error}
        retryError={retryError}
        retryingDetails={retryingDetails}
        onRefetch={refetch}
        onRetryDetails={() => { void handleRetryDetails(); }}
      />

      {!loading && !error && data?.configured && (
        <>
          <section aria-label="블로그 공유 요약">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <ConversionSectionTitle icon={Route} title="블로그 공유 성과" className="mb-0" />
              <details className="group relative text-xs text-[var(--muted)]">
                <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1 font-medium text-slate-600 transition-colors hover:bg-slate-50 lg:min-h-8 [&::-webkit-details-marker]:hidden">
                  공유 지표 정의
                  <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" aria-hidden="true" />
                </summary>
                <p className="mt-2 max-w-md rounded-xl border border-slate-200 bg-white p-3 leading-5 text-slate-700 shadow-xs lg:absolute lg:right-0 lg:top-full lg:z-20 lg:w-96 lg:max-w-[calc(100vw-3rem)] lg:shadow-lg">
                  {SHARE_YIELD_DESCRIPTION}
                </p>
              </details>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              <MetricCard
                label={`${PERIOD_LABELS[data.period]} 공유 시도`}
                value={data.summary.totalShareActions.toLocaleString("ko-KR")}
                color="text-sky-700"
              />
              <MetricCard
                label={`${PERIOD_LABELS[data.period]} 공유 유입`}
                value={data.summary.totalShareVisits.toLocaleString("ko-KR")}
                color="text-sky-700"
              />
              <MetricCard
                label="공유 1회당 유입"
                value={formatShareYield(data.summary.totalShareVisits, data.summary.totalShareActions)}
                color="text-[var(--color-primary)]"
              />
              <MetricCard
                label="네이티브 공유"
                value={data.summary.nativeShareActions.toLocaleString("ko-KR")}
                color="text-[var(--foreground)]"
              />
              <MetricCard
                label="링크 복사"
                value={data.summary.copyShareActions.toLocaleString("ko-KR")}
                color="text-[var(--foreground)]"
                className="col-span-2 sm:col-span-1"
              />
            </div>
          </section>

          <section>
            <ConversionSectionTitle icon={MousePointerClick} title="공유 버튼 위치별 성과" />
            <DataTable mobileCards
              columns={[
                {
                  key: "shareSource",
                  className: "md:w-1/2",
                  label: "공유 위치",
                  align: "left",
                  render: (row) => SHARE_SOURCE_LABELS[row.shareSource] ?? row.shareSource,
                },
                { key: "shareActions", label: "공유 시도", align: "right" },
                { key: "shareVisits", label: "공유 유입", align: "right" },
                {
                  key: "visitRate",
                  label: "공유 1회당 유입",
                  align: "right",
                  render: (row) => formatShareYield(row.shareVisits, row.shareActions),
                },
              ]}
              rows={data.shareSources}
              keyField="shareSource"
              emptyMessage="공유 위치 데이터가 없습니다"
            />
          </section>

          <section>
            <ConversionSectionTitle icon={ScrollText} title="공유된 블로그 TOP" />
            <DataTable mobileCards
              columns={[
                {
                  key: "slug",
                  className: "md:w-2/5",
                  label: "글 제목",
                  align: "left",
                  render: (row) => (
                    <div className="min-w-0">
                      <div className="truncate font-medium text-[var(--foreground)]">
                        {slugToTitleMap.get(row.slug) ?? row.slug}
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs md:mt-1 md:text-[11px]">
                        {slugToCategoryMap.get(row.slug) ? (
                          <a
                            href={`/blog/${slugToCategoryMap.get(row.slug)}/${row.slug}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-slate-200 bg-white px-3 font-medium text-[var(--color-primary)] hover:underline md:min-h-0 md:min-w-0 md:border-0 md:bg-transparent md:px-0 md:font-normal"
                          >
                            글 보기
                          </a>
                        ) : (
                          <span className="text-[var(--muted)]">글 경로 없음</span>
                        )}
                        <span aria-hidden="true" className="hidden text-[var(--border)] md:inline">·</span>
                        <a
                          href={`/admin/content/posts/${encodeURIComponent(row.slug)}`}
                          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-slate-200 bg-white px-3 font-medium text-[var(--color-gold-dark)] hover:underline md:min-h-0 md:min-w-0 md:border-0 md:bg-transparent md:px-0 md:font-normal"
                        >
                          수정
                        </a>
                      </div>
                    </div>
                  ),
                },
                { key: "shareActions", label: "공유 시도", align: "right" },
                { key: "shareVisits", label: "공유 유입", align: "right" },
                {
                  key: "visitRate",
                  label: "공유 1회당 유입",
                  align: "right",
                  render: (row) => formatShareYield(row.shareVisits, row.shareActions),
                },
                { key: "copiedShares", label: "복사", align: "right" },
                { key: "nativeShares", label: "공유", align: "right" },
              ]}
              rows={data.topSharedBlogPosts}
              keyField="slug"
              emptyMessage="블로그 공유 데이터가 없습니다"
            />
          </section>

          <section>
            <ConversionSectionTitle icon={ScrollText} title="문의로 이어진 블로그 TOP" />
            <DataTable mobileCards
              columns={[
                { key: "slug", label: "글 제목", align: "left", className: "md:w-1/2", render: row => slugToTitleMap.get(row.slug) ?? row.slug },
                { key: "totalClicks", label: "총 클릭", align: "right" },
                { key: "phoneClicks", label: "전화", align: "right" },
                { key: "contactClicks", label: "카카오", align: "right" },
              ]}
              rows={data.topBlogPosts}
              keyField="slug"
              emptyMessage="블로그 CTA 클릭 데이터가 없습니다"
            />
          </section>
        </>
      )}
    </div>
  );
}

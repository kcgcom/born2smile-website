"use client";

import { Activity, MousePointerClick, Route, ScrollText } from "lucide-react";
import { useMemo, useState } from "react";
import { ReportToolbar } from "../ReportToolbar";
import { DataTable } from "../DataTable";
import { MetricCard } from "../MetricCard";
import { PeriodSelector } from "../PeriodSelector";
import { REPORT_PERIODS, useReportPeriod } from "../useReportPeriod";
import { ApiSourceBadge } from "./ApiSourceBadge";
import { forceRefetchAdminApi, useAdminApi } from "../useAdminApi";
import type { AdminBlogPost } from "../blog/blog-helpers";
import { getSearchPageLabel } from "@/lib/search-page";
import type { ConversionData, PostHogHealthData } from "@/lib/admin-posthog";
import {
  CTA_LOCATION_LABELS,
  ConversionSectionTitle,
  MOBILE_LOCATIONS,
  PERIOD_LABELS,
  PostHogReportStates,
  PostHogToolbarStatus,
  formatCompactDate,
} from "./conversion-shared";

export function ConversionSubTab({ initialMobileLocations = false }: { initialMobileLocations?: boolean }) {
  const [period, setPeriod] = useReportPeriod();
  const [mobileLocations, setMobileLocations] = useState(initialMobileLocations);
  const [retryingDetails, setRetryingDetails] = useState(false);
  const [retryError, setRetryError] = useState<string | null>(null);
  const endpoint = `/api/admin/posthog/conversion?period=${period}`;
  const { data: response, loading, isValidating, error, refetch } = useAdminApi<ConversionData>(
    endpoint,
  );
  const data = response?.period === period ? response : null;
  const { data: healthData } = useAdminApi<PostHogHealthData>("/api/admin/posthog/health");
  const { data: postsData } = useAdminApi<AdminBlogPost[]>("/api/admin/blog-posts");
  const slugToTitleMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const post of postsData ?? []) map.set(post.slug, post.title);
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
          fallbackLabel="PostHog 전환 데이터"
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
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <MetricCard
              label={`${PERIOD_LABELS[data.period]} 네이버 예약 클릭`}
              value={(data.summary.totalBookingClicks ?? 0).toLocaleString("ko-KR")}
              color="text-[var(--color-primary)]"
            />
            <MetricCard
              label={`${PERIOD_LABELS[data.period]} 전화 클릭`}
              value={data.summary.totalPhoneClicks.toLocaleString("ko-KR")}
              color="text-emerald-700"
            />
            <MetricCard
              label={`${PERIOD_LABELS[data.period]} 상담 페이지뷰`}
              value={data.summary.contactPageViews.toLocaleString("ko-KR")}
              color="text-[var(--foreground)]"
            />
            <MetricCard
              label="문의 안내 이동"
              value={(data.summary.totalNavigationClicks ?? 0).toLocaleString("ko-KR")}
              color="text-[var(--foreground)]"
            />
          </div>

          {healthData && (
            <details open={!healthData.summary.healthy} className="rounded-2xl border border-[var(--border)] bg-[var(--background)] px-4">
              <summary className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl py-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700">
                <Activity className="h-4 w-4 text-[var(--color-primary)]" />
                <span className="text-sm font-semibold text-[var(--foreground)]">계측 상태 · 상세</span>
                <span className={`ml-auto rounded-full px-2 py-0.5 text-xs font-medium ${healthData.summary.healthy ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}>
                  {healthData.summary.healthy ? "정상" : "이벤트 없음"}
                </span>
              </summary>
              <div className="grid grid-cols-1 gap-3 pb-4 sm:grid-cols-3">
                <div className="rounded-xl bg-[var(--surface)] px-3 py-2">
                  <div className="text-xs text-[var(--muted)]">24시간 이벤트</div>
                  <div className="mt-0.5 text-base font-semibold tabular-nums text-[var(--foreground)]">{healthData.summary.events24h?.toLocaleString("ko-KR") ?? "—"}</div>
                </div>
                <div className="rounded-xl bg-[var(--surface)] px-3 py-2">
                  <div className="text-xs text-[var(--muted)]">24시간 CTA</div>
                  <div className="mt-0.5 text-base font-semibold tabular-nums text-[var(--foreground)]">{healthData.summary.ctaEvents24h?.toLocaleString("ko-KR") ?? "—"}</div>
                </div>
                <div className="rounded-xl bg-[var(--surface)] px-3 py-2">
                  <div className="text-xs text-[var(--muted)]">마지막 이벤트</div>
                  <div className="mt-0.5 text-base font-semibold tabular-nums text-[var(--foreground)]">{healthData.summary.lastEventAt ? formatCompactDate(healthData.summary.lastEventAt) : "—"}</div>
                </div>
              </div>
            </details>
          )}

          <div className="space-y-6" aria-label="문의·CTA 상세 성과">
            <section>
              <div className="mb-3 flex min-h-7 flex-wrap items-center justify-between gap-2">
                <ConversionSectionTitle icon={MousePointerClick} title="CTA 위치별 성과" className="mb-0" />
                <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-xs font-medium text-slate-600 lg:min-h-7">
                  <input type="checkbox" checked={mobileLocations} onChange={event => setMobileLocations(event.target.checked)} className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700" />
                  모바일 전용 버튼만 보기
                </label>
              </div>
              <DataTable mobileCards
                columns={[
                  { key: "ctaLocation", label: "위치", align: "left", className: "md:w-1/2", render: row => CTA_LOCATION_LABELS[row.ctaLocation] ?? "기타 위치" },
                  { key: "clicks", label: "클릭", align: "right" },
                  {
                    key: "percentage",
                    label: "비중",
                    align: "right",
                    render: (row) => `${row.percentage}%`,
                  },
                ]}
                rows={mobileLocations ? data.byLocation.filter(row => MOBILE_LOCATIONS.has(row.ctaLocation)) : data.byLocation}
                keyField="ctaLocation"
                emptyMessage="집계된 CTA 위치 데이터가 없습니다"
              />
              {mobileLocations && <p className="mt-2 text-xs text-slate-600">비중은 전체 버튼 클릭을 기준으로 계산합니다.</p>}
            </section>

            <section>
              <ConversionSectionTitle icon={Route} title="전환 페이지 TOP" />
              <DataTable mobileCards
                columns={[
                  { key: "pagePath", label: "페이지", align: "left", className: "md:w-1/2", render: row => {
                    const slug = row.pagePath.split("/").filter(Boolean).at(-1);
                    const label = slugToTitleMap.get(slug ?? "") ?? getSearchPageLabel(row.pagePath);
                    return <span title={row.pagePath}>{label}</span>;
                  } },
                  { key: "totalClicks", label: "총 클릭", align: "right" },
                  { key: "bookingClicks", label: "네이버 예약", align: "right", render: row => row.bookingClicks ?? 0 },
                  { key: "phoneClicks", label: "전화", align: "right" },
                ]}
                rows={data.topPages}
                keyField="pagePath"
                emptyMessage="집계된 페이지 데이터가 없습니다"
              />
            </section>

            <section>
              <ConversionSectionTitle icon={ScrollText} title="블로그 기여 TOP" />
              <DataTable mobileCards
                columns={[
                  { key: "slug", label: "글 제목", align: "left", className: "md:w-1/2", render: row => slugToTitleMap.get(row.slug) ?? row.slug },
                  { key: "totalClicks", label: "총 클릭", align: "right" },
                  { key: "bookingClicks", label: "네이버 예약", align: "right", render: row => row.bookingClicks ?? 0 },
                  { key: "phoneClicks", label: "전화", align: "right" },
                ]}
                rows={data.topBlogPosts}
                keyField="slug"
                emptyMessage="블로그 CTA 클릭 데이터가 없습니다"
              />
            </section>
          </div>
        </>
      )}
    </div>
  );
}

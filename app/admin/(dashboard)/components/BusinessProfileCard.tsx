"use client";

import { AdminActionLink, AdminSurface } from "@/components/admin/AdminChrome";
import type {
  BusinessProfilePerformance,
  BusinessProfilePeriod,
} from "@/lib/admin-business-profile";
import { AdminErrorState } from "./AdminErrorState";
import { AdminLoadingSkeleton } from "./AdminLoadingSkeleton";
import { DataFreshness } from "./DataFreshness";
import { PeriodSelector } from "./PeriodSelector";
import { ReportToolbar } from "./ReportToolbar";
import { ApiSourceBadge } from "./insight/ApiSourceBadge";
import { useAdminApi } from "./useAdminApi";
import { REPORT_PERIODS, useReportPeriod } from "./useReportPeriod";
import { BusinessProfileConsistencySection } from "./business-profile/BusinessProfileConsistencySection";
import { BusinessProfileKeywordsSection } from "./business-profile/BusinessProfileKeywordsSection";
import { BusinessProfileReviewsSection } from "./business-profile/BusinessProfileReviewsSection";
import { BusinessProfileTrendChart } from "./business-profile/BusinessProfileTrendChart";

const COUNT = new Intl.NumberFormat("ko-KR");
const CHANGE = new Intl.NumberFormat("ko-KR", { signDisplay: "exceptZero" });
const PERCENT = new Intl.NumberFormat("ko-KR", { signDisplay: "exceptZero", maximumFractionDigits: 1 });

function buildEndpoint(period: BusinessProfilePeriod) {
  return period === "30d"
    ? "/api/admin/business-profile"
    : `/api/admin/business-profile?period=${period}`;
}

export function BusinessProfileCard() {
  const [period, setPeriod] = useReportPeriod();
  const { data, loading, isValidating, error, updatedAt, refetch } =
    useAdminApi<BusinessProfilePerformance>(buildEndpoint(period));

  const ready = data?.configured ? data : null;
  const activePeriodLabel = REPORT_PERIODS.find((item) => item.value === period)?.label ?? "30일";
  const mapsManageUrl = ready?.profileCheck?.status === "ok"
    ? (ready.profileCheck.mapsUri ?? ready.profileCheck.newReviewUri)
    : null;

  return (
    <div className="space-y-6">
      <ReportToolbar>
        <ApiSourceBadge
          sources={["businessProfile"]}
          urlOverrides={mapsManageUrl ? { businessProfile: mapsManageUrl } : undefined}
        />
        <PeriodSelector
          periods={REPORT_PERIODS}
          selected={period}
          disabled={loading}
          onChange={setPeriod}
        />
        <DataFreshness
          dataAsOf={ready?.end}
          period={ready ? { start: ready.start, end: ready.end } : undefined}
          comparePeriod={ready ? { start: ready.previousStart, end: ready.previousEnd } : undefined}
          expectedDelayDays={4}
          updatedAt={updatedAt}
          isValidating={isValidating}
          onRefresh={refetch}
          metricHelp="Google Business Profile 집계 지연을 고려해 3일 전까지 집계합니다. 전화 버튼 클릭은 실제 통화·예약 완료와 다를 수 있습니다."
        />
      </ReportToolbar>

      <AdminSurface tone="white" className="rounded-2xl p-4 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h1 className="text-xl font-bold text-slate-900">구글 지도·병원 프로필</h1>
          {ready && (
            <p className="text-xs text-slate-600">
              최근 {activePeriodLabel} {ready.start} ~ {ready.end} · 직전 {activePeriodLabel} {ready.previousStart} ~ {ready.previousEnd}
            </p>
          )}
        </div>

        {error ? (
          <div className="mt-4"><AdminErrorState message={error} onRetry={refetch} /></div>
        ) : loading ? (
          <div className="mt-4">
            <p role="status" className="mb-3 text-sm text-slate-600">병원 프로필 성과 확인 중…</p>
            <AdminLoadingSkeleton variant="metrics" />
          </div>
        ) : ready ? (
          <>
            <ul className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
              {ready.metrics.map(({ label, current, previous, changePercent }) => (
                <li key={label} className="min-w-0 rounded-xl bg-slate-50 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-medium text-slate-900">{label}</p>
                    {changePercent != null && (
                      <span
                        className={`shrink-0 rounded-md px-1.5 py-0.5 text-xs font-semibold tabular-nums ${
                          changePercent > 0
                            ? "bg-emerald-50 text-emerald-700"
                            : changePercent < 0
                              ? "bg-rose-50 text-rose-700"
                              : "bg-slate-200/70 text-slate-600"
                        }`}
                      >
                        {PERCENT.format(changePercent)}%
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 text-xl font-semibold tabular-nums text-slate-900">
                    {current === null ? "데이터 없음" : COUNT.format(current)}
                  </p>
                  <p className="mt-1 text-xs tabular-nums text-slate-600">
                    직전 {previous === null ? "데이터 없음" : COUNT.format(previous)}
                    {current !== null && previous !== null && ` · 증감 ${CHANGE.format(current - previous)}`}
                  </p>
                </li>
              ))}
            </ul>

            {(ready.deviceBreakdown || ready.actionSummary) && (
              <div className="mt-4 grid gap-3 md:grid-cols-3">
                {ready.deviceBreakdown && (
                  <div className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-3">
                    <p className="text-xs font-medium text-slate-600">노출 기기 비중</p>
                    <p className="mt-1 text-sm font-semibold tabular-nums text-slate-900">
                      {ready.deviceBreakdown.mobileShare !== null
                        ? `모바일 ${ready.deviceBreakdown.mobileShare}% · 데스크톱 ${Math.round((100 - ready.deviceBreakdown.mobileShare) * 10) / 10}%`
                        : "데이터 없음"}
                    </p>
                    <p className="mt-0.5 text-xs tabular-nums text-slate-500">
                      모바일 {COUNT.format(ready.deviceBreakdown.mapsMobile + ready.deviceBreakdown.searchMobile)} · 데스크톱 {COUNT.format(ready.deviceBreakdown.mapsDesktop + ready.deviceBreakdown.searchDesktop)}
                    </p>
                  </div>
                )}
                {ready.deviceBreakdown && (
                  <div className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-3">
                    <p className="text-xs font-medium text-slate-600">노출 채널 비중</p>
                    <p className="mt-1 text-sm font-semibold tabular-nums text-slate-900">
                      {ready.deviceBreakdown.mapsShare !== null
                        ? `지도 ${ready.deviceBreakdown.mapsShare}% · 검색 ${Math.round((100 - ready.deviceBreakdown.mapsShare) * 10) / 10}%`
                        : "데이터 없음"}
                    </p>
                    <p className="mt-0.5 text-xs tabular-nums text-slate-500">
                      지도 {COUNT.format(ready.deviceBreakdown.mapsMobile + ready.deviceBreakdown.mapsDesktop)} · 검색 {COUNT.format(ready.deviceBreakdown.searchMobile + ready.deviceBreakdown.searchDesktop)}
                    </p>
                  </div>
                )}
                {ready.actionSummary && (
                  <div className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-3">
                    <p className="text-xs font-medium text-slate-600">고객 행동 합계 · 행동률</p>
                    <p className="mt-1 text-sm font-semibold tabular-nums text-slate-900">
                      {COUNT.format(ready.actionSummary.totalActions)}회
                      {ready.actionSummary.actionRate !== null && ` (${ready.actionSummary.actionRate}%)`}
                    </p>
                    <p className="mt-0.5 text-xs tabular-nums text-slate-500">
                      전체 노출 {COUNT.format(ready.actionSummary.totalImpressions)}회 대비 길찾기·전화·웹사이트
                    </p>
                  </div>
                )}
              </div>
            )}

            <p className="mt-3 text-xs text-slate-600">
              출처 Google Business Profile · 전화 버튼을 누른 횟수이며 실제 통화·예약 완료는 별도 집계가 필요합니다.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <AdminActionLink tone="dark" href="/admin/operations/traffic">홈페이지 방문 보기</AdminActionLink>
              <AdminActionLink tone="dark" href="/admin/operations/conversion">홈페이지 문의 시도 보기</AdminActionLink>
            </div>
          </>
        ) : (
          <div className="mt-3 space-y-3">
            <p className="text-sm text-slate-600">
              연결 필요 · Google Business Profile API 접근을 승인받고 병원 계정을 연결하면 성과를 볼 수 있습니다.
            </p>
            <div className="rounded-xl bg-slate-50 p-3.5 text-xs leading-5 text-slate-600">
              <p className="font-semibold text-slate-800">연결 시 표시되는 정보</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4">
                <li>30·90·180일 지도/검색 노출, 길찾기·전화·웹사이트 클릭과 일별 추이</li>
                <li>모바일/데스크톱 및 지도/검색 채널 비중과 월별 유입 검색어 TOP</li>
                <li>최근 구글 리뷰·미답변 리뷰 현황 및 사이트 진료시간·전화번호 일치 점검</li>
              </ul>
            </div>
            <AdminActionLink tone="dark" href="/admin/system/overview">시스템 상태에서 연결 설정 확인</AdminActionLink>
          </div>
        )}
      </AdminSurface>

      {ready?.dailyTrend && (
        <BusinessProfileTrendChart data={ready.dailyTrend} />
      )}

      {(ready?.keywords || ready?.reviews) && (
        <div className="grid items-start gap-6 xl:grid-cols-2">
          {ready.keywords && <BusinessProfileKeywordsSection section={ready.keywords} />}
          {ready.reviews && (
            <BusinessProfileReviewsSection
              section={ready.reviews}
              manageUrl={mapsManageUrl}
            />
          )}
        </div>
      )}

      {ready?.profileCheck && (
        <BusinessProfileConsistencySection section={ready.profileCheck} />
      )}
    </div>
  );
}

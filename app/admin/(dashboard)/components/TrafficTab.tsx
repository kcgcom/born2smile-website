"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ReportToolbar } from "./ReportToolbar";
import { DataFreshness } from "./DataFreshness";
import { MetricCard } from "./MetricCard";
import { PeriodSelector } from "./PeriodSelector";
import { AdminErrorState } from "./AdminErrorState";
import { AdminLoadingSkeleton } from "./AdminLoadingSkeleton";
import { ApiSourceBadge } from "./insight/ApiSourceBadge";
import { formatDuration } from "./insight/shared";
import {
  TopPagesChart,
  TrafficSourceChart,
  DeviceChart,
  DailyTrendChart,
  CityChart,
  NewVsReturningChart,
  HourlyPatternChart,
  DowPatternChart,
} from "./traffic/charts";
import { SectionCard } from "./traffic/SectionCard";
import { useTrafficData } from "./traffic/useTrafficData";
import { SourceDetailModal } from "./traffic/SourceDetailModal";
import { TopPageDetailModal } from "./traffic/TopPageDetailModal";
import { getTopPageDisplayTitle } from "./traffic/types";
import { REPORT_PERIODS, useReportPeriod } from "./useReportPeriod";

export function TrafficTabRoute() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const view = searchParams.get("view") ?? "";
  const section = searchParams.get("section") ?? "";

  useEffect(() => {
    if (view === "blog") {
      router.replace("/admin/operations/blog");
    }
  }, [router, view]);

  if (view === "blog") {
    return <AdminLoadingSkeleton variant="full" />;
  }

  return (
    <TrafficTab
      key={section || "overall"}
      initialTreatmentSection={section === "treatments"}
    />
  );
}

export function TrafficTab({ initialTreatmentSection = false }: {
  initialTreatmentSection?: boolean;
}) {
  const [period, setPeriod] = useReportPeriod();
  const [selectedSource, setSelectedSource] = useState<string | null>(null);
  const [selectedTopPage, setSelectedTopPage] = useState<string | null>(
    initialTreatmentSection ? "/treatments (전체)" : null,
  );

  const td = useTrafficData(period, false, selectedTopPage?.startsWith("/blog/") ?? false);

  const activeSource = selectedSource && td.sourceDetails[selectedSource]
    ? selectedSource
    : null;
  const activeSourceDetail = activeSource ? td.sourceDetails[activeSource] : null;
  const activeTopPage = selectedTopPage && td.topPageDetails[selectedTopPage]
    ? selectedTopPage
    : null;
  const activeTopPageDetail = activeTopPage ? td.topPageDetails[activeTopPage] : null;
  const activeTopPageDuration = activeTopPage ? td.blogGa4Map.get(activeTopPage)?.avgDuration ?? 0 : 0;
  const activeTopPageTitle = activeTopPage
    ? getTopPageDisplayTitle(activeTopPage, td.blogTitleMap)
    : "";

  return (
    <div className="space-y-6">
      <h1 className="sr-only">사이트 방문</h1>
      <ReportToolbar>
        <ApiSourceBadge
          sources={["ga4"]}
          urlOverrides={td.data?.analyticsUrl ? { ga4: td.data.analyticsUrl } : undefined}
        />

        <PeriodSelector
          periods={REPORT_PERIODS}
          selected={period}
          onChange={(v) => {
            setPeriod(v);
            setSelectedSource(null);
            setSelectedTopPage(null);
          }}
        />

        <DataFreshness
          metricHelp="이탈률 증감은 직전 기간 대비 차이(%p)이며 낮을수록 좋습니다. 검색 성과와 방문 통계는 반영 지연 기준이 달라 집계 기간이 다를 수 있습니다."
          dataAsOf={td.data?.dataAsOf}
          period={td.data?.period}
          comparePeriod={td.data?.comparePeriod}
          updatedAt={td.updatedAt}
          isValidating={td.isValidating}
          onRefresh={td.refetch}
        />
      </ReportToolbar>

      {selectedTopPage === "/treatments (전체)" && !activeTopPage && td.data && !td.isValidating && !td.error && (
        <p role="status" className="text-sm text-slate-600">선택 기간에 표시할 진료 페이지 상세 데이터가 없습니다.</p>
      )}

      {td.loading && <AdminLoadingSkeleton variant="full" />}

      {!td.loading && td.error && (
        <AdminErrorState message={td.error} onRetry={td.refetch} />
      )}

      {!td.loading && !td.error && td.data && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <MetricCard
              label="세션"
              value={td.data.summary.sessions.value.toLocaleString("ko-KR")}
              change={td.data.summary.sessions.change}
            />
            <MetricCard
              label="사용자"
              value={td.data.summary.users.value.toLocaleString("ko-KR")}
              change={td.data.summary.users.change}
            />
            <MetricCard
              label="페이지뷰"
              value={td.data.summary.pageviews.value.toLocaleString("ko-KR")}
              change={td.data.summary.pageviews.change}
            />
            <MetricCard
              label="평균 세션 시간"
              value={formatDuration(td.data.summary.avgDuration.value)}
              change={td.data.summary.avgDuration.change}
            />
            <MetricCard
              label="이탈률"
              value={`${td.data.summary.bounceRate.value.toFixed(1)}%`}
              change={td.data.summary.bounceRate.change}
              changeUnit="%p"
              invertChange={true}
              className="col-span-2 sm:col-span-1"
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <SectionCard title="주요 페이지·섹션" empty={td.data.topPages.length === 0}>
              <TopPagesChart
                titles={td.blogTitleMap}
                data={td.data.topPages}
                selectedPath={activeTopPage}
                onSelect={setSelectedTopPage}
              />
              <p className="mt-3 text-xs text-[var(--muted)]">
                막대를 누르면 상세가 열립니다.
              </p>
            </SectionCard>

            <SectionCard title="유입 경로" empty={td.data.trafficSources.length === 0}>
              <TrafficSourceChart
                data={td.data.trafficSources}
                selectedSource={activeSource}
                onSelect={setSelectedSource}
              />
              <p className="mt-3 text-xs text-[var(--muted)]">
                항목을 누르면 상세가 열립니다.
              </p>
            </SectionCard>

            <SectionCard title="기기별 접속" empty={td.data.devices.length === 0}>
              <DeviceChart data={td.data.devices} />
            </SectionCard>

            <SectionCard title="일별 방문자 추이" empty={td.data.dailyTrend.length === 0}>
              <DailyTrendChart data={td.data.dailyTrend} />
            </SectionCard>

            <SectionCard title="지역별 유입 TOP 10" empty={td.data.cities.length === 0}>
              <CityChart data={td.data.cities} />
            </SectionCard>

            <SectionCard title="신규 vs 재방문" empty={td.data.newVsReturning.length === 0}>
              <NewVsReturningChart data={td.data.newVsReturning} />
            </SectionCard>

            <SectionCard title="시간대별 방문 패턴" empty={td.data.hourlyPattern.length === 0}>
              <HourlyPatternChart data={td.data.hourlyPattern} />
            </SectionCard>

            <SectionCard title="요일별 방문 패턴" empty={td.data.dowPattern.length === 0}>
              <DowPatternChart data={td.data.dowPattern} />
            </SectionCard>
          </div>
        </>
      )}

      {activeSource && activeSourceDetail && (
        <SourceDetailModal
          titles={td.blogTitleMap}
          source={activeSource}
          detail={activeSourceDetail}
          period={td.data?.period}
          onClose={() => setSelectedSource(null)}
        />
      )}

      {activeTopPage && activeTopPageDetail && (
        <TopPageDetailModal
          titles={td.blogTitleMap}
          path={activeTopPage}
          title={activeTopPageTitle}
          detail={activeTopPageDetail}
          duration={activeTopPageDuration}
          avgDurationBaseline={td.blogSummary.avgDuration}
          onClose={() => setSelectedTopPage(null)}
          onSelectTopPage={setSelectedTopPage}
        />
      )}
    </div>
  );
}

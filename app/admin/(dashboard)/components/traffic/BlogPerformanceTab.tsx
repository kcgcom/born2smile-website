"use client";

import { useState } from "react";
import { ReportToolbar } from "../ReportToolbar";
import { DataFreshness } from "../DataFreshness";
import { PeriodSelector } from "../PeriodSelector";
import { AdminErrorState } from "../AdminErrorState";
import { AdminLoadingSkeleton } from "../AdminLoadingSkeleton";
import { ApiSourceBadge } from "../insight/ApiSourceBadge";
import { useTrafficData } from "./useTrafficData";
import { TrafficBlogView } from "./TrafficBlogView";
import { BlogReadingPanel } from "./BlogReadingPanel";
import { BlogCardReportPanel } from "./BlogCardReportPanel";
import { TopPageDetailModal } from "./TopPageDetailModal";
import { getTopPageDisplayTitle } from "./types";
import { REPORT_PERIODS, useReportPeriod } from "../useReportPeriod";

export function BlogPerformanceTab() {
  const [period, setPeriod] = useReportPeriod();
  const [selectedTopPage, setSelectedTopPage] = useState<string | null>(null);

  const td = useTrafficData(period, true, selectedTopPage?.startsWith("/blog/") ?? false);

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
      <h1 className="sr-only">읽기·방문</h1>
      <ReportToolbar>
        <ApiSourceBadge
          sources={["posthog", "ga4"]}
          urlOverrides={td.data?.analyticsUrl ? { ga4: td.data.analyticsUrl } : undefined}
        />

        <PeriodSelector
          periods={REPORT_PERIODS}
          selected={period}
          onChange={(value) => {
            setPeriod(value);
            setSelectedTopPage(null);
          }}
        />

        <DataFreshness
          metricHelp="본문 읽기·카드는 PostHog, 글별 방문·유입 구조는 GA4 기준이며 반영 지연이 다를 수 있습니다."
          dataAsOf={td.data?.dataAsOf}
          period={td.data?.period}
          comparePeriod={td.data?.comparePeriod}
          updatedAt={td.updatedAt}
          isValidating={td.isValidating}
          onRefresh={td.refetch}
        />
      </ReportToolbar>

      <BlogReadingPanel key={period} period={period} titles={td.blogTitleMap} />
      <BlogCardReportPanel period={period} {...td.blogCardReport} />

      {td.loading && <AdminLoadingSkeleton variant="metrics" />}

      {!td.loading && td.error && (
        <AdminErrorState message={td.error} onRetry={td.refetch} />
      )}

      {!td.loading && !td.error && td.data && (
        <TrafficBlogView
          blogGa4Data={td.blogGa4Data}
          blogGa4Loading={td.blogGa4Loading}
          blogGa4Error={td.blogGa4Error}
          blogAggregateDetail={td.blogAggregateDetail}
          blogTitleMap={td.blogTitleMap}
          blogSummary={td.blogSummary}
          activeBlogPosts={td.activeBlogPosts}
          blogSourceShare={td.blogSourceShare}
          topPageDetails={td.topPageDetails}
          onSelectTopPage={setSelectedTopPage}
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

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { BarChart3, ChevronDown, RefreshCw } from "lucide-react";
import { AdminActionButton, AdminActionLink, AdminSurface } from "@/components/admin/AdminChrome";
import { AdminNotice } from "@/components/admin/AdminNotice";
import { ReportToolbar } from "../ReportToolbar";
import { forceRefetchAdminApi, useAdminApi, useAdminMutation } from "../useAdminApi";
import { AdminLoadingSkeleton } from "../AdminLoadingSkeleton";
import { AdminErrorState } from "../AdminErrorState";
import { ApiSourceBadge } from "./ApiSourceBadge";
import type { StrategyOverviewData } from "./shared";
import { EvidenceDataSection } from "./strategy-evidence";
import { OpportunityScatter, type ScatterPoint } from "./strategy-shared";
import type { SearchAdSyncState } from "@/lib/admin-searchad-snapshots";
import { CONTENT_GAP_LARGE_THRESHOLD, isContentGapApplicable } from "@/lib/trend-analysis";

export function StrategySubTab() {
  const endpoint = "/api/admin/naver-datalab/trend-summary?mode=strategy&detail=short";
  const syncEndpoint = "/api/admin/naver-searchad/sync";
  const strategy = useAdminApi<StrategyOverviewData>(endpoint);
  const sync = useAdminApi<SearchAdSyncState>(syncEndpoint);
  const { mutate: startSync, loading: startingSync, error: syncMutationError } = useAdminMutation<SearchAdSyncState>();
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const observedActiveJob = useRef<string | null>(null);

  const syncIsActive = sync.data?.status === "queued" || sync.data?.status === "running";
  const syncJobId = sync.data?.jobId ?? null;
  const refetchSync = sync.refetch;

  useEffect(() => {
    if (!syncIsActive) return;
    observedActiveJob.current = syncJobId;
    const timer = window.setInterval(() => refetchSync(), 3_000);
    return () => window.clearInterval(timer);
  }, [refetchSync, syncIsActive, syncJobId]);

  useEffect(() => {
    if (sync.data?.status !== "completed" || !sync.data.jobId) return;
    if (observedActiveJob.current !== sync.data.jobId) return;
    observedActiveJob.current = null;
    void forceRefetchAdminApi<StrategyOverviewData>(endpoint).catch((error) => {
      setRefreshError(error instanceof Error ? error.message : "새 스냅샷을 반영하지 못했습니다.");
    });
  }, [endpoint, sync.data?.jobId, sync.data?.status]);

  const contentGap = useMemo(() => strategy.data?.contentGap ?? [], [strategy.data?.contentGap]);
  const evaluatedContentGap = useMemo(
    () => contentGap.filter((gap) => isContentGapApplicable(gap.category, gap.subGroup)),
    [contentGap],
  );
  const opportunityEvaluations = useMemo(() => strategy.data?.opportunityEvaluations ?? [], [strategy.data?.opportunityEvaluations]);
  const scatterData = useMemo<ScatterPoint[]>(() => evaluatedContentGap
    .filter((gap) => gap.monthlyVolume != null && gap.monthlyVolume > 0)
    .map((gap) => ({
      subGroup: gap.subGroup,
      category: gap.category,
      slug: gap.slug,
      x: gap.monthlyVolume ?? 0,
      y: gap.contentGapScore,
      searchIntent: gap.searchIntent,
    })), [evaluatedContentGap]);

  if (strategy.loading) return <AdminLoadingSkeleton variant="full" />;
  if (strategy.error) return <AdminErrorState message={strategy.error} />;
  if (!strategy.data) {
    return <AdminErrorState message="네이버 DataLab API 설정이 없어 기회 분석 데이터를 만들 수 없습니다." />;
  }

  const urgentCount = opportunityEvaluations.filter((item) => item.actions.some((action) => action.eligibility === "eligible" && (action.valueScore ?? 0) >= 70)).length;
  const measuredDemand = contentGap.reduce((sum, item) => sum + (item.monthlyVolume ?? 0), 0);
  const actionableBlogKeys = new Set(opportunityEvaluations
    .filter((item) => item.actions.some((action) => action.actionType === "blog" && action.eligibility === "eligible"))
    .map((item) => item.key));
  const unmetDemand = evaluatedContentGap
    .filter((item) => item.contentGapScore >= CONTENT_GAP_LARGE_THRESHOLD && actionableBlogKeys.has(`${item.slug}:${item.subGroup}`))
    .reduce((sum, item) => sum + (item.monthlyVolume ?? 0), 0);
  const hasMeasuredDemand = contentGap.some((item) => item.monthlyVolume != null);

  return (
    <div className="space-y-6">
      <ReportToolbar>
        <ApiSourceBadge sources={["naverDatalab", "naverSearchAd"]} />

        <div className="flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 lg:w-auto lg:flex-1">
          <span className="tabular-nums">
            {strategy.data.period?.end ? `DataLab ${strategy.data.period.end} 기준` : "DataLab 기준일 확인 불가"}
            {strategy.data.volumeCoverage != null ? ` · 커버리지 ${Math.round(strategy.data.volumeCoverage * 100)}%` : ""}
          </span>
          <AdminActionButton
            tone="dark"
            disabled={startingSync || syncIsActive}
            className="min-h-11 w-full bg-white! px-3! py-1.5! text-xs! sm:w-auto lg:min-h-9"
            onClick={async () => {
              setRefreshError(null);
              const result = await startSync(syncEndpoint, "POST");
              if (result.data?.jobId) {
                observedActiveJob.current = result.data.jobId;
                sync.refetch();
              }
            }}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${startingSync || syncIsActive ? "animate-spin" : ""}`} aria-hidden="true" />
            {startingSync ? "갱신 시작 중…" : syncIsActive ? "통합 데이터 수집 중…" : "최신 데이터 확인"}
          </AdminActionButton>
        </div>
      </ReportToolbar>

      <AdminSurface tone="white" className="rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h1 className="text-xl font-bold text-[var(--foreground)]">
              기회 분석
            </h1>
            <p className="mt-1.5 max-w-2xl break-keep text-sm text-[var(--muted)]">
              검색 수요와 콘텐츠 보강 기회를 확인합니다.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <AdminActionLink tone="primary" href="/admin/content/tasks">
                콘텐츠 작업함 열기
              </AdminActionLink>
              <details className="group relative">
                <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 rounded-xl border border-slate-900/12 bg-slate-950/5 px-3.5 py-2 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-950/8 [&::-webkit-details-marker]:hidden">
                  근거 검토 도구
                  <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" aria-hidden="true" />
                </summary>
                <div className="mt-2 flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-2.5 shadow-sm lg:absolute lg:left-0 lg:top-full lg:z-20 lg:w-max lg:shadow-lg">
                  <AdminActionLink tone="dark" href="/admin/content/strategy/concept-review">
                    개념별 근거 검토
                  </AdminActionLink>
                  <AdminActionLink tone="dark" href="/admin/content/strategy/actions">
                    콘텐츠 행동추천
                  </AdminActionLink>
                </div>
              </details>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:min-w-[360px]">
            <Metric label="전체 검색 수요" value={formatMonthlyDemand(measuredDemand, hasMeasuredDemand)} />
            <Metric label="블로그 미충족 수요" value={formatMonthlyDemand(unmetDemand, hasMeasuredDemand)} />
            <Metric label="고우선 기회" value={`${urgentCount}개`} className="col-span-2 sm:col-span-1" />
          </div>
        </div>
      </AdminSurface>

      {(refreshError || syncMutationError || sync.data?.error) && (
        <AdminNotice tone="error">{refreshError ?? syncMutationError ?? sync.data?.error}</AdminNotice>
      )}

      {scatterData.length > 0 && (
        <AdminSurface tone="white" className="rounded-2xl p-5 sm:p-6">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-[var(--color-primary)]" aria-hidden="true" />
            <h2 className="text-lg font-bold text-[var(--foreground)]">기회 매트릭스</h2>
          </div>
          <div className="mt-4">
            <OpportunityScatter data={scatterData} />
          </div>
        </AdminSurface>
      )}

      <EvidenceDataSection contentGap={evaluatedContentGap} />
    </div>
  );
}

function Metric({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className={`rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-3 text-center ${className ?? ""}`}>
      <div className="break-keep text-xs text-[var(--muted)]">{label}</div>
      <div className="mt-1 text-lg font-bold tabular-nums text-[var(--foreground)] sm:text-xl">{value}</div>
    </div>
  );
}

function formatMonthlyDemand(value: number, available: boolean): string {
  return available ? `${value.toLocaleString("ko-KR")}/월` : "확인 불가";
}

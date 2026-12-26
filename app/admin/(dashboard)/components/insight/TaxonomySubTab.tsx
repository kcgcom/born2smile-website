"use client";

import { useState, useRef, useMemo, useEffect, useCallback } from "react";
import { Loader2, RefreshCw, Search } from "lucide-react";
import { CATEGORY_KEYWORDS } from "@/lib/admin-naver-datalab-keywords";
import type { KeywordCategorySlug } from "@/lib/keyword-taxonomy/types";
import { AdminNotice } from "@/components/admin/AdminNotice";
import { ReportToolbar } from "../ReportToolbar";
import { useAdminApi, forceRefetchAdminApi, useAdminMutation } from "../useAdminApi";
import { AdminErrorState } from "../AdminErrorState";
import { AdminRefreshButton } from "../shared";
import type { TrendOverviewCategory, TrendSummaryData } from "./shared";
import { ApiSourceBadge } from "./ApiSourceBadge";
import { KeywordCandidateReview } from "./KeywordCandidateReview";
import type { SearchAdSyncState } from "@/lib/admin-searchad-snapshots";
import { getTaxonomyRefreshPlan } from "@/lib/admin-taxonomy-refresh";
import { CategoryCard, CategoryDetail } from "./taxonomy/TaxonomyCategoryDetail";
import { TaxonomyRefreshModal } from "./taxonomy/TaxonomyRefreshModal";
import {
  calcCategoryChangeRates,
  calcWeightedTrendSummary,
  formatSnapshotDate,
  mergeTrendOverview,
  type RefreshConfirmation,
  type TaxonomyGovernanceState,
} from "./taxonomy/taxonomy-metrics";

const VOLUME_ENDPOINT = `/api/admin/naver-datalab/trend-summary?period=3m&mode=volume`;
const TREND_SHORT_ENDPOINT = `/api/admin/naver-datalab/trend-summary?period=3m&mode=trend&detail=short`;
const TREND_LONG_ENDPOINT = `/api/admin/naver-datalab/trend-summary?period=3m&mode=trend&detail=long`;
const SEARCHAD_SYNC_ENDPOINT = "/api/admin/naver-searchad/sync";

export function TaxonomySubTab() {
  const [workspace, setWorkspace] = useState<"taxonomy" | "candidates">("taxonomy");
  const [selectedCategory, setSelectedCategory] = useState<KeywordCategorySlug | null>(null);
  const [filter, setFilter] = useState("");
  const [forceLoading, setForceLoading] = useState(false);
  const [completedVersion, setCompletedVersion] = useState<number | null>(null);
  const [refreshConfirmation, setRefreshConfirmation] = useState<RefreshConfirmation | null>(null);
  const [renderedAt] = useState(() => Date.now());
  const detailRef = useRef<HTMLDivElement>(null);
  const observedActiveJob = useRef<string | null>(null);

  // Phase 1: SearchAd 검색량 (eager — 카드 즉시 표시)
  const { data: volumeData, loading: volumeLoading, error: volumeError, refetch: refetchVolume } = useAdminApi<TrendSummaryData>(
    VOLUME_ENDPOINT,
  );
  // Phase 2: DataLab 단기 트렌드 (background — 카드 트렌드 방향 + 1m/3m 차트)
  const { data: trendShortData } = useAdminApi<TrendSummaryData>(TREND_SHORT_ENDPOINT);
  // Phase 3: DataLab 장기 트렌드 (shortTerm 완료 후 자동 시작)
  const { data: trendLongData } = useAdminApi<TrendSummaryData>(TREND_LONG_ENDPOINT, !!trendShortData);

  const searchAdSync = useAdminApi<SearchAdSyncState>(SEARCHAD_SYNC_ENDPOINT);
  const taxonomyGovernance = useAdminApi<TaxonomyGovernanceState>("/api/admin/keyword-taxonomy/state");
  const refetchTaxonomyGovernance = taxonomyGovernance.refetch;
  const {
    mutate: startSearchAdSync,
    loading: startingSearchAdSync,
    error: searchAdSyncMutationError,
  } = useAdminMutation<SearchAdSyncState>();
  const {
    mutate: stageCodeTaxonomy,
    loading: stagingCodeTaxonomy,
    error: stageCodeTaxonomyError,
  } = useAdminMutation<{ ok: boolean }>();

  const searchAdSyncActive = searchAdSync.data?.status === "queued" || searchAdSync.data?.status === "running";
  const searchAdJobId = searchAdSync.data?.jobId ?? null;
  const refetchSearchAdSync = searchAdSync.refetch;

  useEffect(() => {
    if (!searchAdSyncActive) return;
    observedActiveJob.current = searchAdJobId;
    const timer = window.setInterval(() => refetchSearchAdSync(), 3_000);
    return () => window.clearInterval(timer);
  }, [refetchSearchAdSync, searchAdJobId, searchAdSyncActive]);

  useEffect(() => {
    if (searchAdSync.data?.status !== "completed" || !searchAdSync.data.jobId) return;
    if (observedActiveJob.current !== searchAdSync.data.jobId) return;
    observedActiveJob.current = null;
    setCompletedVersion(searchAdSync.data.snapshotTaxonomyVersion);
    refetchTaxonomyGovernance();
    void Promise.all([
      forceRefetchAdminApi<TrendSummaryData>(VOLUME_ENDPOINT),
      forceRefetchAdminApi<TrendSummaryData>(TREND_SHORT_ENDPOINT),
      forceRefetchAdminApi<TrendSummaryData>(TREND_LONG_ENDPOINT),
    ]);
  }, [refetchTaxonomyGovernance, searchAdSync.data?.jobId, searchAdSync.data?.snapshotTaxonomyVersion, searchAdSync.data?.status]);

  useEffect(() => {
    if (completedVersion == null) return;
    const timer = window.setTimeout(() => setCompletedVersion(null), 8_000);
    return () => window.clearTimeout(timer);
  }, [completedVersion]);

  const overviewData = useMemo(
    () => mergeTrendOverview(volumeData, trendShortData, trendLongData),
    [volumeData, trendShortData, trendLongData],
  );

  const overviewLoading = volumeLoading;
  const overviewError = volumeError;
  const keywordTaxonomy = overviewData?.keywordTaxonomy ?? CATEGORY_KEYWORDS;

  const runRefresh = useCallback(async (stageCode: boolean) => {
    setForceLoading(true);
    setCompletedVersion(null);
    try {
      if (stageCode) {
        const stageResult = await stageCodeTaxonomy("/api/admin/keyword-taxonomy/state", "POST", { action: "stage-code" });
        if (stageResult.error) return;
        await refetchTaxonomyGovernance();
      }
      const syncResult = await startSearchAdSync(SEARCHAD_SYNC_ENDPOINT, "POST");
      if (syncResult.data?.jobId) {
        observedActiveJob.current = syncResult.data.jobId;
        refetchSearchAdSync();
      }
    } catch {
      // 에러는 SWR이 처리
    } finally {
      setForceLoading(false);
    }
  }, [refetchSearchAdSync, refetchTaxonomyGovernance, stageCodeTaxonomy, startSearchAdSync]);

  const handleForceRefresh = useCallback(() => {
    const governance = taxonomyGovernance.data;
    if (!governance || taxonomyGovernance.error) return;

    const plan = getTaxonomyRefreshPlan({
      pendingVersion: governance.pending?.version ?? null,
      codeMatchesActive: governance.codeMatchesActive,
      codeMatchesPending: governance.codeMatchesPending,
    });

    if (plan === "refresh") {
      void runRefresh(false);
      return;
    }

    const isStageCode = plan === "stage-and-refresh";
    setRefreshConfirmation({
      kind: isStageCode ? "stage-code" : "pending",
      isConflict: plan === "conflict",
      version: governance.pending?.version ?? null,
      title: isStageCode
        ? "새 키워드 분류를 적용할까요?"
        : plan === "refresh-pending"
          ? `대기 중인 택소노미 v${governance.pending?.version}을 적용할까요?`
          : `코드와 다른 택소노미 v${governance.pending?.version}이 대기 중입니다`,
      diff: isStageCode ? governance.codeDiff : governance.diff ?? governance.codeDiff,
    });
  }, [runRefresh, taxonomyGovernance.data, taxonomyGovernance.error]);

  const trendInfoMap = useMemo(() => {
    const map = new Map<KeywordCategorySlug, TrendOverviewCategory>();
    for (const cat of overviewData?.categories ?? []) {
      map.set(cat.slug, cat);
    }
    return map;
  }, [overviewData]);

  const catChangeRateMap = useMemo(
    () => calcCategoryChangeRates(overviewData?.shortTermDetail, overviewData?.categories),
    [overviewData?.shortTermDetail, overviewData?.categories],
  );

  const selectedVolumeMap = useMemo(() => {
    const map = new Map<string, number>();
    const subGroupVolumes = selectedCategory ? trendInfoMap.get(selectedCategory)?.subGroupVolumes : null;
    if (subGroupVolumes) {
      for (const [subGroup, volume] of Object.entries(subGroupVolumes)) {
        map.set(subGroup, volume);
      }
    }
    return map;
  }, [trendInfoMap, selectedCategory]);

  const sortedCategories = useMemo(() => {
    if (trendInfoMap.size === 0) return keywordTaxonomy;
    return [...keywordTaxonomy].sort((a, b) => {
      const va = trendInfoMap.get(a.slug)?.monthlyTotalVolume ?? -1;
      const vb = trendInfoMap.get(b.slug)?.monthlyTotalVolume ?? -1;
      return vb - va;
    });
  }, [keywordTaxonomy, trendInfoMap]);

  const selectedCat = useMemo(
    () => keywordTaxonomy.find((c) => c.slug === selectedCategory) ?? null,
    [keywordTaxonomy, selectedCategory],
  );

  const shortTermSummary = useMemo(
    () => calcWeightedTrendSummary(overviewData?.shortTermDetail, overviewData?.categories),
    [overviewData?.shortTermDetail, overviewData?.categories],
  );
  const longTermSummary = useMemo(
    () => calcWeightedTrendSummary(overviewData?.longTermDetail, overviewData?.categories),
    [overviewData?.longTermDetail, overviewData?.categories],
  );

  useEffect(() => {
    if (selectedCat && detailRef.current) {
      detailRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [selectedCat]);

  const closeRefreshModal = useCallback(() => setRefreshConfirmation(null), []);

  const isEnvMissing = !overviewLoading && !overviewError && overviewData === null;
  const snapshotIsStale = searchAdSync.data?.snapshotCreatedAt
    ? renderedAt - new Date(searchAdSync.data.snapshotCreatedAt).getTime() > 26 * 60 * 60 * 1000
    : false;
  const snapshotVersionMismatch = taxonomyGovernance.data?.active.version != null
    && searchAdSync.data?.snapshotTaxonomyVersion != null
    && taxonomyGovernance.data.active.version !== searchAdSync.data.snapshotTaxonomyVersion;

  return (
    <div className="space-y-6">
      <ReportToolbar>
        <ApiSourceBadge sources={["naverDatalab", "naverSearchAd"]} />

        <div
          role="group"
          aria-label="키워드 작업 구분"
          className="flex w-fit gap-1 rounded-xl border border-slate-200/80 bg-slate-100/80 p-1"
        >
          <button
            type="button"
            onClick={() => setWorkspace("taxonomy")}
            aria-pressed={workspace === "taxonomy"}
            className={`min-h-11 rounded-lg px-3.5 py-1.5 text-sm transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 lg:min-h-8 lg:px-3 lg:py-1 ${
              workspace === "taxonomy"
                ? "bg-white font-semibold text-[var(--color-primary-dark)] shadow-xs ring-1 ring-blue-600/15"
                : "font-medium text-slate-600 hover:text-slate-900"
            }`}
          >
            키워드·트렌드
          </button>
          <button
            type="button"
            onClick={() => setWorkspace("candidates")}
            aria-pressed={workspace === "candidates"}
            className={`min-h-11 rounded-lg px-3.5 py-1.5 text-sm transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 lg:min-h-8 lg:px-3 lg:py-1 ${
              workspace === "candidates"
                ? "bg-white font-semibold text-[var(--color-primary-dark)] shadow-xs ring-1 ring-blue-600/15"
                : "font-medium text-slate-600 hover:text-slate-900"
            }`}
          >
            후보 검토
            {typeof taxonomyGovernance.data?.pendingCandidateCount === "number"
              ? ` (${taxonomyGovernance.data.pendingCandidateCount})`
              : ""}
            {taxonomyGovernance.data?.pending && (
              <span className="ml-1 rounded-full bg-amber-100 px-1.5 py-0.5 text-[11px] text-amber-700">
                v{taxonomyGovernance.data.pending.version} 대기
              </span>
            )}
          </button>
        </div>

        {workspace === "taxonomy" && (
          <div className="flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 lg:w-auto lg:flex-1">
            <span className="tabular-nums">
              {searchAdSync.data?.snapshotCreatedAt ? (
                <>
                  택소노미 {overviewData?.taxonomyMeta?.version ? `v${overviewData.taxonomyMeta.version}` : "코드 fallback"}
                  {` · 스냅샷 ${formatSnapshotDate(searchAdSync.data.snapshotCreatedAt)}`}
                  {searchAdSync.data.snapshotKeywordCount != null
                    ? ` · 핵심 키워드 ${searchAdSync.data.snapshotKeywordCount.toLocaleString("ko-KR")}개`
                    : ""}
                </>
              ) : (
                "키워드 택소노미·트렌드 스냅샷"
              )}
            </span>
            <button
              type="button"
              onClick={handleForceRefresh}
              disabled={taxonomyGovernance.loading || !taxonomyGovernance.data || !!taxonomyGovernance.error || forceLoading || stagingCodeTaxonomy || startingSearchAdSync || searchAdSyncActive || overviewLoading}
              className="inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:opacity-50 sm:w-auto lg:min-h-9"
            >
              <RefreshCw
                size={13}
                aria-hidden="true"
                className={forceLoading || stagingCodeTaxonomy || startingSearchAdSync || searchAdSyncActive ? "animate-spin" : ""}
              />
              {taxonomyGovernance.loading
                ? "분류 상태 확인 중"
                : stagingCodeTaxonomy
                  ? "변경 적용 준비 중"
                  : startingSearchAdSync
                    ? "갱신 시작 중"
                    : searchAdSyncActive
                      ? "통합 데이터 수집 중"
                      : taxonomyGovernance.data && (taxonomyGovernance.data.pending || !taxonomyGovernance.data.codeMatchesActive)
                        ? "변경 적용 및 데이터 갱신"
                        : "데이터 갱신"}
            </button>
          </div>
        )}
      </ReportToolbar>

      {refreshConfirmation && (
        <TaxonomyRefreshModal
          confirmation={refreshConfirmation}
          onClose={closeRefreshModal}
          onGoToCandidates={() => {
            setRefreshConfirmation(null);
            setWorkspace("candidates");
          }}
          onConfirm={(stageCode) => {
            setRefreshConfirmation(null);
            void runRefresh(stageCode);
          }}
        />
      )}

      {searchAdSync.data?.status === "failed" && (
        <AdminNotice tone="error">최근 통합 수집에 실패했습니다. 기존 활성 데이터는 유지되고 있습니다: {searchAdSync.data.error ?? "원인을 확인할 수 없습니다."}</AdminNotice>
      )}
      {overviewData?.taxonomyMeta?.source === "code-fallback" && (
        <AdminNotice tone="warning">Supabase 활성 택소노미를 불러오지 못해 빌드 시점 fallback을 사용하고 있습니다. 통합 데이터 갱신 전에 연결 상태를 확인하세요.</AdminNotice>
      )}
      {snapshotVersionMismatch && (
        <AdminNotice tone="warning">활성 택소노미 v{taxonomyGovernance.data?.active.version}와 분석 스냅샷 v{searchAdSync.data?.snapshotTaxonomyVersion}가 다릅니다. 데이터 갱신을 실행하세요.</AdminNotice>
      )}
      {snapshotIsStale && (
        <AdminNotice tone="info">마지막 통합 수집 후 26시간 이상 지났습니다. Cron 상태를 확인하거나 데이터 갱신을 실행하세요.</AdminNotice>
      )}
      {searchAdSync.data?.candidateAnalysisStatus === "failed" && (
        <AdminNotice tone="warning">통합 데이터는 정상 게시됐지만 키워드 후보 자동 분석에 실패했습니다. 후보 검토 탭의 ‘후보 다시 분석’을 실행하세요: {searchAdSync.data.candidateAnalysisError ?? "원인을 확인할 수 없습니다."}</AdminNotice>
      )}
      {workspace === "taxonomy" && taxonomyGovernance.data && (taxonomyGovernance.data.pending || !taxonomyGovernance.data.codeMatchesActive) && (
        <AdminNotice tone={taxonomyGovernance.data.pending && !taxonomyGovernance.data.codeMatchesPending ? "warning" : "info"}>
          {taxonomyGovernance.data.pending
            ? taxonomyGovernance.data.codeMatchesPending
              ? `새 키워드 분류가 v${taxonomyGovernance.data.pending.version} 적용 대기 중입니다. 데이터 갱신 전 변경 내용을 확인할 수 있습니다.`
              : `코드와 다른 택소노미 v${taxonomyGovernance.data.pending.version}이 적용 대기 중입니다. 적용 전 변경 내용을 확인해 주세요.`
            : "새 키워드 분류가 배포되었습니다. 데이터 갱신 한 번으로 변경 적용과 통합 수집을 진행할 수 있습니다."}
        </AdminNotice>
      )}
      {workspace === "taxonomy" && completedVersion != null && (
        <AdminNotice tone="success">
          택소노미 v{completedVersion}와 검색 데이터가 적용되었습니다.
        </AdminNotice>
      )}
      {workspace === "taxonomy" && taxonomyGovernance.error && (
        <AdminNotice tone="error">
          <div className="flex flex-wrap items-center gap-3">
            <span>키워드 분류 상태를 확인하지 못해 데이터 갱신을 잠시 중단했습니다.</span>
            <AdminRefreshButton
              tone="danger"
              label="다시 시도"
              isRefreshing={taxonomyGovernance.isValidating}
              hasError={Boolean(taxonomyGovernance.error)}
              onRefresh={refetchTaxonomyGovernance}
              className="text-xs font-semibold"
            />
          </div>
        </AdminNotice>
      )}

      {workspace === "candidates" ? (
        <KeywordCandidateReview taxonomy={keywordTaxonomy} />
      ) : (
        <>
          <h1 className="sr-only">검색 트렌드·키워드</h1>

          {(stageCodeTaxonomyError || searchAdSyncMutationError || (searchAdSync.data?.status !== "failed" && searchAdSync.data?.error)) && (
            <AdminNotice tone="error">
              {stageCodeTaxonomyError ?? searchAdSyncMutationError ?? searchAdSync.data?.error}
            </AdminNotice>
          )}

          {isEnvMissing && (
            <AdminNotice tone="warning">
              네이버 DataLab API 키가 설정되지 않았습니다. 환경변수{" "}
              <code className="rounded bg-amber-100 px-1 py-0.5 text-xs">NAVER_DATALAB_CLIENT_ID</code>{" "}
              및{" "}
              <code className="rounded bg-amber-100 px-1 py-0.5 text-xs">NAVER_DATALAB_CLIENT_SECRET</code>{" "}
              를 확인하세요.
            </AdminNotice>
          )}

          {overviewError && <AdminErrorState message={overviewError} onRetry={refetchVolume} />}

          <section>
            <h2 className="mb-3 text-lg font-bold text-[var(--foreground)]">카테고리 개요</h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {sortedCategories.map((cat) => (
                <CategoryCard
                  key={cat.slug}
                  cat={cat}
                  isSelected={selectedCategory === cat.slug}
                  trendInfo={trendInfoMap.get(cat.slug)}
                  onClick={() => {
                    setSelectedCategory(selectedCategory === cat.slug ? null : cat.slug);
                    setFilter("");
                  }}
                />
              ))}
            </div>
          </section>

          {selectedCategory && overviewLoading && (
            <div className="flex items-center justify-center gap-2 rounded-lg border border-gray-200 bg-white py-4 text-sm text-[var(--muted)]">
              <Loader2 size={16} className="animate-spin" />
              트렌드 데이터 로딩 중...
            </div>
          )}

          {selectedCat && (
            <section ref={detailRef}>
              <div className="relative mb-4">
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  placeholder="서브그룹, 키워드 검색..."
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  className="w-full rounded-lg border border-gray-200 bg-white py-2.5 pl-9 pr-4 text-sm focus:border-primary focus:ring-1 focus:ring-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                />
              </div>

              <CategoryDetail
                cat={selectedCat}
                filter={filter}
                volumeMap={selectedVolumeMap}
                shortTermDetail={overviewData?.shortTermDetail}
                longTermDetail={overviewData?.longTermDetail}
                loading={overviewLoading}
                shortTermSummary={shortTermSummary}
                longTermSummary={longTermSummary}
                changeRate={catChangeRateMap.get(selectedCat.slug)}
                platformAvg={shortTermSummary?.weightedAvg}
              />
            </section>
          )}
        </>
      )}
    </div>
  );
}

"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
} from "lucide-react";
import { AdminActionButton, AdminPill, AdminSurface } from "@/components/admin/AdminChrome";
import { AdminNotice } from "@/components/admin/AdminNotice";
import { formatDateTimeKST } from "@/lib/date";
import type {
  SitemapStatusData,
  SitemapStatusItem,
  SitemapUrlType,
} from "@/lib/admin-sitemap-status";
import { AdminErrorState } from "./AdminErrorState";
import { AdminLoadingSkeleton } from "./AdminLoadingSkeleton";
import { ApiSourceBadge } from "./insight/ApiSourceBadge";
import { INDEXNOW_SOURCE } from "./IndexNowTab";
import { fetchAdminResponse, useAdminApi, useAdminMutation } from "./useAdminApi";

type QuickFilter = "all" | "mismatch" | "unindexed" | "indexnow_pending";

const TYPE_LABELS: Record<SitemapUrlType, string> = {
  core: "핵심",
  treatment: "진료",
  "blog-hub": "블로그 허브",
  "blog-post": "블로그 글",
  research: "연구 자료",
  other: "기타",
};

const SYNC_COPY: Record<
  SitemapStatusData["sync"]["status"],
  { label: string; tone: "success" | "warning" | "white" }
> = {
  healthy: { label: "정상 일치", tone: "success" },
  mismatch: { label: "불일치 감지", tone: "warning" },
  sitemap_unavailable: { label: "사이트맵 조회 실패", tone: "warning" },
  expected_unavailable: { label: "기준 목록 확인 불가", tone: "warning" },
};

const GSC_STATUS_COPY: Record<
  SitemapStatusData["gscSitemap"]["status"],
  { label: string; tone: "success" | "warning" | "white" }
> = {
  healthy: { label: "정상", tone: "success" },
  pending: { label: "처리 중", tone: "white" },
  warning: { label: "경고", tone: "warning" },
  error: { label: "오류", tone: "warning" },
  unavailable: { label: "확인 불가", tone: "white" },
};

function formatShortDate(value: string | null): string {
  if (!value) return "—";
  return formatDateTimeKST(value);
}

function formatLastMod(value: string | null): string {
  if (!value) return "—";
  if (/^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
  return formatDateTimeKST(value);
}

function isUnindexedOrAttention(item: SitemapStatusItem): boolean {
  if (!item.indexing) return false;
  if (item.indexing.error || item.indexing.canonicalMismatch) return true;
  return item.indexing.status !== "indexed";
}

function isIndexNowPending(item: SitemapStatusItem): boolean {
  if (item.syncState === "extra") return false;
  return item.indexNow.state === "needs_submission" || item.indexNow.state === "unrecorded";
}

function getIndexingBadge(item: SitemapStatusItem): { label: string; tone: "success" | "warning" | "white" } {
  if (!item.indexing) return { label: "색인 미수집", tone: "white" };
  if (item.indexing.error || item.indexing.status === "failed") return { label: "검사 실패", tone: "warning" };
  if (item.indexing.canonicalMismatch) return { label: "대표 URL 불일치", tone: "warning" };
  switch (item.indexing.status) {
    case "indexed":
      return { label: "Google 색인됨", tone: "success" };
    case "unknown":
      return { label: "Google 미발견", tone: "warning" };
    case "discovered":
      return { label: "발견됨(미색인)", tone: "warning" };
    case "crawled-not-indexed":
      return { label: "크롤링 후 미색인", tone: "warning" };
    case "excluded":
      return { label: "색인 제외", tone: "warning" };
    default:
      return { label: "검사 대기", tone: "white" };
  }
}

function getIndexNowBadge(item: SitemapStatusItem): { label: string; tone: "success" | "warning" | "white" } {
  switch (item.indexNow.state) {
    case "accepted":
      return { label: "IndexNow 접수 완료", tone: "success" };
    case "needs_submission":
      return { label: "IndexNow 제출 필요", tone: "warning" };
    case "unrecorded":
      return { label: "IndexNow 기록 없음", tone: "white" };
    default:
      return { label: "IndexNow 미연결", tone: "white" };
  }
}

const rowPrimaryActionClassName = "inline-flex min-h-9 items-center justify-center gap-1 rounded-lg bg-blue-700 px-3 text-xs font-semibold text-white hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:opacity-50";
const rowSecondaryActionClassName = "inline-flex min-h-9 items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:opacity-50";

function InspectionOpenButton({ url, savedLink }: { url: string; savedLink?: string | null }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function openInspection() {
    setError(null);
    const inspectionTab = window.open("about:blank", "_blank");
    if (!inspectionTab) {
      setError("새 탭이 차단되었습니다. 팝업을 허용한 뒤 다시 시도해 주세요.");
      return;
    }
    inspectionTab.opener = null;
    setLoading(true);
    try {
      const params = new URLSearchParams({ inspect: url });
      const response = await fetchAdminResponse(`/api/admin/indexing-status?${params}`);
      const { data } = (await response.json()) as { data: { link: string } };
      inspectionTab.location.replace(data.link);
    } catch (cause) {
      inspectionTab.close();
      setError(cause instanceof Error ? cause.message : "검사 링크를 열지 못했습니다.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="text-right">
      {savedLink ? (
        <a href={savedLink} target="_blank" rel="noopener noreferrer" className={rowSecondaryActionClassName}>
          검사요청
        </a>
      ) : (
        <button type="button" disabled={loading} onClick={openInspection} className={rowSecondaryActionClassName}>
          {loading ? "불러오는 중" : "검사요청"}
        </button>
      )}
      {error && <p role="alert" className="mt-1 max-w-44 text-xs text-red-700">{error}</p>}
    </div>
  );
}

export function SitemapStatusTab() {
  const [quickFilter, setQuickFilter] = useState<QuickFilter>("all");
  const [typeFilter, setTypeFilter] = useState<SitemapUrlType | "all">("all");
  const [query, setQuery] = useState("");
  const [confirmAllSubmit, setConfirmAllSubmit] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "error" | "info"; message: string } | null>(null);

  const { data, loading, error, isValidating, refetch } = useAdminApi<SitemapStatusData>("/api/admin/sitemap-status");
  const { mutate: runMutation } = useAdminMutation<{ message?: string; timestamp?: string }>();

  const counts = useMemo(() => {
    const items = data?.items ?? [];
    return {
      all: items.length,
      mismatch: items.filter((item) => item.syncState !== "matched").length,
      unindexed: items.filter(isUnindexedOrAttention).length,
      indexnow_pending: items.filter(isIndexNowPending).length,
    };
  }, [data?.items]);

  const filteredItems = useMemo(() => {
    const items = data?.items ?? [];
    const needle = query.trim().toLowerCase();
    return items.filter((item) => {
      if (quickFilter === "mismatch" && item.syncState === "matched") return false;
      if (quickFilter === "unindexed" && !isUnindexedOrAttention(item)) return false;
      if (quickFilter === "indexnow_pending" && !isIndexNowPending(item)) return false;
      if (typeFilter !== "all" && item.type !== typeFilter) return false;
      if (needle && !item.path.toLowerCase().includes(needle) && !item.url.toLowerCase().includes(needle)) {
        return false;
      }
      return true;
    });
  }, [data?.items, quickFilter, typeFilter, query]);

  const missingItems = useMemo(
    () => (data?.items ?? []).filter((item) => item.syncState === "missing"),
    [data?.items],
  );
  const extraItems = useMemo(
    () => (data?.items ?? []).filter((item) => item.syncState === "extra"),
    [data?.items],
  );

  const handleRevalidateSitemap = async () => {
    if (busyAction) return;
    setBusyAction("revalidate");
    setNotice(null);
    try {
      const result = await runMutation("/api/admin/revalidate", "POST", { target: "sitemap" });
      if (result.error) {
        setNotice({ tone: "error", message: `사이트맵 캐시 갱신 실패: ${result.error}` });
        return;
      }
      const completedAt = result.data?.timestamp ? ` (${formatDateTimeKST(result.data.timestamp)})` : "";
      setNotice({ tone: "success", message: `사이트맵 캐시를 갱신했습니다.${completedAt}` });
      refetch();
    } finally {
      setBusyAction(null);
    }
  };

  const handleIndexNowSubmit = async (
    actionKey: string,
    payload: { mode: "missing" } | { mode: "all" } | { mode: "urls"; urls: string[] },
  ) => {
    if (busyAction) return;
    setBusyAction(actionKey);
    setConfirmAllSubmit(false);
    setNotice(null);
    try {
      const result = await runMutation("/api/admin/indexnow-submit", "POST", payload);
      if (result.error) {
        setNotice({ tone: "error", message: result.error });
        return;
      }
      setNotice({
        tone: "success",
        message: result.data?.message ?? "IndexNow 제출을 완료했습니다.",
      });
      refetch();
    } finally {
      setBusyAction(null);
    }
  };

  const pendingSubmitCount = data ? data.indexNowSummary.submittableUrls.length : 0;

  return (
    <div className="space-y-6">
      <ApiSourceBadge sources={["searchConsole"]} />

      {error && <AdminErrorState message={error} onRetry={refetch} />}
      {loading && <AdminLoadingSkeleton variant="metrics" />}

      {!loading && !error && data && (
        <>
          <AdminSurface tone="white" className="space-y-5 rounded-2xl p-4 sm:p-6">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl font-bold text-slate-900">사이트맵 점검</h1>
                  <AdminPill tone={SYNC_COPY[data.sync.status].tone}>
                    {SYNC_COPY[data.sync.status].label}
                  </AdminPill>
                </div>
                <p className="mt-1 break-all text-sm text-slate-600">
                  {data.sitemapUrl} · 확인 시각{" "}
                  <time dateTime={data.checkedAt}>{formatShortDate(data.checkedAt)}</time>
                </p>
                {data.liveFetch.ok && (
                  <p className="mt-0.5 text-xs text-slate-500">
                    최신 &lt;lastmod&gt; {formatLastMod(data.sync.latestLastModified)}
                    {data.liveFetch.responseDate && ` · 응답 시각 ${formatShortDate(data.liveFetch.responseDate)}`}
                    {data.liveFetch.cacheState && ` · 캐시 ${data.liveFetch.cacheState}`}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <AdminActionButton
                  type="button"
                  tone="dark"
                  disabled={busyAction !== null}
                  onClick={handleRevalidateSitemap}
                >
                  <RefreshCw className={`h-4 w-4 ${busyAction === "revalidate" ? "animate-spin" : ""}`} aria-hidden="true" />
                  {busyAction === "revalidate" ? "갱신 중…" : "사이트맵 캐시 갱신"}
                </AdminActionButton>

                <AdminActionButton
                  type="button"
                  tone="primary"
                  disabled={busyAction !== null || !data.indexNowSummary.storageReady || pendingSubmitCount === 0}
                  onClick={() => handleIndexNowSubmit("missing", { mode: "missing" })}
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                  {busyAction === "missing"
                    ? "제출 중…"
                    : `미제출 URL IndexNow 제출 (${pendingSubmitCount}개)`}
                </AdminActionButton>

                <AdminActionButton
                  type="button"
                  tone="dark"
                  disabled={busyAction !== null}
                  onClick={() => setConfirmAllSubmit((current) => !current)}
                >
                  전체 재제출
                </AdminActionButton>

                <AdminActionButton
                  type="button"
                  tone="dark"
                  disabled={busyAction !== null || isValidating}
                  onClick={refetch}
                >
                  {isValidating ? "확인 중…" : "다시 확인"}
                </AdminActionButton>
              </div>
            </div>

            {confirmAllSubmit && (
              <div role="region" aria-label="전체 IndexNow 재제출 확인" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                <p>
                  공개 기준 URL {data.sync.expectedCount.toLocaleString("ko-KR")}개와 `/sitemap.xml`을 IndexNow에 일괄 제출할까요?
                </p>
                <div className="flex items-center gap-2">
                  <AdminActionButton
                    type="button"
                    tone="primary"
                    disabled={busyAction !== null}
                    onClick={() => handleIndexNowSubmit("all", { mode: "all" })}
                    className="min-h-9 px-3 py-1.5 text-xs"
                  >
                    {busyAction === "all" ? "제출 중…" : "제출 확인"}
                  </AdminActionButton>
                  <AdminActionButton
                    type="button"
                    tone="dark"
                    disabled={busyAction !== null}
                    onClick={() => setConfirmAllSubmit(false)}
                    className="min-h-9 px-3 py-1.5 text-xs"
                  >
                    취소
                  </AdminActionButton>
                </div>
              </div>
            )}

            {notice && <AdminNotice tone={notice.tone}>{notice.message}</AdminNotice>}

            {data.isDevelopment && (
              <AdminNotice tone="info">
                개발 서버에서는 자동 IndexNow 제출이 비활성화됩니다. 수동 제출 버튼은 운영 도메인(www.born2smile.co.kr) 기준으로 전송되며 운영 기록에 반영됩니다.
              </AdminNotice>
            )}

            <div className="grid gap-3 md:grid-cols-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-slate-800">사이트맵 정합성</h2>
                  {data.sync.status === "healthy" ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 text-amber-600" aria-hidden="true" />
                  )}
                </div>
                <p className="mt-1.5 text-lg font-bold tabular-nums text-slate-900">
                  공개 {data.sync.liveCount.toLocaleString("ko-KR")}개
                  <span className="text-sm font-medium text-slate-600">
                    {" "}/ 기준 {data.sync.expectedCount.toLocaleString("ko-KR")}개
                  </span>
                </p>
                <p className="mt-1 text-xs text-slate-600">
                  누락 {data.sync.missingCount}개 · 초과 {data.sync.extraCount}개
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  블로그 {data.typeCounts["blog-post"]} · 진료 {data.typeCounts.treatment} · 연구 {data.typeCounts.research} · 기타 {data.typeCounts.core + data.typeCounts["blog-hub"] + data.typeCounts.other}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-slate-800">Google Search Console</h2>
                  <AdminPill tone={GSC_STATUS_COPY[data.gscSitemap.status].tone}>
                    {GSC_STATUS_COPY[data.gscSitemap.status].label}
                  </AdminPill>
                </div>
                <p className="mt-1.5 text-lg font-bold tabular-nums text-slate-900">
                  {data.gscSitemap.submittedUrlCount == null
                    ? "제출 URL 확인 불가"
                    : `제출 ${data.gscSitemap.submittedUrlCount.toLocaleString("ko-KR")}개`}
                </p>
                <p className="mt-1 text-xs text-slate-600">
                  마지막 다운로드 {formatShortDate(data.gscSitemap.lastDownloaded)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  경고 {data.gscSitemap.warnings} · 오류 {data.gscSitemap.errors}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-slate-800">색인 · IndexNow 요약</h2>
                  {data.indexingSummary.attention + data.indexingSummary.failed > 0 ? (
                    <ShieldAlert className="h-4 w-4 text-amber-600" aria-hidden="true" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                  )}
                </div>
                <p className="mt-1.5 text-sm font-semibold text-slate-900">
                  {data.indexingSummary.available
                    ? `Google 색인됨 ${data.indexingSummary.indexed}개 · 확인 필요 ${data.indexingSummary.attention + data.indexingSummary.failed}개`
                    : "Google 색인 기록 미수집"}
                </p>
                <p className="mt-1 text-xs text-slate-600">
                  {data.indexNowSummary.storageReady
                    ? `IndexNow 미제출 ${pendingSubmitCount}개 (수정 반영 필요 ${data.indexNowSummary.needsSubmissionCount} · 미기록 ${data.indexNowSummary.unrecordedCount})`
                    : "IndexNow 기록 테이블 미적용"}
                </p>
                {data.indexNowSummary.latestAccepted && (
                  <p className="mt-1 text-xs text-slate-500">
                    최근 접수 {formatShortDate(data.indexNowSummary.latestAccepted.ran_at)}
                    {" · "}
                    {INDEXNOW_SOURCE[data.indexNowSummary.latestAccepted.source]}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-slate-200 pt-3 text-xs text-slate-600">
              <a href="/sitemap.xml" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline">
                /sitemap.xml 원문 <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
              <a href="/robots.txt" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline">
                /robots.txt 원문 <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
              <a
                href="https://search.google.com/search-console/sitemaps"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline"
              >
                Google Search Console <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
              <a
                href="https://searchadvisor.naver.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline"
              >
                네이버 서치어드바이저 <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          </AdminSurface>

          {(!data.liveFetch.ok || missingItems.length > 0 || extraItems.length > 0) && (
            <AdminSurface tone="white" className="rounded-2xl border-amber-200 bg-amber-50/70 p-4 sm:p-6">
              <h2 className="text-sm font-bold text-amber-950">사이트맵 확인 필요 사항</h2>
              {!data.liveFetch.ok && (
                <p className="mt-1 text-sm text-amber-900">
                  {data.liveFetch.error ?? "공개 /sitemap.xml을 조회하지 못했습니다."}
                </p>
              )}
              {missingItems.length > 0 && (
                <details className="mt-2" open>
                  <summary className="cursor-pointer text-sm font-semibold text-amber-950">
                    사이트맵에 누락된 URL · {missingItems.length}개
                  </summary>
                  <p className="mt-1 text-xs text-amber-900">
                    상단의 “사이트맵 캐시 갱신” 버튼으로 `/sitemap.xml`을 재생성한 뒤 다시 확인해 주세요.
                  </p>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-amber-950">
                    {missingItems.map((item) => (
                      <li key={item.url} className="break-all">{item.path}</li>
                    ))}
                  </ul>
                </details>
              )}
              {extraItems.length > 0 && (
                <details className="mt-2" open>
                  <summary className="cursor-pointer text-sm font-semibold text-amber-950">
                    사이트맵에만 남아 있는 URL · {extraItems.length}개
                  </summary>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-amber-950">
                    {extraItems.map((item) => (
                      <li key={item.url} className="break-all">{item.path}</li>
                    ))}
                  </ul>
                </details>
              )}
            </AdminSurface>
          )}

          <AdminSurface tone="white" className="rounded-2xl p-4 sm:p-6">
            <div className="flex flex-col gap-3">
              <div role="group" aria-label="사이트맵 상태 필터" className="flex flex-wrap gap-2">
                {([
                  { id: "all", label: "전체", count: counts.all },
                  { id: "mismatch", label: "불일치", count: counts.mismatch },
                  { id: "unindexed", label: "미색인·확인 필요", count: counts.unindexed },
                  { id: "indexnow_pending", label: "IndexNow 미제출", count: counts.indexnow_pending },
                ] as const).map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={quickFilter === option.id}
                    onClick={() => setQuickFilter(option.id)}
                    className={`min-h-11 rounded-xl border px-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
                      quickFilter === option.id
                        ? "border-slate-800 bg-slate-900 text-white"
                        : "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-400"
                    }`}
                  >
                    {option.label}{" "}
                    <span className="tabular-nums opacity-80">{option.count.toLocaleString("ko-KR")}</span>
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label className="relative block min-w-0 flex-1 lg:max-w-96">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" aria-hidden="true" />
                  <span className="sr-only">사이트맵 URL 검색</span>
                  <input
                    type="search"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="경로 또는 URL 검색"
                    className="min-h-11 w-full rounded-xl border border-[var(--border)] bg-white pl-9 pr-3 text-sm outline-none focus:border-[var(--color-primary)]"
                  />
                </label>

                <label className="text-sm text-slate-700">
                  <span className="sr-only">페이지 유형 필터</span>
                  <select
                    value={typeFilter}
                    onChange={(event) => setTypeFilter(event.target.value as SitemapUrlType | "all")}
                    className="min-h-11 rounded-xl border border-[var(--border)] bg-white px-3 text-sm"
                  >
                    <option value="all">전체 유형 ({data.items.length})</option>
                    {(Object.keys(TYPE_LABELS) as SitemapUrlType[]).map((type) => (
                      <option key={type} value={type}>
                        {TYPE_LABELS[type]} ({data.typeCounts[type]})
                      </option>
                    ))}
                  </select>
                </label>

                {(quickFilter !== "all" || typeFilter !== "all" || query) && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuickFilter("all");
                      setTypeFilter("all");
                      setQuery("");
                    }}
                    className="min-h-11 rounded-xl border border-slate-300 px-3 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    필터 초기화
                  </button>
                )}
              </div>
            </div>

            <p role="status" className="mt-4 text-sm text-slate-600">
              {filteredItems.length.toLocaleString("ko-KR")}개 URL 표시
            </p>

            {filteredItems.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-600">
                <p>조건에 맞는 사이트맵 URL이 없습니다.</p>
              </div>
            ) : (
              <ul className="mt-3 divide-y divide-slate-200 rounded-xl border border-slate-200" aria-label="사이트맵 URL 목록">
                {filteredItems.map((item) => {
                  const indexingBadge = getIndexingBadge(item);
                  const indexNowBadge = getIndexNowBadge(item);
                  const rowActionKey = `url:${item.url}`;
                  const isRowPending = isIndexNowPending(item);
                  const canSubmitRow = item.syncState !== "extra" && data.indexNowSummary.storageReady;

                  return (
                    <li
                      key={item.url}
                      className="flex flex-col gap-3 px-3.5 py-3 md:flex-row md:items-center md:justify-between"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noreferrer"
                            className="break-all text-sm font-semibold text-blue-800 underline"
                          >
                            {item.path}
                            <span className="sr-only"> (새 창)</span>
                          </a>
                          <AdminPill tone="white">{TYPE_LABELS[item.type]}</AdminPill>
                          {item.syncState === "missing" && <AdminPill tone="warning">사이트맵 누락</AdminPill>}
                          {item.syncState === "extra" && <AdminPill tone="warning">사이트맵 초과</AdminPill>}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                          <span>lastmod {formatLastMod(item.lastModified)}</span>
                          <AdminPill tone={indexingBadge.tone} className="py-0.5 text-[11px]">
                            {indexingBadge.label}
                          </AdminPill>
                          <AdminPill tone={indexNowBadge.tone} className="py-0.5 text-[11px]">
                            {indexNowBadge.label}
                            {item.indexNow.lastAcceptedAt ? ` · ${formatShortDate(item.indexNow.lastAcceptedAt)}` : ""}
                          </AdminPill>
                        </div>

                        {item.indexing?.canonicalMismatch && (
                          <p className="text-xs text-red-700">Google 대표 URL 불일치</p>
                        )}
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        {item.indexing?.status === "unknown" && (
                          <InspectionOpenButton url={item.url} savedLink={item.indexing.inspectionResultLink} />
                        )}
                        {canSubmitRow && (
                          <button
                            type="button"
                            disabled={busyAction !== null}
                            onClick={() => handleIndexNowSubmit(rowActionKey, { mode: "urls", urls: [item.url] })}
                            className={isRowPending ? rowPrimaryActionClassName : rowSecondaryActionClassName}
                          >
                            {busyAction === rowActionKey
                              ? "제출 중…"
                              : isRowPending
                                ? "IndexNow 제출"
                                : "재제출"}
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </AdminSurface>

          <AdminSurface tone="white" className="rounded-2xl p-4 sm:p-6">
            <details>
              <summary className="cursor-pointer text-sm font-semibold text-slate-900">
                robots.txt 설정 요약
              </summary>
              <div className="mt-3 space-y-2 text-xs text-slate-700">
                <p className="break-all">
                  <span className="font-semibold">Sitemap 선언:</span> {data.robots.sitemapUrl}
                </p>
                <p>
                  <span className="font-semibold">크롤링 제외(Disallow):</span>{" "}
                  {data.robots.disallow.length > 0 ? data.robots.disallow.join(", ") : "없음"}
                </p>
              </div>
            </details>
          </AdminSurface>
        </>
      )}
    </div>
  );
}

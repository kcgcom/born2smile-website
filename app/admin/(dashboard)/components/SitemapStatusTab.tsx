"use client";

import { useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  ExternalLink,
  RefreshCw,
  Search,
  Send,
} from "lucide-react";
import { AdminActionButton, AdminSurface } from "@/components/admin/AdminChrome";
import { AdminNotice } from "@/components/admin/AdminNotice";
import { formatDateTimeKST } from "@/lib/date";
import type {
  SitemapStatusData,
  SitemapStatusItem,
} from "@/lib/admin-sitemap-status";
import {
  buildSitemapTree,
  collectExpandableNodeIds,
  filterSitemapTree,
  isSitemapItemIndexNowPending,
  isSitemapItemUnindexed,
  type SitemapQuickFilter,
  type SitemapTreeNode,
} from "@/lib/sitemap-tree";
import { AdminErrorState } from "./AdminErrorState";
import { AdminLoadingSkeleton } from "./AdminLoadingSkeleton";
import { ApiSourceBadge } from "./insight/ApiSourceBadge";
import { INDEXNOW_SOURCE } from "./IndexNowTab";
import { fetchAdminResponse, useAdminApi, useAdminMutation } from "./useAdminApi";

const DEFAULT_EXPANDED_IDS = new Set(["node:/blog"]);

const SYNC_STATUS_DISPLAY: Record<
  SitemapStatusData["sync"]["status"],
  { label: string; dotClass: string; textClass: string }
> = {
  healthy: { label: "정상 일치", dotClass: "bg-emerald-500", textClass: "text-emerald-700" },
  mismatch: { label: "불일치 감지", dotClass: "bg-amber-500", textClass: "text-amber-700" },
  sitemap_unavailable: { label: "사이트맵 조회 실패", dotClass: "bg-red-500", textClass: "text-red-700" },
  expected_unavailable: { label: "기준 목록 확인 불가", dotClass: "bg-amber-500", textClass: "text-amber-700" },
};

const GSC_STATUS_DISPLAY: Record<
  SitemapStatusData["gscSitemap"]["status"],
  { label: string; dotClass: string; textClass: string }
> = {
  healthy: { label: "정상", dotClass: "bg-emerald-500", textClass: "text-slate-700" },
  pending: { label: "처리 중", dotClass: "bg-slate-400", textClass: "text-slate-600" },
  warning: { label: "경고", dotClass: "bg-amber-500", textClass: "text-amber-700" },
  error: { label: "오류", dotClass: "bg-red-500", textClass: "text-red-700" },
  unavailable: { label: "확인 불가", dotClass: "bg-slate-300", textClass: "text-slate-500" },
};

function formatFullKST(value: string | null): string {
  if (!value) return "—";
  return formatDateTimeKST(value);
}

function formatCompactMonthDay(value: string | null): string {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value.slice(0, 10);
  const kst = new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(parsed);
  const month = kst.find((part) => part.type === "month")?.value;
  const day = kst.find((part) => part.type === "day")?.value;
  return month && day ? `${month}/${day}` : formatDateTimeKST(value);
}

function formatLastMod(value: string | null): string {
  if (!value) return "—";
  if (/^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
  return formatCompactMonthDay(value);
}

function getIndexingDisplay(item: SitemapStatusItem): {
  label: string;
  dotClass: string;
  textClass: string;
  title?: string;
} {
  if (!item.indexing) {
    return { label: "미수집", dotClass: "bg-slate-300", textClass: "text-slate-400" };
  }
  if (item.indexing.error || item.indexing.status === "failed") {
    return {
      label: "검사 실패",
      dotClass: "bg-red-500",
      textClass: "font-medium text-red-700",
      title: item.indexing.error ?? undefined,
    };
  }
  if (item.indexing.canonicalMismatch) {
    return {
      label: "대표 URL 불일치",
      dotClass: "bg-red-500",
      textClass: "font-medium text-red-700",
    };
  }
  switch (item.indexing.status) {
    case "indexed":
      return {
        label: "색인됨",
        dotClass: "bg-emerald-500",
        textClass: "text-slate-600",
        title: item.indexing.lastCrawlTime ? `마지막 크롤링 ${formatFullKST(item.indexing.lastCrawlTime)}` : undefined,
      };
    case "unknown":
      return { label: "미발견", dotClass: "bg-amber-500", textClass: "font-medium text-amber-700" };
    case "discovered":
      return { label: "발견됨", dotClass: "bg-amber-500", textClass: "font-medium text-amber-700" };
    case "crawled-not-indexed":
      return { label: "크롤링 미색인", dotClass: "bg-amber-500", textClass: "font-medium text-amber-700" };
    case "excluded":
      return {
        label: "색인 제외",
        dotClass: "bg-red-500",
        textClass: "font-medium text-red-700",
        title: item.indexing.coverageState ?? undefined,
      };
    default:
      return { label: "검사 대기", dotClass: "bg-slate-300", textClass: "text-slate-500" };
  }
}

function getIndexNowDisplay(item: SitemapStatusItem): {
  label: string;
  dotClass: string | null;
  textClass: string;
  title?: string;
} {
  switch (item.indexNow.state) {
    case "accepted": {
      const compact = formatCompactMonthDay(item.indexNow.lastAcceptedAt);
      const sourceLabel = item.indexNow.source ? INDEXNOW_SOURCE[item.indexNow.source] : null;
      return {
        label: item.indexNow.lastAcceptedAt ? `${compact} 접수` : "접수 완료",
        dotClass: null,
        textClass: "text-slate-500",
        title: item.indexNow.lastAcceptedAt
          ? `${formatFullKST(item.indexNow.lastAcceptedAt)}${sourceLabel ? ` · ${sourceLabel}` : ""}`
          : undefined,
      };
    }
    case "needs_submission":
      return {
        label: "제출 필요",
        dotClass: "bg-amber-500",
        textClass: "font-medium text-amber-700",
        title: item.indexNow.lastAcceptedAt
          ? `이전 접수 ${formatFullKST(item.indexNow.lastAcceptedAt)}`
          : "아직 접수 기록이 없습니다.",
      };
    case "unrecorded":
      return {
        label: "미기록",
        dotClass: "bg-slate-300",
        textClass: "text-slate-500",
      };
    default:
      return {
        label: "—",
        dotClass: null,
        textClass: "text-slate-400",
      };
  }
}

function InspectionOpenButton({ url, savedLink }: { url: string; savedLink?: string | null }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function openInspection() {
    setError(null);
    const inspectionTab = window.open("about:blank", "_blank");
    if (!inspectionTab) {
      setError("팝업이 차단되었습니다.");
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

  const buttonClass = "inline-flex min-h-9 items-center rounded-md px-2 text-xs font-medium text-amber-800 hover:bg-amber-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:opacity-50";

  return (
    <div className="inline-flex flex-col items-end">
      {savedLink ? (
        <a href={savedLink} target="_blank" rel="noopener noreferrer" className={buttonClass}>
          검사요청
        </a>
      ) : (
        <button type="button" disabled={loading} onClick={openInspection} className={buttonClass}>
          {loading ? "여는 중" : "검사요청"}
        </button>
      )}
      {error && <p role="alert" className="mt-0.5 text-[11px] text-red-700">{error}</p>}
    </div>
  );
}

function SitemapTreeBranch({
  nodes,
  depth,
  expandedIds,
  autoExpand,
  onToggle,
  storageReady,
  busyAction,
  onSubmitUrl,
}: {
  nodes: readonly SitemapTreeNode[];
  depth: number;
  expandedIds: ReadonlySet<string>;
  autoExpand: boolean;
  onToggle: (id: string) => void;
  storageReady: boolean;
  busyAction: string | null;
  onSubmitUrl: (url: string) => void;
}) {
  return (
    <>
      {nodes.map((node) => {
        const isExpanded = autoExpand || expandedIds.has(node.id);
        return (
          <TreeNodeItem
            key={node.id}
            node={node}
            depth={depth}
            isExpanded={isExpanded}
            expandedIds={expandedIds}
            autoExpand={autoExpand}
            onToggle={onToggle}
            storageReady={storageReady}
            busyAction={busyAction}
            onSubmitUrl={onSubmitUrl}
          />
        );
      })}
    </>
  );
}

function TreeNodeItem({
  node,
  depth,
  isExpanded,
  expandedIds,
  autoExpand,
  onToggle,
  storageReady,
  busyAction,
  onSubmitUrl,
}: {
  node: SitemapTreeNode;
  depth: number;
  isExpanded: boolean;
  expandedIds: ReadonlySet<string>;
  autoExpand: boolean;
  onToggle: (id: string) => void;
  storageReady: boolean;
  busyAction: string | null;
  onSubmitUrl: (url: string) => void;
}) {
  const hasChildren = node.children.length > 0;
  const item = node.item;
  const indexingDisplay = item ? getIndexingDisplay(item) : null;
  const indexNowDisplay = item ? getIndexNowDisplay(item) : null;
  const isRowPending = item ? isSitemapItemIndexNowPending(item) : false;
  const canSubmitRow = Boolean(item && item.syncState !== "extra" && storageReady);
  const rowActionKey = item ? `url:${item.url}` : "";

  const indentClass = depth === 0
    ? "pl-2 sm:pl-3"
    : depth === 1
      ? "pl-6 sm:pl-9"
      : "pl-10 sm:pl-14";

  const folderIssueSummary = hasChildren && !isExpanded
    ? [
        node.stats.mismatchCount > 0 ? `불일치 ${node.stats.mismatchCount}` : null,
        node.stats.unindexedCount > 0 ? `미색인 ${node.stats.unindexedCount}` : null,
        node.stats.indexNowPendingCount > 0 ? `미제출 ${node.stats.indexNowPendingCount}` : null,
      ].filter(Boolean).join(" · ")
    : "";

  return (
    <li className="relative">
      <div
        className={`group grid grid-cols-1 gap-2 py-2.5 pr-3 transition-colors hover:bg-slate-50/80 md:grid-cols-[minmax(0,1fr)_92px_118px_124px_92px] md:items-center md:gap-3 ${indentClass} ${
          hasChildren && depth === 0 ? "bg-slate-50/40" : ""
        }`}
      >
        <div className="flex min-w-0 items-start gap-1.5">
          {depth > 0 && (
            <span
              aria-hidden="true"
              className="mt-2.5 hidden h-px w-2.5 shrink-0 bg-slate-300 sm:block"
            />
          )}

          {hasChildren ? (
            <button
              type="button"
              aria-expanded={isExpanded}
              aria-label={`${node.label} ${isExpanded ? "접기" : "펼치기"}`}
              onClick={() => onToggle(node.id)}
              className="-ml-1 inline-flex min-h-11 min-w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-700 md:min-h-8 md:min-w-7"
            >
              {isExpanded ? (
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          ) : (
            <span aria-hidden="true" className="inline-block w-7 shrink-0" />
          )}

          <div className="min-w-0 flex-1 py-0.5">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              {item ? (
                <a
                  href={item.url}
                  target="_blank"
                  rel="noreferrer"
                  className={`min-w-0 break-words text-sm hover:text-blue-700 hover:underline ${
                    hasChildren ? "font-semibold text-slate-900" : "font-medium text-slate-800"
                  }`}
                >
                  {node.label}
                  <span className="sr-only"> (새 창)</span>
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => onToggle(node.id)}
                  className="text-left text-sm font-semibold text-slate-900 hover:text-blue-700"
                >
                  {node.label}
                </button>
              )}

              {hasChildren && (
                <span className="text-xs tabular-nums text-slate-500">
                  {node.stats.descendantCount.toLocaleString("ko-KR")}개
                </span>
              )}

              {item?.syncState === "missing" && (
                <span className="text-xs font-semibold text-amber-700">사이트맵 누락</span>
              )}
              {item?.syncState === "extra" && (
                <span className="text-xs font-semibold text-red-700">사이트맵 초과</span>
              )}

              {folderIssueSummary && (
                <span className="text-xs font-medium text-amber-700">{folderIssueSummary}</span>
              )}
            </div>

            {node.path && (
              <p className="mt-0.5 break-all font-mono text-[11px] text-slate-500">
                {node.path}
              </p>
            )}

            {item && indexingDisplay && indexNowDisplay && (
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs md:hidden">
                <span className="tabular-nums text-slate-500">
                  lastmod {formatLastMod(item.lastModified)}
                </span>
                <span className={`inline-flex items-center gap-1.5 ${indexingDisplay.textClass}`}>
                  <span className={`h-1.5 w-1.5 rounded-full ${indexingDisplay.dotClass}`} aria-hidden="true" />
                  {indexingDisplay.label}
                </span>
                <span className={`inline-flex items-center gap-1.5 ${indexNowDisplay.textClass}`}>
                  {indexNowDisplay.dotClass && (
                    <span className={`h-1.5 w-1.5 rounded-full ${indexNowDisplay.dotClass}`} aria-hidden="true" />
                  )}
                  {indexNowDisplay.label}
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="hidden text-xs tabular-nums text-slate-500 md:block">
          {item ? formatLastMod(item.lastModified) : "—"}
        </div>

        <div className="hidden text-xs md:block" title={indexingDisplay?.title}>
          {indexingDisplay ? (
            <span className={`inline-flex items-center gap-1.5 ${indexingDisplay.textClass}`}>
              <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${indexingDisplay.dotClass}`} aria-hidden="true" />
              <span className="truncate">{indexingDisplay.label}</span>
            </span>
          ) : (
            <span className="text-slate-300">—</span>
          )}
        </div>

        <div className="hidden text-xs md:block" title={indexNowDisplay?.title}>
          {indexNowDisplay ? (
            <span className={`inline-flex items-center gap-1.5 ${indexNowDisplay.textClass}`}>
              {indexNowDisplay.dotClass && (
                <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${indexNowDisplay.dotClass}`} aria-hidden="true" />
              )}
              <span className="truncate">{indexNowDisplay.label}</span>
            </span>
          ) : (
            <span className="text-slate-300">—</span>
          )}
        </div>

        <div className="flex items-center justify-end gap-1 pl-8 md:pl-0">
          {item?.indexing?.status === "unknown" && (
            <InspectionOpenButton url={item.url} savedLink={item.indexing.inspectionResultLink} />
          )}
          {canSubmitRow && item && (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => onSubmitUrl(item.url)}
              className={
                isRowPending
                  ? "inline-flex min-h-11 items-center rounded-lg bg-blue-50 px-2.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:opacity-50 md:min-h-8"
                  : "inline-flex min-h-11 items-center rounded-lg px-2 text-xs font-medium text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:opacity-50 md:min-h-8 md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100"
              }
            >
              {busyAction === rowActionKey
                ? "제출 중…"
                : isRowPending
                  ? "IndexNow 제출"
                  : "재제출"}
            </button>
          )}
        </div>
      </div>

      {hasChildren && isExpanded && (
        <ul className="divide-y divide-slate-100 border-t border-slate-100">
          <SitemapTreeBranch
            nodes={node.children}
            depth={depth + 1}
            expandedIds={expandedIds}
            autoExpand={autoExpand}
            onToggle={onToggle}
            storageReady={storageReady}
            busyAction={busyAction}
            onSubmitUrl={onSubmitUrl}
          />
        </ul>
      )}
    </li>
  );
}

export function SitemapStatusTab() {
  const [quickFilter, setQuickFilter] = useState<SitemapQuickFilter>("all");
  const [query, setQuery] = useState("");
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set(DEFAULT_EXPANDED_IDS));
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
      unindexed: items.filter(isSitemapItemUnindexed).length,
      indexnow_pending: items.filter(isSitemapItemIndexNowPending).length,
    };
  }, [data?.items]);

  const fullTree = useMemo(() => buildSitemapTree(data?.items ?? []), [data?.items]);
  const allExpandableIds = useMemo(() => collectExpandableNodeIds(fullTree), [fullTree]);

  const isFiltering = quickFilter !== "all" || query.trim().length > 0;
  const filteredTree = useMemo(
    () => filterSitemapTree(fullTree, quickFilter, query),
    [fullTree, quickFilter, query],
  );

  const allExpanded = allExpandableIds.length > 0 && allExpandableIds.every((id) => expandedIds.has(id));

  const missingItems = useMemo(
    () => (data?.items ?? []).filter((item) => item.syncState === "missing"),
    [data?.items],
  );
  const extraItems = useMemo(
    () => (data?.items ?? []).filter((item) => item.syncState === "extra"),
    [data?.items],
  );

  const handleToggleNode = (id: string) => {
    setExpandedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleToggleExpandAll = () => {
    if (allExpanded) {
      setExpandedIds(new Set(DEFAULT_EXPANDED_IDS));
    } else {
      setExpandedIds(new Set(allExpandableIds));
    }
  };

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
  const syncDisplay = data ? SYNC_STATUS_DISPLAY[data.sync.status] : null;
  const gscDisplay = data ? GSC_STATUS_DISPLAY[data.gscSitemap.status] : null;
  const indexingAttentionCount = data ? data.indexingSummary.attention + data.indexingSummary.failed : 0;

  return (
    <div className="space-y-5">
      <ApiSourceBadge sources={["searchConsole"]} />

      {error && <AdminErrorState message={error} onRetry={refetch} />}
      {loading && <AdminLoadingSkeleton variant="metrics" />}

      {!loading && !error && data && syncDisplay && gscDisplay && (
        <>
          <AdminSurface tone="white" className="space-y-4 rounded-2xl p-4 sm:p-5">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <h1 className="text-xl font-bold text-slate-900">사이트맵 점검</h1>
                  <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${syncDisplay.textClass}`}>
                    <span className={`h-2 w-2 rounded-full ${syncDisplay.dotClass}`} aria-hidden="true" />
                    {syncDisplay.label}
                  </span>
                </div>
                <p className="mt-1 break-all text-xs text-slate-500">
                  {data.sitemapUrl} · 확인{" "}
                  <time dateTime={data.checkedAt}>{formatFullKST(data.checkedAt)}</time>
                  {data.liveFetch.ok && ` · 최신 lastmod ${formatLastMod(data.sync.latestLastModified)}`}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <AdminActionButton
                  type="button"
                  tone="dark"
                  disabled={busyAction !== null}
                  onClick={handleRevalidateSitemap}
                  className="text-xs sm:text-sm"
                >
                  <RefreshCw className={`h-4 w-4 ${busyAction === "revalidate" ? "animate-spin" : ""}`} aria-hidden="true" />
                  {busyAction === "revalidate" ? "갱신 중…" : "사이트맵 캐시 갱신"}
                </AdminActionButton>

                <AdminActionButton
                  type="button"
                  tone="primary"
                  disabled={busyAction !== null || !data.indexNowSummary.storageReady || pendingSubmitCount === 0}
                  onClick={() => handleIndexNowSubmit("missing", { mode: "missing" })}
                  className="text-xs sm:text-sm"
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                  {busyAction === "missing"
                    ? "제출 중…"
                    : `미제출 URL IndexNow 제출 (${pendingSubmitCount}개)`}
                </AdminActionButton>

                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => setConfirmAllSubmit((current) => !current)}
                  className="inline-flex min-h-11 items-center rounded-xl px-3 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:opacity-50"
                >
                  전체 재제출
                </button>

                <button
                  type="button"
                  disabled={busyAction !== null || isValidating}
                  onClick={refetch}
                  className="inline-flex min-h-11 items-center rounded-xl px-2.5 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:opacity-50"
                >
                  {isValidating ? "확인 중…" : "다시 확인"}
                </button>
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
              <p role="status" className="border-l-2 border-blue-500 bg-blue-50/60 px-3 py-2 text-xs text-blue-900">
                개발 서버에서는 자동 IndexNow 제출이 비활성화됩니다. 수동 제출은 운영 도메인(www.born2smile.co.kr) 기준으로 전송되며 운영 기록에 반영됩니다.
              </p>
            )}

            {/* Compact 4-column KPI strip (no pills, no heavy nested cards) */}
            <dl className="grid grid-cols-2 divide-y divide-slate-200 border-y border-slate-200 md:grid-cols-4 md:divide-x md:divide-y-0">
              <div className="py-3 pr-3 md:px-3 md:first:pl-0">
                <dt className="text-xs font-medium text-slate-500">정합성</dt>
                <dd className="mt-1 text-base font-bold tabular-nums text-slate-900">
                  {data.sync.liveCount.toLocaleString("ko-KR")}
                  <span className="text-xs font-normal text-slate-500">
                    {" "}/ 기준 {data.sync.expectedCount.toLocaleString("ko-KR")}
                  </span>
                </dd>
                <p className={`mt-0.5 text-xs ${data.sync.missingCount + data.sync.extraCount > 0 ? "font-medium text-amber-700" : "text-slate-500"}`}>
                  누락 {data.sync.missingCount} · 초과 {data.sync.extraCount}
                </p>
              </div>

              <div className="py-3 pl-3 md:px-3">
                <dt className="text-xs font-medium text-slate-500">Search Console</dt>
                <dd className="mt-1 flex items-center gap-1.5 text-base font-bold tabular-nums text-slate-900">
                  <span className={`h-2 w-2 rounded-full ${gscDisplay.dotClass}`} aria-hidden="true" />
                  <span>
                    {data.gscSitemap.submittedUrlCount == null
                      ? gscDisplay.label
                      : `제출 ${data.gscSitemap.submittedUrlCount.toLocaleString("ko-KR")}개`}
                  </span>
                </dd>
                <p className="mt-0.5 text-xs text-slate-500">
                  다운로드 {formatCompactMonthDay(data.gscSitemap.lastDownloaded)} · 오류 {data.gscSitemap.errors}
                </p>
              </div>

              <div className="py-3 pr-3 md:px-3">
                <dt className="text-xs font-medium text-slate-500">Google 색인</dt>
                <dd className="mt-1 text-base font-bold tabular-nums text-slate-900">
                  {data.indexingSummary.available
                    ? `${data.indexingSummary.indexed.toLocaleString("ko-KR")}개 색인`
                    : "미수집"}
                </dd>
                <p className={`mt-0.5 text-xs ${indexingAttentionCount > 0 ? "font-medium text-amber-700" : "text-slate-500"}`}>
                  {data.indexingSummary.available
                    ? `확인 필요 ${indexingAttentionCount} · 대기 ${data.indexingSummary.unchecked}`
                    : "색인 모니터 데이터 없음"}
                </p>
              </div>

              <div className="py-3 pl-3 md:pl-3 md:pr-0">
                <dt className="text-xs font-medium text-slate-500">IndexNow</dt>
                <dd className={`mt-1 text-base font-bold tabular-nums ${pendingSubmitCount > 0 ? "text-amber-700" : "text-slate-900"}`}>
                  {data.indexNowSummary.storageReady
                    ? pendingSubmitCount > 0
                      ? `미제출 ${pendingSubmitCount}개`
                      : "모두 접수됨"
                    : "기록 미적용"}
                </dd>
                <p className="mt-0.5 text-xs text-slate-500">
                  {data.indexNowSummary.latestAccepted
                    ? `최근 ${formatCompactMonthDay(data.indexNowSummary.latestAccepted.ran_at)} · ${INDEXNOW_SOURCE[data.indexNowSummary.latestAccepted.source]}`
                    : "접수 이력 없음"}
                </p>
              </div>
            </dl>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500">
              <a href="/sitemap.xml" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-blue-700 hover:underline">
                /sitemap.xml <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
              <a href="/robots.txt" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-blue-700 hover:underline">
                /robots.txt <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
              <a href="https://search.google.com/search-console/sitemaps" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:text-blue-700 hover:underline">
                Google Search Console <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
              <a href="https://searchadvisor.naver.com/" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:text-blue-700 hover:underline">
                네이버 서치어드바이저 <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            </div>
          </AdminSurface>

          {(!data.liveFetch.ok || missingItems.length > 0 || extraItems.length > 0) && (
            <AdminSurface tone="white" className="rounded-2xl border-amber-200 bg-amber-50/70 p-4 sm:p-5">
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
                  <ul className="mt-2 list-disc space-y-1 pl-5 font-mono text-xs text-amber-950">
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
                  <ul className="mt-2 list-disc space-y-1 pl-5 font-mono text-xs text-amber-950">
                    {extraItems.map((item) => (
                      <li key={item.url} className="break-all">{item.path}</li>
                    ))}
                  </ul>
                </details>
              )}
            </AdminSurface>
          )}

          <AdminSurface tone="white" className="overflow-hidden rounded-2xl">
            <div className="flex flex-col gap-3 border-b border-slate-200 px-4 pt-3 pb-3 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
              <div role="group" aria-label="사이트맵 상태 필터" className="-mb-3 flex flex-wrap gap-1 border-b border-transparent lg:mb-0">
                {([
                  { id: "all", label: "전체", count: counts.all },
                  { id: "mismatch", label: "불일치", count: counts.mismatch },
                  { id: "unindexed", label: "미색인·확인 필요", count: counts.unindexed },
                  { id: "indexnow_pending", label: "IndexNow 미제출", count: counts.indexnow_pending },
                ] as const).map((option) => {
                  const active = quickFilter === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setQuickFilter(option.id)}
                      className={`inline-flex min-h-11 items-center gap-1.5 border-b-2 px-2.5 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
                        active
                          ? "border-slate-900 font-semibold text-slate-900"
                          : "border-transparent font-medium text-slate-500 hover:text-slate-800"
                      }`}
                    >
                      <span>{option.label}</span>
                      <span
                        className={`text-xs tabular-nums ${
                          active
                            ? "text-slate-900"
                            : option.id !== "all" && option.count > 0
                              ? "font-semibold text-amber-700"
                              : "text-slate-400"
                        }`}
                      >
                        {option.count.toLocaleString("ko-KR")}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 lg:pt-0">
                <label className="relative block min-w-0 flex-1 sm:w-64 sm:flex-none">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                  <span className="sr-only">사이트맵 URL 검색</span>
                  <input
                    type="search"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="제목 또는 경로 검색"
                    className="min-h-11 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none focus:border-[var(--color-primary)] md:min-h-9"
                  />
                </label>

                {!isFiltering && allExpandableIds.length > 0 && (
                  <button
                    type="button"
                    onClick={handleToggleExpandAll}
                    className="inline-flex min-h-11 items-center rounded-xl border border-slate-200 px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 md:min-h-9"
                  >
                    {allExpanded ? "기본 접기" : "모두 펼치기"}
                  </button>
                )}

                {isFiltering && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuickFilter("all");
                      setQuery("");
                    }}
                    className="inline-flex min-h-11 items-center rounded-xl border border-slate-200 px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 md:min-h-9"
                  >
                    초기화
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/60 px-4 py-2 text-xs text-slate-500 sm:px-5">
              <p role="status">
                {filteredTree.matchedCount.toLocaleString("ko-KR")}개 URL 표시
              </p>
              <span className="hidden md:inline">
                {isFiltering ? "일치 항목 자동 펼침" : "카테고리를 눌러 하위 페이지 확인"}
              </span>
            </div>

            {filteredTree.nodes.length === 0 ? (
              <div className="px-4 py-12 text-center text-sm text-slate-500">
                조건에 맞는 사이트맵 URL이 없습니다.
              </div>
            ) : (
              <div>
                <div
                  aria-hidden="true"
                  className="hidden border-b border-slate-200 bg-slate-50/40 py-2 pl-10 pr-3 text-[11px] font-semibold tracking-wide text-slate-500 md:grid md:grid-cols-[minmax(0,1fr)_92px_118px_124px_92px] md:gap-3"
                >
                  <span>구조 / 페이지</span>
                  <span>lastmod</span>
                  <span>Google 색인</span>
                  <span>IndexNow</span>
                  <span className="text-right">작업</span>
                </div>
                <ul className="divide-y divide-slate-200" aria-label="사이트맵 구조 트리">
                  <SitemapTreeBranch
                    nodes={filteredTree.nodes}
                    depth={0}
                    expandedIds={expandedIds}
                    autoExpand={isFiltering}
                    onToggle={handleToggleNode}
                    storageReady={data.indexNowSummary.storageReady}
                    busyAction={busyAction}
                    onSubmitUrl={(url) => handleIndexNowSubmit(`url:${url}`, { mode: "urls", urls: [url] })}
                  />
                </ul>
              </div>
            )}
          </AdminSurface>

          <AdminSurface tone="white" className="rounded-2xl px-4 py-3 sm:px-5">
            <details>
              <summary className="cursor-pointer text-xs font-semibold text-slate-700">
                robots.txt 설정 요약
              </summary>
              <div className="mt-2.5 space-y-1.5 text-xs text-slate-600">
                <p className="break-all">
                  <span className="font-semibold text-slate-800">Sitemap 선언:</span> {data.robots.sitemapUrl}
                </p>
                <p>
                  <span className="font-semibold text-slate-800">크롤링 제외(Disallow):</span>{" "}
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

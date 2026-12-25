"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Clock3, ShieldAlert } from "lucide-react";
import { AdminSurface } from "@/components/admin/AdminChrome";
import { AdminErrorState } from "./AdminErrorState";
import { AdminLoadingSkeleton } from "./AdminLoadingSkeleton";
import { ApiSourceBadge } from "./insight/ApiSourceBadge";
import { fetchAdminResponse, useAdminApi } from "./useAdminApi";
import { formatDateTimeKST } from "@/lib/date";
import type {
  IndexingMonitorData,
  IndexMonitorStatus,
  IndexStatusItem,
} from "@/lib/admin-indexing-monitor";


const GROUPS = [
  { id: "indexed", label: "색인됨", icon: CheckCircle2, color: "bg-emerald-50 text-emerald-900" },
  { id: "attention", label: "확인 필요", icon: ShieldAlert, color: "bg-amber-50 text-amber-900" },
  { id: "unchecked", label: "검사 대기", icon: Clock3, color: "bg-slate-100 text-slate-900" },
  { id: "failed", label: "검사 실패", icon: AlertTriangle, color: "bg-red-50 text-red-900" },
] as const;

type StatusGroup = typeof GROUPS[number]["id"];

const WATCH_LABELS = {
  discovered: "발견됨",
  "crawled-not-indexed": "크롤링 후 미색인",
} as const;

function SitemapDifferenceList({ label, urls }: { label: string; urls: string[] }) {
  if (urls.length === 0) return null;

  return (
    <details>
      <summary className="flex min-h-11 cursor-pointer items-center rounded py-2 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 md:min-h-9">{label} · {urls.length}개</summary>
      <ul className="list-disc space-y-1 pl-4">
        {urls.map((url) => <li key={url} className="break-all">{url}</li>)}
      </ul>
    </details>
  );
}

function effectiveStatus(item: IndexStatusItem): IndexMonitorStatus {
  return item.error ? "failed" : item.status;
}

function IndexReason({ item }: { item: IndexStatusItem }) {
  return <p className="break-words leading-5">{item.error || item.coverageState || "—"}</p>;
}

function formatRunStatus(status: string): string {
  if (status === "completed") return "완료";
  if (status === "completed_with_errors") return "일부 실패";
  if (status === "failed") return "실패";
  if (status === "running") return "진행 중";
  return status;
}

function getStatusGroup(item: IndexStatusItem): StatusGroup {
  const status = effectiveStatus(item);
  if (status === "failed") return "failed";
  if (item.canonicalMismatch || (item.richResultsErrorCount ?? 0) > 0) return "attention";
  if (status === "indexed" || status === "unchecked") return status;
  return "attention";
}

const inspectionActionClassName = "inline-flex min-h-11 items-center rounded-md bg-blue-700 px-3 text-xs font-semibold text-white hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 md:min-h-8";

function SearchConsoleInspectionButton({ url, savedLink }: { url: string; savedLink?: string | null }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function openInspection() {
    setError(null);
    const inspectionTab = window.open("about:blank", "_blank");
    if (!inspectionTab) {
      setError("새 탭이 차단되었습니다. 팝업을 허용한 뒤 다시 시도하세요.");
      return;
    }
    inspectionTab.opener = null;
    setLoading(true);
    try {
      const params = new URLSearchParams({ inspect: url });
      const response = await fetchAdminResponse(`/api/admin/indexing-status?${params}`);
      const { data } = await response.json() as { data: { link: string } };
      inspectionTab.location.replace(data.link);
    } catch (cause) {
      inspectionTab.close();
      setError(cause instanceof Error ? cause.message : "검사 링크를 열지 못했습니다.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <div className="col-start-2 row-span-2 row-start-1 self-center justify-self-end text-right">
        {savedLink ? (
          <a href={savedLink} target="_blank" rel="noopener noreferrer" className={inspectionActionClassName}>검사요청</a>
        ) : (
          <button type="button" disabled={loading} onClick={openInspection} className={`${inspectionActionClassName} disabled:opacity-60`}>
            {loading ? "불러오는 중" : "검사요청"}
          </button>
        )}
      </div>
      {error && <p role="alert" className="col-span-2 mt-1 text-xs text-red-800">{error}</p>}
    </>
  );
}

function IndexRows({ items, showReason = false, showLastCrawl = false }: { items: IndexStatusItem[]; showReason?: boolean; showLastCrawl?: boolean }) {
  return (
    <ul className="mt-2 divide-y divide-slate-200 rounded-xl border border-slate-200" aria-label="색인 URL 요약">
      {items.map((item) => {
        const richResultsIssues = item.richResultsIssues ?? [];
        const richResultsErrorCount = item.richResultsErrorCount ?? 0;
        const showInspectButton = effectiveStatus(item) === "unknown" || richResultsErrorCount > 0;
        return (
          <li key={item.url} className={`grid gap-1 px-3 py-2 md:gap-x-4 ${showInspectButton ? "grid-cols-[minmax(0,1fr)_auto] gap-x-2" : "md:grid-cols-[minmax(0,1fr)_auto]"}`}>
            <div className="min-w-0 text-sm">
              <a href={item.url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center break-all py-1.5 font-semibold text-blue-800 underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 sm:inline sm:min-h-0 sm:py-0">
                {item.path}<span className="sr-only"> (새 창)</span>
              </a>
              {item.canonicalMismatch && (
                <p className="mt-0.5 break-all text-xs text-red-800">
                  Google 대표 URL 불일치{item.googleCanonical && ` · ${item.googleCanonical}`}
                </p>
              )}
              {richResultsIssues.length > 0 && (
                <ul className="mt-1 space-y-0.5" aria-label="구조화 데이터 문제">
                  {richResultsIssues.map((issue) => (
                    <li key={`${issue.type}-${issue.severity}-${issue.message}`} className="flex flex-wrap items-baseline gap-1.5 text-xs">
                      <span
                        className={`inline-flex shrink-0 items-center rounded px-1.5 py-0.5 text-[11px] font-semibold ${
                          issue.severity === "ERROR"
                            ? "bg-red-100 text-red-800"
                            : "bg-amber-100 text-amber-900"
                        }`}
                      >
                        {issue.severity === "ERROR" ? "구조화 오류" : "구조화 경고"} · {issue.type}
                      </span>
                      <span className="break-words text-slate-700">{issue.message}</span>
                    </li>
                  ))}
                </ul>
              )}
              {showReason && (item.error || item.coverageState) && (
                <div className="mt-0.5 text-xs text-slate-700"><IndexReason item={item} /></div>
              )}
            </div>
            <div className={`text-xs text-slate-600 ${showInspectButton ? "col-start-1 row-start-2" : ""}`}>
              {showLastCrawl && <p>마지막 크롤링 {formatDateTimeKST(item.lastCrawlTime)}</p>}
              <p>
                검사 시각{" "}
                {item.inspectedAt ? <time dateTime={item.inspectedAt}>{formatDateTimeKST(item.inspectedAt)}</time> : "—"}
              </p>
            </div>
            {showInspectButton && <SearchConsoleInspectionButton url={item.url} savedLink={item.inspectionResultLink} />}
          </li>
        );
      })}
    </ul>
  );
}

function AttentionList({ items }: { items: IndexStatusItem[] }) {
  const causes = items.filter((item) => item.canonicalMismatch || (item.richResultsErrorCount ?? 0) > 0 || effectiveStatus(item) === "excluded");
  const notDiscovered = items.filter((item) => !item.canonicalMismatch && (item.richResultsErrorCount ?? 0) === 0 && effectiveStatus(item) === "unknown");
  const watchGroups = (["discovered", "crawled-not-indexed"] as const)
    .map((status) => ({
      status,
      items: items.filter((item) => !item.canonicalMismatch && (item.richResultsErrorCount ?? 0) === 0 && effectiveStatus(item) === status),
    }))
    .filter((group) => group.items.length > 0);
  const watchCount = watchGroups.reduce((count, group) => count + group.items.length, 0);

  return (
    <div className="mt-4 space-y-5">
      {causes.length > 0 && (
        <section>
          <h3 className="text-sm font-semibold">원인 확인 필요 · {causes.length}개</h3>
          <IndexRows items={causes} showReason />
        </section>
      )}
      {notDiscovered.length > 0 && (
        <section>
          <h3 className="text-sm font-semibold">색인 요청 필요 · 미발견 {notDiscovered.length}개</h3>
          <IndexRows items={notDiscovered} />
        </section>
      )}
      {watchGroups.length > 0 && (
        <section>
          <h3 className="text-sm font-semibold">결과 기다리기 · {watchCount}개</h3>
          {watchGroups.map((group) => (
            <div key={group.status} className="mt-3">
              <h4 className="text-xs font-semibold text-slate-700">{WATCH_LABELS[group.status]} · {group.items.length}개</h4>
              <IndexRows items={group.items} />
            </div>
          ))}
        </section>
      )}
    </div>
  );
}

export function IndexingStatusTab() {
  const [filter, setFilter] = useState<StatusGroup | null>(null);
  const [richResultsOnly, setRichResultsOnly] = useState(false);
  const { data, loading, error, refetch } = useAdminApi<IndexingMonitorData>("/api/admin/indexing-status");

  const groupedItems = useMemo(() => {
    const groups: Record<StatusGroup, IndexStatusItem[]> = {
      indexed: [],
      attention: [],
      unchecked: [],
      failed: [],
    };
    for (const item of data?.items ?? []) {
      if (richResultsOnly && (item.richResultsIssues?.length ?? 0) === 0) continue;
      groups[getStatusGroup(item)].push(item);
    }
    return groups;
  }, [data?.items, richResultsOnly]);

  const visibleGroups = GROUPS.filter(({ id }) => filter === null || filter === id)
    .map((group) => ({
      ...group,
      items: groupedItems[group.id],
    }))
    .filter(({ items }) => items.length > 0);
  const visibleCount = visibleGroups.reduce((count, { items }) => count + items.length, 0);

  return (
    <div className="space-y-4 sm:space-y-5">
      <ApiSourceBadge sources={["searchConsole"]} />

      {error && <AdminErrorState message={error} onRetry={refetch} />}
      {loading && <AdminLoadingSkeleton variant="metrics" />}

      {!loading && !error && data && (
        <>
          <AdminSurface tone="white" className="rounded-2xl p-4 sm:p-6">
            <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
              <div className="min-w-0">
                <h1 className="text-xl font-bold break-keep text-[var(--foreground)]">색인 현황</h1>
                <p className="mt-1 text-sm text-slate-600">관리 대상 URL <span className="tabular-nums">{data.items.length.toLocaleString("ko-KR")}</span>개</p>
                {(data.summary.richResultsErrors > 0 || data.summary.richResultsWarnings > 0) && (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      aria-pressed={richResultsOnly}
                      onClick={() => setRichResultsOnly((current) => !current)}
                      className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
                        richResultsOnly
                          ? "border-slate-700 bg-slate-800 text-white"
                          : data.summary.richResultsErrors > 0
                            ? "border-red-200 bg-red-50 text-red-900 hover:border-red-400"
                            : "border-amber-200 bg-amber-50 text-amber-900 hover:border-amber-400"
                      }`}
                    >
                      <span>구조화 데이터</span>
                      {data.summary.richResultsErrors > 0 && (
                        <span className="tabular-nums">오류 {data.summary.richResultsErrors}건</span>
                      )}
                      {data.summary.richResultsWarnings > 0 && (
                        <span className="tabular-nums">경고 {data.summary.richResultsWarnings}건</span>
                      )}
                    </button>
                  </div>
                )}
                {data.lastRun && (
                  <div className="mt-1.5 text-xs text-[var(--muted-light)]">
                    <p>
                      최근 작업 {formatRunStatus(data.lastRun.status)}
                      {" · "}성공 {data.lastRun.succeeded}개
                      {data.lastRun.failed > 0 ? ` / 실패 ${data.lastRun.failed}개` : ""}
                      {data.lastRun.completedAt ? ` · ${formatDateTimeKST(data.lastRun.completedAt)}` : ""}
                    </p>
                    {data.lastRun.error && <p className="mt-1 text-red-600">{data.lastRun.error}</p>}
                  </div>
                )}
                <details className="mt-1 text-xs text-slate-600"><summary className="inline-flex min-h-11 cursor-pointer items-center rounded py-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 md:min-h-8">검사 방식</summary><p className="pb-1">신규·문제 URL 우선 · 하루 50~200개 검사 · 30일 순환 목표</p></details>
                {data.sitemapHold && (
                  <div className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
                    <div role="status">
                      <p className="font-semibold">사이트맵 목록 동기화 보류</p>
                      <p className="break-keep">
                        {data.sitemapHold.reason === "url_mismatch"
                          ? `공개 사이트맵과 기준 목록의 차이 ${data.sitemapHold.differences ?? 0}개 확인 후 동기화 보류`
                          : data.sitemapHold.reason === "sitemap_unavailable"
                            ? "공개 사이트맵을 읽을 수 없습니다."
                            : "기준 URL 목록을 확인할 수 없습니다."}
                        {data.sitemapHold.since ? ` · ${formatDateTimeKST(data.sitemapHold.since)}부터` : ""}
                      </p>
                      <p className="break-keep">
                        {data.summary.total > 0
                          ? "마지막으로 확인한 URL 목록을 사용합니다."
                          : "확인된 URL 목록이 없어 검사를 보류했습니다."}
                      </p>
                    </div>
                    {data.sitemapHold.currentDifferences && (
                      <div className="mt-2 border-t border-amber-200 pt-2">
                        <p className="font-semibold">현재 사이트맵 대조 결과</p>
                        <SitemapDifferenceList label="사이트맵에 누락된 URL" urls={data.sitemapHold.currentDifferences.missing} />
                        <SitemapDifferenceList label="사이트맵에만 있는 URL" urls={data.sitemapHold.currentDifferences.extra} />
                      </div>
                    )}
                    {data.sitemapHold.currentDifferences === null && (
                      <p className="mt-2">현재 사이트맵의 차이 목록을 확인할 수 없습니다.</p>
                    )}
                  </div>
                )}
              </div>

              <div role="group" aria-label="색인 상태 필터" className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:min-w-[460px]">
                {GROUPS.map(({ id, label, icon: Icon, color }) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={filter === id}
                    aria-controls="indexing-results"
                    onClick={() => setFilter((current) => current === id ? null : id)}
                    className={`min-h-11 min-w-0 rounded-xl border-2 p-2.5 text-center hover:border-slate-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 sm:p-3 ${color} ${filter === id ? "border-slate-700" : "border-transparent"}`}
                  >
                    <Icon className="mx-auto size-4" aria-hidden="true" />
                    <span className="mt-1 block text-xs font-medium">{label}</span>
                    <span className="block whitespace-nowrap text-lg font-bold tabular-nums">
                      {groupedItems[id].length.toLocaleString("ko-KR")}<span className="text-xs font-medium">개</span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </AdminSurface>

          <AdminSurface tone="white" className="rounded-2xl p-4 sm:p-6">
            <div id="indexing-results">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p role="status" className="text-sm tabular-nums text-slate-600">{visibleCount}개 표시</p>
                {(filter || richResultsOnly) && (
                  <button
                    type="button"
                    onClick={() => {
                      setFilter(null);
                      setRichResultsOnly(false);
                    }}
                    className="min-h-11 rounded-lg border border-slate-300 px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 md:min-h-9"
                  >
                    필터 해제
                  </button>
                )}
              </div>
              <div className="mt-4 space-y-5">
                {visibleGroups.map(({ id, label, items, color }) =>
                  id === "indexed" && filter === null ? (
                    <details key={id}>
                      <summary className={`flex min-h-11 cursor-pointer items-center rounded-lg px-3 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${color}`}>
                        {label} · {items.length}개
                      </summary>
                      <IndexRows items={items} showLastCrawl />
                    </details>
                  ) : (
                    <section key={id} aria-labelledby={`indexing-group-${id}`}>
                      <h2 id={`indexing-group-${id}`} className={`rounded-lg px-3 py-2 text-sm font-semibold ${color}`}>
                        {label} · {items.length}개
                      </h2>
                      {id === "attention" ? <AttentionList items={items} /> : (
                        <IndexRows items={items} showReason={id === "failed"} showLastCrawl />
                      )}
                    </section>
                  )
                )}
              </div>
              {visibleCount === 0 && <div className="py-8 text-center text-sm text-slate-700">
                <p>조건에 맞는 URL이 없습니다.</p>
                {(filter || richResultsOnly) && (
                  <button
                    type="button"
                    onClick={() => {
                      setFilter(null);
                      setRichResultsOnly(false);
                    }}
                    className="mt-3 min-h-11 rounded-lg border border-slate-300 px-3 font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                  >
                    전체 URL 보기
                  </button>
                )}
              </div>}
            </div>
          </AdminSurface>
        </>
      )}
    </div>
  );
}

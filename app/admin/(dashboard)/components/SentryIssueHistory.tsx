"use client";

import { useState } from "react";
import { Check, ChevronDown, ExternalLink } from "lucide-react";
import { AdminActionLink } from "@/components/admin/AdminChrome";
import { AdminRefreshButton } from "./shared";
import { AdminLoadingSkeleton } from "./AdminLoadingSkeleton";
import {
  SENTRY_ISSUE_HISTORY_PATH,
  SENTRY_ISSUE_PREVIEW_LIMIT,
  type SentryIssueLevel,
  type SentryIssuesData,
} from "@/lib/admin-sentry-issues";
import { formatDateTimeKST } from "@/lib/date";
import { AdminErrorState } from "./AdminErrorState";
import { useAdminApi } from "./useAdminApi";

const RECENT_24H_MS = 24 * 60 * 60 * 1000;

const TIME_WITH_SECONDS_KST = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

const LEVEL_META: Record<SentryIssueLevel, { label: string; badgeClass: string }> = {
  fatal: { label: "치명적", badgeClass: "border-rose-300 bg-rose-100 text-rose-900" },
  error: { label: "오류", badgeClass: "border-rose-200 bg-rose-50 text-rose-800" },
  warning: { label: "경고", badgeClass: "border-amber-200 bg-amber-50 text-amber-900" },
  info: { label: "정보", badgeClass: "border-slate-200 bg-slate-100 text-slate-700" },
  debug: { label: "디버그", badgeClass: "border-slate-200 bg-slate-100 text-slate-600" },
  unknown: { label: "기타", badgeClass: "border-slate-200 bg-slate-100 text-slate-700" },
};

function pageHref(cursor: string) {
  return `${SENTRY_ISSUE_HISTORY_PATH}?${new URLSearchParams({ cursor })}`;
}

export function SentryIssueHistory({
  cursor,
  initialData,
}: {
  cursor?: string;
  initialData?: SentryIssuesData;
}) {
  const params = new URLSearchParams({ view: "history" });
  if (cursor !== undefined) params.set("cursor", cursor);
  const { data, error, loading, isValidating, updatedAt, refetch } =
    useAdminApi<SentryIssuesData>(`/api/admin/sentry-issues?${params}`, true, initialData);
  const [expandedCursor, setExpandedCursor] = useState<string | null>(null);
  const [renderedAt] = useState(() => Date.now());

  const currentCursorKey = cursor ?? "";
  const showAll = expandedCursor === currentCursorKey;
  const configuredData = !error && data?.configured ? data : null;
  const items = configuredData?.items ?? [];
  const hasMorePreview = items.length > SENTRY_ISSUE_PREVIEW_LIMIT && !showAll;
  const visibleItems = hasMorePreview ? items.slice(0, SENTRY_ISSUE_PREVIEW_LIMIT) : items;
  const hiddenCount = items.length - visibleItems.length;
  const isHealthyEmpty = Boolean(configuredData && items.length === 0 && cursor === undefined);
  const dashboardHref = configuredData?.dashboardUrl ?? "https://sentry.io/";

  const recent24hCount = items.filter((issue) => {
    const lastSeenMs = Date.parse(issue.lastSeen);
    return Number.isFinite(lastSeenMs) && renderedAt - lastSeenMs <= RECENT_24H_MS;
  }).length;
  const totalUnresolved = configuredData?.unresolvedCount ?? items.length;
  const hasMoreIndicator =
    configuredData?.unresolvedCount == null && configuredData?.nextCursor ? "+" : "";
  const recent24hHasMore = Boolean(
    configuredData &&
    recent24hCount > 0 &&
    recent24hCount === items.length &&
    (configuredData.nextCursor || totalUnresolved > items.length),
  );
  const recent24hIndicator = recent24hHasMore ? "+" : "";

  const surfaceToneClass = error
    ? "border-rose-200 bg-rose-50/30"
    : recent24hCount > 0
      ? "border-rose-200 bg-rose-50/30"
      : items.length > 0
        ? "border-amber-200 bg-amber-50/25"
        : "border-slate-200/80 bg-white";

  const statusDotClass = error
    ? "bg-rose-600"
    : recent24hCount > 0
      ? "bg-rose-600"
      : items.length > 0
        ? "bg-amber-500"
        : isHealthyEmpty
          ? "bg-emerald-500"
          : "bg-slate-300";

  const subtitleText = updatedAt
    ? `마지막 확인 ${TIME_WITH_SECONDS_KST.format(new Date(updatedAt))}`
    : "미해결 운영 오류";

  return (
    <section aria-labelledby="sentry-issues-heading">
      <div className={`space-y-4 rounded-2xl border p-4 text-slate-900 shadow-sm sm:p-6 ${surfaceToneClass}`}>
        <header className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${statusDotClass}`} aria-hidden="true" />
              <h2 id="sentry-issues-heading" className="text-lg font-bold break-keep text-slate-900">
                오류 기록
              </h2>
              {isHealthyEmpty && (
                <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200/80">
                  정상 · 0건
                </span>
              )}
              {configuredData && recent24hCount > 0 && (
                <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-rose-700 ring-1 ring-rose-200">
                  최근 24h {recent24hCount}건{recent24hIndicator}
                </span>
              )}
              {configuredData && items.length > 0 && recent24hCount === 0 && (
                <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-amber-800 ring-1 ring-amber-200">
                  미해결 {totalUnresolved.toLocaleString("ko-KR")}건{hasMoreIndicator}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs leading-5 break-keep text-slate-500 tabular-nums">
              {subtitleText}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <AdminRefreshButton
              isRefreshing={isValidating}
              hasError={Boolean(error)}
              onRefresh={refetch}
              ariaLabel="Sentry 오류 기록 새로고침"
            />
            <a
              href={dashboardHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl px-2.5 py-2 text-sm font-medium break-keep text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            >
              <span>Sentry</span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="sr-only"> 대시보드 (새 탭)</span>
            </a>
          </div>
        </header>

        {loading && !data && <AdminLoadingSkeleton variant="table" />}
        {error && <AdminErrorState message={error} onRetry={refetch} />}
        {!error && data?.configured === false && (
          <p className="text-sm text-slate-600">Sentry 이슈 조회 설정이 필요합니다.</p>
        )}
        {configuredData && (
          <>
            {visibleItems.length > 0 ? (
              <ul aria-label="미해결 이슈" className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white">
                {visibleItems.map((issue) => {
                  const lastSeenMs = Date.parse(issue.lastSeen);
                  const isRecent24h = Number.isFinite(lastSeenMs) && renderedAt - lastSeenMs <= RECENT_24H_MS;
                  const hasDetailTitle = Boolean(issue.title && issue.title !== issue.label);
                  const displayTitle = hasDetailTitle ? issue.title! : issue.label;
                  const isFatal = issue.level === "fatal";
                  const fatalMeta = LEVEL_META.fatal;

                  return (
                    <li
                      key={issue.id}
                      className={`flex min-w-0 items-center justify-between gap-3 px-3.5 py-3 sm:px-4 ${
                        isRecent24h ? "bg-rose-50/25" : "bg-white"
                      }`}
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className={`inline-block h-2 w-2 shrink-0 rounded-full ${
                              isRecent24h ? "bg-rose-500" : "bg-amber-500"
                            }`}
                            aria-hidden="true"
                          />
                          {isFatal && (
                            <span
                              className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[11px] font-semibold ${fatalMeta.badgeClass}`}
                            >
                              {fatalMeta.label}
                            </span>
                          )}
                          <p className="truncate text-sm font-semibold text-slate-900" title={displayTitle}>
                            {displayTitle}
                          </p>
                        </div>
                        <p className="truncate text-xs tabular-nums text-slate-500">
                          {hasDetailTitle && (
                            <>
                              <span>{issue.label}</span>
                              <span aria-hidden="true"> · </span>
                            </>
                          )}
                          {issue.occurrences && (
                            <>
                              <span>{issue.occurrences.count.toLocaleString("ko-KR")}회</span>
                              <span aria-hidden="true"> · </span>
                            </>
                          )}
                          <time dateTime={issue.lastSeen}>{formatDateTimeKST(issue.lastSeen)}</time>
                        </p>
                      </div>
                      <a
                        href={issue.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="-mr-2 inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 sm:-mr-1 sm:min-h-8 sm:min-w-8"
                        aria-label={`Sentry에서 ${issue.shortId} 보기 (새 탭)`}
                        title={`Sentry에서 ${issue.shortId} 보기`}
                      >
                        <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
                      </a>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div role="status" className="flex items-center gap-2.5 rounded-xl bg-slate-50/80 px-3.5 py-3 text-sm text-slate-700">
                {cursor === undefined && (
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                    <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
                  </span>
                )}
                <span>
                  {cursor === undefined ? "미해결 운영 오류가 없습니다." : "이 페이지에 표시할 미해결 운영 오류가 없습니다."}
                </span>
              </div>
            )}

            {hasMorePreview && (
              <button
                type="button"
                onClick={() => setExpandedCursor(currentCursorKey)}
                className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white/90 px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
              >
                <span>나머지 {hiddenCount}건 더 보기</span>
                <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
              </button>
            )}

            {(configuredData.previousCursor || configuredData.nextCursor) && (
              <nav aria-label="오류 기록 페이지 이동" className="flex flex-wrap gap-2">
                {configuredData.previousCursor && (
                  <AdminActionLink tone="dark" href={pageHref(configuredData.previousCursor)}>
                    이전 페이지
                  </AdminActionLink>
                )}
                {configuredData.nextCursor && (
                  <AdminActionLink tone="dark" href={pageHref(configuredData.nextCursor)}>
                    다음 페이지
                  </AdminActionLink>
                )}
              </nav>
            )}
          </>
        )}
        {cursor !== undefined && (error || data?.configured === false || (configuredData && !configuredData.previousCursor)) && (
          <AdminActionLink tone="dark" href={SENTRY_ISSUE_HISTORY_PATH}>첫 페이지</AdminActionLink>
        )}
      </div>
    </section>
  );
}

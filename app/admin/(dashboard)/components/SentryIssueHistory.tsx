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

  const lastCheckedSuffix = updatedAt ? ` · 마지막 확인 ${TIME_WITH_SECONDS_KST.format(new Date(updatedAt))}` : "";

  const subtitleText =
    configuredData && items.length > 0
      ? recent24hCount > 0
        ? `미해결 총 ${totalUnresolved.toLocaleString("ko-KR")}건${hasMoreIndicator} · 최근 24시간 ${recent24hCount}건${recent24hIndicator} · 한국시간${lastCheckedSuffix}`
        : `미해결 총 ${totalUnresolved.toLocaleString("ko-KR")}건${hasMoreIndicator} · 최근 24시간 신규·재발 없음 · 한국시간${lastCheckedSuffix}`
      : `미해결 운영 오류 · 최근 발생순 · 한국시간${lastCheckedSuffix}`;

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
                  const levelMeta = issue.level ? (LEVEL_META[issue.level] ?? null) : null;

                  return (
                    <li
                      key={issue.id}
                      className={`grid min-w-0 gap-2.5 p-3.5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-4 sm:px-4 ${
                        isRecent24h ? "bg-rose-50/25" : "bg-white"
                      }`}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={
                              hasDetailTitle
                                ? "inline-flex shrink-0 items-center whitespace-nowrap rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700"
                                : "break-words text-sm font-semibold text-slate-900"
                            }
                          >
                            {issue.label}
                          </span>
                          {levelMeta && (
                            <span
                              className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[11px] font-semibold ${levelMeta.badgeClass}`}
                            >
                              {levelMeta.label}
                            </span>
                          )}
                          {isRecent24h && (
                            <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-md bg-rose-100/90 px-1.5 py-0.5 text-[11px] font-semibold text-rose-800">
                              최근 24h
                            </span>
                          )}
                        </div>
                        {hasDetailTitle && (
                          <p className="line-clamp-2 break-words text-sm font-semibold leading-snug text-slate-900">
                            {issue.title}
                          </p>
                        )}
                        <dl className="flex flex-wrap items-baseline gap-x-3.5 gap-y-1 text-xs tabular-nums text-slate-500">
                          <div className="flex flex-wrap gap-x-1">
                            <dt>최근 발생</dt>
                            <dd className="font-medium text-slate-700">
                              <time dateTime={issue.lastSeen}>{formatDateTimeKST(issue.lastSeen)}</time>
                            </dd>
                          </div>
                          <div className="flex flex-wrap gap-x-1">
                            <dt>{issue.occurrences?.lifetime ? "이슈 누적 발생" : "발생 횟수"}</dt>
                            <dd className="font-medium text-slate-700">
                              {issue.occurrences ? `${issue.occurrences.count.toLocaleString("ko-KR")}회` : "—"}
                            </dd>
                          </div>
                          {issue.userCount != null && issue.userCount > 0 && (
                            <div className="flex flex-wrap gap-x-1">
                              <dt>영향 사용자</dt>
                              <dd className="font-medium text-slate-700">{issue.userCount.toLocaleString("ko-KR")}명</dd>
                            </div>
                          )}
                          {issue.location && (
                            <div className="flex min-w-0 max-w-full flex-wrap gap-x-1">
                              <dt className="sr-only">발생 경로</dt>
                              <dd className="truncate font-mono text-[11px] text-slate-500">{issue.location}</dd>
                            </div>
                          )}
                        </dl>
                      </div>
                      <a
                        href={issue.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-11 shrink-0 items-center gap-1.5 justify-self-start whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-blue-700 transition-colors hover:border-blue-300 hover:bg-blue-50/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 sm:min-h-8 sm:justify-self-end"
                        aria-label={`Sentry에서 ${issue.shortId} 보기 (새 탭)`}
                      >
                        <span>{issue.shortId}</span>
                        <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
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

"use client";

import { AdminActionLink, AdminSurface } from "@/components/admin/AdminChrome";
import { AdminLoadingSkeleton } from "./AdminLoadingSkeleton";
import { SENTRY_ISSUE_HISTORY_PATH, type SentryIssuesData } from "@/lib/admin-sentry-issues";
import { formatDateTimeKST } from "@/lib/date";
import { AdminErrorState } from "./AdminErrorState";
import { useAdminApi } from "./useAdminApi";

function pageHref(cursor: string) {
  return `${SENTRY_ISSUE_HISTORY_PATH}?${new URLSearchParams({ cursor })}`;
}

export function SentryIssueHistory({ cursor }: { cursor?: string }) {
  const params = new URLSearchParams({ view: "history" });
  if (cursor !== undefined) params.set("cursor", cursor);
  const { data, error, loading, refetch } = useAdminApi<SentryIssuesData>(`/api/admin/sentry-issues?${params}`);

  return (
    <section aria-labelledby="sentry-issues-heading">
      <AdminSurface tone="white" className="space-y-4 rounded-2xl p-4 sm:p-6">
        <header>
          <h2 id="sentry-issues-heading" className="text-lg font-bold break-keep text-slate-900">오류 기록</h2>
          <p className="mt-1 text-xs leading-5 break-keep text-slate-600">미해결 운영 오류 · 최근 발생순 · 한국시간</p>
        </header>

      {loading && <AdminLoadingSkeleton variant="table" />}
      {error && <AdminErrorState message={error} onRetry={refetch} />}
      {!error && data?.configured === false && (
        <p className="text-sm text-slate-600">Sentry 이슈 조회 설정이 필요합니다.</p>
      )}
      {!error && data?.configured && (
        <>
          {data.items.length ? (
            <ul aria-label="미해결 이슈" className="divide-y divide-slate-200 rounded-xl border border-slate-200">
              {data.items.map(issue => (
                <li key={issue.id} className="grid min-w-0 gap-2 p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-4 sm:px-4">
                  <div className="min-w-0">
                    <p className="break-words font-medium text-slate-900">{issue.label}</p>
                    <dl className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm tabular-nums text-slate-600">
                      <div className="flex flex-wrap gap-x-1.5">
                        <dt>최근 발생</dt>
                        <dd><time dateTime={issue.lastSeen}>{formatDateTimeKST(issue.lastSeen)}</time></dd>
                      </div>
                      <div className="flex flex-wrap gap-x-1.5">
                        <dt>{issue.occurrences?.lifetime ? "이슈 누적 발생" : "발생 횟수"}</dt>
                        <dd>{issue.occurrences ? `${issue.occurrences.count.toLocaleString("ko-KR")}회` : "—"}</dd>
                      </div>
                    </dl>
                  </div>
                  <a
                    href={issue.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 min-w-0 items-center justify-self-start break-all py-2 text-sm text-blue-700 underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 sm:min-h-8 sm:py-1"
                    aria-label={`Sentry에서 ${issue.shortId} 보기 (새 탭)`}
                  >
                    {issue.shortId}
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p role="status" className="text-sm text-slate-600">
              {cursor === undefined ? "미해결 운영 오류가 없습니다." : "이 페이지에 표시할 미해결 운영 오류가 없습니다."}
            </p>
          )}
          {(data.previousCursor || data.nextCursor) && (
            <nav aria-label="오류 기록 페이지 이동" className="flex flex-wrap gap-2">
              {data.previousCursor && <AdminActionLink tone="dark" href={pageHref(data.previousCursor)}>이전 페이지</AdminActionLink>}
              {data.nextCursor && <AdminActionLink tone="dark" href={pageHref(data.nextCursor)}>다음 페이지</AdminActionLink>}
            </nav>
          )}
        </>
      )}
      {cursor !== undefined && (error || data?.configured === false || (data?.configured && !data.previousCursor)) && (
        <AdminActionLink tone="dark" href={SENTRY_ISSUE_HISTORY_PATH}>첫 페이지</AdminActionLink>
      )}
      </AdminSurface>
    </section>
  );
}

import Link from "next/link";
import { AdminStatusRow } from "@/components/admin/AdminChrome";
import { SENTRY_ISSUE_HISTORY_PATH, type SentryIssuesData } from "@/lib/admin-sentry-issues";
import type { useAdminApi } from "./useAdminApi";
import { AdminErrorState } from "./AdminErrorState";

const OVERVIEW_ISSUE_LIMIT = 2;

const ISSUE_TIME = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  month: "long",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export function SentryIssuesSummary({ query }: { query: ReturnType<typeof useAdminApi<SentryIssuesData>> }) {
  const { data, error, loading, refetch } = query;
  const isEmptyHealthy = !loading && !error && data?.configured && data.items.length === 0;
  const historyLink = (
    <Link
      href={SENTRY_ISSUE_HISTORY_PATH}
      className="inline-flex min-h-11 shrink-0 items-center text-sm font-medium text-blue-700 underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-blue-700 lg:min-h-7"
    >
      전체 오류 보기
    </Link>
  );

  if (isEmptyHealthy) {
    return (
      <section aria-labelledby="sentry-issues-heading">
        <h3 id="sentry-issues-heading" className="sr-only">미해결 운영 오류</h3>
        <AdminStatusRow
          status="미해결 운영 오류가 없습니다."
          href={SENTRY_ISSUE_HISTORY_PATH}
          linkLabel="전체 오류 보기"
        />
      </section>
    );
  }

  return (
    <section aria-labelledby="sentry-issues-heading" className="mt-3 border-t border-slate-200 pt-3">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h3 id="sentry-issues-heading" className="text-sm font-semibold text-slate-900">미해결 운영 오류</h3>
        {historyLink}
      </div>
      {loading && <p role="status" className="mt-1.5 text-sm text-slate-600">Sentry 이슈 확인 중…</p>}
      {error && <div className="mt-2"><AdminErrorState compact message={error} onRetry={refetch} /></div>}
      {!error && data?.configured === false && (
        <p className="mt-1.5 text-sm text-slate-600">Sentry 이슈 조회 설정이 필요합니다.</p>
      )}
      {!error && data?.configured && data.items.length > 0 && (
        <>
          <p className="mt-1 text-xs text-slate-500">최근 발생순 · 최대 {OVERVIEW_ISSUE_LIMIT}건 · 한국시간</p>
          <ul className="mt-2 space-y-1.5">
            {data.items.slice(0, OVERVIEW_ISSUE_LIMIT).map(issue => (
              <li key={issue.id} className="flex flex-wrap items-center justify-between gap-x-4 rounded-xl bg-amber-50 px-3 py-1">
                <div className="min-w-0 py-1">
                  <p className="text-sm font-medium text-slate-900">{issue.label}</p>
                  <p className="text-xs text-slate-600">최근 발생 <time dateTime={issue.lastSeen}>{ISSUE_TIME.format(new Date(issue.lastSeen))}</time></p>
                </div>
                <a
                  href={issue.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 min-w-0 items-center break-all py-2 text-sm text-blue-700 underline focus-visible:outline-2 focus-visible:outline-blue-700 lg:min-h-8 lg:py-1"
                  aria-label={`Sentry에서 ${issue.shortId} 보기 (새 탭)`}
                >
                  {issue.shortId}
                </a>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

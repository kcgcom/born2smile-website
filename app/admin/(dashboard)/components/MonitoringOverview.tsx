"use client";

import { AdminActionLink, AdminSurface } from "@/components/admin/AdminChrome";
import type { IndexingMonitorData } from "@/lib/admin-indexing-monitor";
import { SENTRY_ISSUE_HISTORY_PATH, type SentryIssuesData } from "@/lib/admin-sentry-issues";
import { formatDateTimeKST } from "@/lib/date";
import type { IndexNowHistory } from "@/lib/indexnow";
import { INDEXNOW_STATUS } from "./IndexNowTab";
import { useAdminApi } from "./useAdminApi";

type PerformanceSummary = { fetchedAt: string | null; performanceScore: number | null };

function statusText(query: { loading: boolean; error: string | null }, text: string) {
  return query.error ? "조회 실패" : query.loading ? "확인 중…" : text;
}

function performanceText(data: PerformanceSummary | null) {
  if (!data?.fetchedAt) return "측정 기록 없음";
  const date = formatDateTimeKST(data.fetchedAt);
  return typeof data.performanceScore === "number" ? `${data.performanceScore}점 · ${date}` : date;
}

export function MonitoringOverview() {
  const sentry = useAdminApi<SentryIssuesData>("/api/admin/sentry-issues");
  const indexing = useAdminApi<IndexingMonitorData>("/api/admin/indexing-status");
  const indexNow = useAdminApi<IndexNowHistory>("/api/admin/indexnow-status");
  const mobile = useAdminApi<PerformanceSummary>("/api/dev/pagespeed?strategy=mobile&view=summary");
  const desktop = useAdminApi<PerformanceSummary>("/api/dev/pagespeed?strategy=desktop&view=summary");

  const issues = sentry.data?.configured ? sentry.data.items : null;
  const indexCounts = indexing.data?.summary;
  const lastCheck = indexing.data?.lastRun;
  const lastSubmission = indexNow.data?.latest;
  const cards = [
    {
      title: "오류 기록", href: SENTRY_ISSUE_HISTORY_PATH, link: "오류 기록 보기",
      status: statusText(sentry, issues ? (issues.length === 5 ? "미해결 오류 5건 이상" : `미해결 오류 ${issues.length}건`) : "Sentry 연결 설정 필요"),
      detail: !sentry.error && issues?.[0] ? `최근 발생 ${formatDateTimeKST(issues[0].lastSeen)}` : undefined,
    },
    {
      title: "색인 상태", href: "/admin/analysis/indexing", link: "색인 상태 보기",
      status: statusText(indexing, typeof indexCounts?.needsAttention === "number" && typeof indexCounts.failed === "number"
        ? `확인 필요 ${indexCounts.needsAttention}개 · 검사 실패 ${indexCounts.failed}개` : "색인 검사 요약 없음"),
      detail: !indexing.error && lastCheck ? [lastCheck.status === "failed" ? "최근 점검 실패" : "최근 점검", lastCheck.completedAt && formatDateTimeKST(lastCheck.completedAt)].filter(Boolean).join(" · ") : undefined,
    },
    {
      title: "IndexNow", href: "/admin/operations/indexnow", link: "제출 기록 보기",
      status: statusText(indexNow, indexNow.data?.storageReady === false ? "제출 기록 저장소 미설정"
        : lastSubmission ? INDEXNOW_STATUS[lastSubmission.status] : "제출 기록 없음"),
      detail: !indexNow.error && lastSubmission ? `최근 실행 ${formatDateTimeKST(lastSubmission.ran_at)}` : undefined,
    },
  ];

  return <div className="space-y-4">
    <h1 className="text-xl font-bold text-slate-900">모니터링 요약</h1>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map(({ title, href, link, status, detail }) => (
        <AdminSurface key={href} tone="white" className="flex min-w-0 flex-col items-start rounded-2xl p-4">
          <h2 className="font-semibold text-slate-900">{title}</h2>
          <div className="mt-2 min-h-[3.75rem]">
            <p role="status" className="text-sm font-medium text-slate-800">{status}</p>
            {detail && <p className="mt-1 text-xs text-slate-600">{detail}</p>}
          </div>
          <div className="mt-auto pt-3"><AdminActionLink tone="dark" href={href}>{link}</AdminActionLink></div>
        </AdminSurface>
      ))}
      <AdminSurface tone="white" className="flex min-w-0 flex-col items-start rounded-2xl p-4">
        <h2 className="font-semibold text-slate-900">최근 홈페이지 성능 측정</h2>
        <dl className="mt-2 min-h-[3.75rem] space-y-1 text-sm text-slate-700">
          {([["모바일", mobile], ["데스크톱", desktop]] as const).map(([label, query]) => (
            <div key={label} className="flex flex-wrap gap-x-2">
              <dt className="font-medium">{label}</dt>
              <dd role="status">{statusText(query, performanceText(query.data))}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-auto pt-3"><AdminActionLink tone="dark" href="/admin/system/monitoring">성능 상세 보기</AdminActionLink></div>
      </AdminSurface>
    </div>
  </div>;
}

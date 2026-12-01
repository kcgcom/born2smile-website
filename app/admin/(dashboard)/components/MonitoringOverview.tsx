"use client";

import { useState } from "react";
import { AdminActionButton, AdminActionLink, AdminSurface } from "@/components/admin/AdminChrome";
import { AdminNotice } from "@/components/admin/AdminNotice";
import type { CacheWebhookHealth } from "@/lib/admin-cache-health";
import type { IndexingMonitorData } from "@/lib/admin-indexing-monitor";
import type { RevalidateTarget } from "@/lib/admin-revalidate";
import { SENTRY_ISSUE_HISTORY_PATH, type SentryIssuesData } from "@/lib/admin-sentry-issues";
import { formatDateTimeKST } from "@/lib/date";
import type { IndexNowHistory } from "@/lib/indexnow";
import { INDEXNOW_STATUS } from "./IndexNowTab";
import { useAdminApi, useAdminMutation } from "./useAdminApi";

type PerformanceSummary = { fetchedAt: string | null; performanceScore: number | null };
type CacheStatusData = { webhookHealth: CacheWebhookHealth };

const MANUAL_REVALIDATE_ACTIONS: ReadonlyArray<{ target: RevalidateTarget; label: string }> = [
  { target: "blog", label: "블로그 캐시 갱신" },
  { target: "site-config", label: "병원 설정·진료시간 갱신" },
  { target: "research", label: "연구 자료 갱신" },
];

function statusText(query: { loading: boolean; error: string | null }, text: string) {
  return query.error ? "조회 실패" : query.loading ? "확인 중…" : text;
}

function performanceText(data: PerformanceSummary | null) {
  if (!data?.fetchedAt) return "측정 기록 없음";
  const date = formatDateTimeKST(data.fetchedAt);
  return typeof data.performanceScore === "number" ? `${data.performanceScore}점 · ${date}` : date;
}

function webhookSummaryText(health: CacheWebhookHealth | undefined) {
  if (!health) return "확인 중…";
  if (!health.available) {
    return health.reason === "not_configured"
      ? "Supabase 연결 설정 필요"
      : "DB 웹훅 상태 점검을 사용하려면 최신 DB 마이그레이션을 적용해 주세요.";
  }
  const suffix = health.lastSuccessAt ? ` · 최근 전송 ${formatDateTimeKST(health.lastSuccessAt)}` : "";
  if (health.triggersActive && health.failedCount === 0) {
    return `DB 캐시 웹훅 정상 · 최근 ${health.lookbackHours}시간 오류 없음${suffix}`;
  }
  const parts: string[] = [];
  if (!health.blogTriggerActive) parts.push("블로그 웹훅 트리거 비활성");
  if (!health.siteConfigTriggerActive) parts.push("병원 설정 웹훅 트리거 비활성");
  if (health.failedCount > 0) {
    const failureDetail = health.lastFailureTimedOut
      ? "타임아웃"
      : health.lastFailureStatus !== null
        ? `HTTP ${health.lastFailureStatus}`
        : null;
    parts.push(
      `최근 ${health.lookbackHours}시간 DB 캐시 웹훅 실패 ${health.failedCount}건`
      + (failureDetail ? ` (${failureDetail})` : ""),
    );
  }
  if (health.lastFailureAt) {
    parts.push(`최근 실패 ${formatDateTimeKST(health.lastFailureAt)}`);
  }
  return parts.join(" · ");
}

export function MonitoringOverview() {
  const sentry = useAdminApi<SentryIssuesData>("/api/admin/sentry-issues");
  const indexing = useAdminApi<IndexingMonitorData>("/api/admin/indexing-status");
  const indexNow = useAdminApi<IndexNowHistory>("/api/admin/indexnow-status");
  const mobile = useAdminApi<PerformanceSummary>("/api/dev/pagespeed?strategy=mobile&view=summary");
  const desktop = useAdminApi<PerformanceSummary>("/api/dev/pagespeed?strategy=desktop&view=summary");
  const cacheStatus = useAdminApi<CacheStatusData>("/api/admin/revalidate");
  const { mutate: runRevalidate } = useAdminMutation<{ target?: RevalidateTarget; timestamp?: string }>();
  const [runningTarget, setRunningTarget] = useState<RevalidateTarget | null>(null);
  const [revalidateNotice, setRevalidateNotice] = useState<{ tone: "success" | "error"; message: string } | null>(null);

  const issues = sentry.data?.configured ? sentry.data.items : null;
  const indexCounts = indexing.data?.summary;
  const lastCheck = indexing.data?.lastRun;
  const lastSubmission = indexNow.data?.latest;
  const webhookHealth = cacheStatus.data?.webhookHealth;
  const webhookHasAlert = Boolean(webhookHealth?.available && (!webhookHealth.triggersActive || webhookHealth.failedCount > 0));

  const handleManualRevalidate = async (target: RevalidateTarget, label: string) => {
    if (runningTarget) return;
    setRunningTarget(target);
    setRevalidateNotice(null);
    try {
      const result = await runRevalidate("/api/admin/revalidate", "POST", { target });
      if (result.error) {
        setRevalidateNotice({ tone: "error", message: `${label} 실패: ${result.error}` });
        return;
      }
      const completedAt = result.data?.timestamp ? ` (${formatDateTimeKST(result.data.timestamp)})` : "";
      setRevalidateNotice({ tone: "success", message: `${label} 요청을 완료했습니다.${completedAt}` });
    } finally {
      setRunningTarget(null);
    }
  };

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

    <AdminSurface tone="white" className="space-y-3 rounded-2xl p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-semibold text-slate-900">공개 캐시 관리</h2>
          <p className="mt-0.5 text-xs text-slate-600">콘텐츠 저장 뒤 공개 페이지 반영이 지연될 때 필요한 영역만 수동으로 갱신합니다.</p>
        </div>
      </div>

      {webhookHasAlert ? (
        <AdminNotice tone="warning">{webhookSummaryText(webhookHealth)}</AdminNotice>
      ) : (
        <p role="status" className="min-h-5 text-sm text-slate-700">
          {cacheStatus.error ? "DB 웹훅 상태를 확인하지 못했습니다." : cacheStatus.loading ? "DB 웹훅 상태 확인 중…" : webhookSummaryText(webhookHealth)}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        {MANUAL_REVALIDATE_ACTIONS.map(({ target, label }) => (
          <AdminActionButton
            key={target}
            tone="dark"
            disabled={runningTarget !== null}
            onClick={() => handleManualRevalidate(target, label)}
          >
            {runningTarget === target ? "갱신 중…" : label}
          </AdminActionButton>
        ))}
      </div>

      {revalidateNotice && <AdminNotice tone={revalidateNotice.tone}>{revalidateNotice.message}</AdminNotice>}
    </AdminSurface>
  </div>;
}

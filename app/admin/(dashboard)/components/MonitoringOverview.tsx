"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { AdminActionButton, AdminSurface } from "@/components/admin/AdminChrome";
import { AdminNotice } from "@/components/admin/AdminNotice";
import type { CacheWebhookHealth } from "@/lib/admin-cache-health";
import type { RevalidateTarget } from "@/lib/admin-revalidate";
import { formatDateTimeKST } from "@/lib/date";
import { EnvHealthSection } from "./EnvHealthSection";
import { SentryIssueHistory } from "./SentryIssueHistory";
import { useAdminApi, useAdminMutation } from "./useAdminApi";

type CacheStatusData = { webhookHealth: CacheWebhookHealth };

const MANUAL_REVALIDATE_ACTIONS: ReadonlyArray<{ target: RevalidateTarget; label: string }> = [
  { target: "blog", label: "블로그 캐시 갱신" },
  { target: "site-config", label: "병원 설정·진료시간 갱신" },
  { target: "research", label: "연구 자료 갱신" },
];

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

export function MonitoringOverviewRoute() {
  const searchParams = useSearchParams();
  const cursors = searchParams.getAll("cursor");
  const cursor = cursors.length === 1 ? cursors[0] : undefined;
  return <MonitoringOverview cursor={cursor} />;
}

export function MonitoringOverview({ cursor }: { cursor?: string }) {
  const cacheStatus = useAdminApi<CacheStatusData>("/api/admin/revalidate");
  const { mutate: runRevalidate } = useAdminMutation<{ target?: RevalidateTarget; timestamp?: string }>();
  const [runningTarget, setRunningTarget] = useState<RevalidateTarget | null>(null);
  const [revalidateNotice, setRevalidateNotice] = useState<{ tone: "success" | "error"; message: string } | null>(null);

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
      await cacheStatus.refetch();
    } finally {
      setRunningTarget(null);
    }
  };

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-xl font-bold text-slate-900">시스템 상태</h1>
        <p className="mt-1 text-sm text-slate-600">운영 오류 현황과 공개 캐시·웹훅, 환경변수 설정 상태를 확인합니다.</p>
      </header>

      <SentryIssueHistory cursor={cursor} />

      <AdminSurface tone="white" className="space-y-3 rounded-2xl p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">공개 캐시 관리</h2>
            <p className="mt-1 text-xs leading-5 text-slate-600">콘텐츠 저장 뒤 공개 페이지 반영이 지연될 때 필요한 영역만 수동으로 갱신합니다.</p>
          </div>
        </div>

        {webhookHasAlert ? (
          <div className="space-y-3">
            <AdminNotice tone="warning">{webhookSummaryText(webhookHealth)}</AdminNotice>
            <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap">
              {MANUAL_REVALIDATE_ACTIONS.map(({ target, label }) => (
                <AdminActionButton
                  key={target}
                  tone="dark"
                  className="w-full sm:w-auto"
                  disabled={runningTarget !== null}
                  onClick={() => handleManualRevalidate(target, label)}
                >
                  {runningTarget === target ? "갱신 중…" : label}
                </AdminActionButton>
              ))}
            </div>
          </div>
        ) : (
          <>
            <p role="status" className="min-h-5 text-sm text-slate-700">
              {cacheStatus.error ? "DB 웹훅 상태를 확인하지 못했습니다." : cacheStatus.loading ? "DB 웹훅 상태 확인 중…" : webhookSummaryText(webhookHealth)}
            </p>
            <details className="group rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-1">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-xs font-semibold text-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 [&::-webkit-details-marker]:hidden">
                <span>수동 캐시 갱신</span>
                <ChevronDown className="h-4 w-4 shrink-0 text-slate-500 transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
              </summary>
              <div className="grid grid-cols-1 gap-2 pt-1 pb-3 sm:flex sm:flex-wrap">
                {MANUAL_REVALIDATE_ACTIONS.map(({ target, label }) => (
                  <AdminActionButton
                    key={target}
                    tone="dark"
                    className="w-full sm:w-auto"
                    disabled={runningTarget !== null}
                    onClick={() => handleManualRevalidate(target, label)}
                  >
                    {runningTarget === target ? "갱신 중…" : label}
                  </AdminActionButton>
                ))}
              </div>
            </details>
          </>
        )}

        {revalidateNotice && <AdminNotice tone={revalidateNotice.tone}>{revalidateNotice.message}</AdminNotice>}
      </AdminSurface>

      <EnvHealthSection />
    </div>
  );
}

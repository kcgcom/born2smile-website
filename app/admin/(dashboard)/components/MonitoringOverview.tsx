"use client";

import { useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { ChevronDown, ExternalLink } from "lucide-react";
import { AdminActionButton, AdminSurface } from "@/components/admin/AdminChrome";
import { AdminNotice } from "@/components/admin/AdminNotice";
import type { CacheWebhookHealth } from "@/lib/admin-cache-health";
import type { RevalidateTarget } from "@/lib/admin-revalidate";
import { formatDateTimeKST } from "@/lib/date";
import { SyntheticsStatusSection } from "./SyntheticsStatusSection";
import { EnvHealthSection } from "./EnvHealthSection";
import { SentryIssueHistory } from "./SentryIssueHistory";
import { useAdminApi, useAdminMutation } from "./useAdminApi";

type CacheStatusData = { webhookHealth: CacheWebhookHealth };

export interface DevServiceLink {
  label: string;
  description: string;
  href: string;
}

const DEFAULT_SYNTHETICS_DASHBOARD_URL =
  "https://born2smile.grafana.net/a/grafana-synthetic-monitoring-app/checks";

const DEFAULT_DEV_SERVICE_LINKS: ReadonlyArray<DevServiceLink> = [
  { label: "GitHub 저장소", description: "코드 · PR · 커밋", href: "https://github.com/kcgcom/born2smile-website" },
  { label: "Vercel", description: "배포 · Cron · 로그", href: "https://vercel.com/born2smile/born2smile-website" },
  { label: "Supabase", description: "DB · Storage · 웹훅", href: "https://supabase.com/dashboard" },
  { label: "Sentry", description: "오류 추적 · 이슈", href: "https://born2smile.sentry.io/issues/" },
  { label: "Grafana Cloud", description: "외부 가용성 · 스모크", href: DEFAULT_SYNTHETICS_DASHBOARD_URL },
  { label: "PostHog", description: "행동 분석 · 리플레이", href: "https://us.posthog.com/" },
  { label: "Google Cloud", description: "OIDC · API 자격 증명", href: "https://console.cloud.google.com/" },
  { label: "Search Console", description: "구글 검색 · 색인", href: "https://search.google.com/search-console" },
  { label: "네이버 서치어드바이저", description: "네이버 색인 · 사이트맵", href: "https://searchadvisor.naver.com/" },
];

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

export function MonitoringOverview({
  cursor,
  syntheticsDashboardUrl = DEFAULT_SYNTHETICS_DASHBOARD_URL,
  serviceLinks = DEFAULT_DEV_SERVICE_LINKS,
  sentrySlot,
  syntheticsSlot,
}: {
  cursor?: string;
  syntheticsDashboardUrl?: string;
  serviceLinks?: ReadonlyArray<DevServiceLink>;
  sentrySlot?: ReactNode;
  syntheticsSlot?: ReactNode;
}) {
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

  const cacheDotClass = cacheStatus.loading && !cacheStatus.data
    ? "bg-slate-300"
    : cacheStatus.error
      ? "bg-rose-600"
      : webhookHasAlert
        ? "bg-rose-600"
        : webhookHealth && !webhookHealth.available
          ? "bg-amber-500"
          : webhookHealth?.available
            ? "bg-emerald-500"
            : "bg-slate-300";

  const cacheHeadingTitle = cacheStatus.loading && !cacheStatus.data
    ? "공개 캐시 상태 확인 중…"
    : cacheStatus.error
      ? "공개 캐시 상태를 불러오지 못했습니다"
      : webhookHealth && !webhookHealth.available
        ? (webhookHealth.reason === "not_configured" ? "공개 캐시 웹훅 미설정" : "공개 캐시 웹훅 확인 필요")
        : webhookHasAlert && webhookHealth?.available
          ? (webhookHealth.failedCount > 0 ? `공개 캐시 웹훅 오류 ${webhookHealth.failedCount}건` : "공개 캐시 웹훅 트리거 비활성")
          : "공개 캐시 웹훅 정상";

  const cacheSubtitleText = cacheStatus.error
    ? "DB 웹훅 상태를 확인하지 못했습니다."
    : cacheStatus.loading && !cacheStatus.data
      ? "DB 웹훅 상태 확인 중…"
      : webhookHealth?.available && webhookHealth.triggersActive && webhookHealth.failedCount === 0
        ? `최근 ${webhookHealth.lookbackHours}시간 오류 없음${webhookHealth.lastSuccessAt ? ` · 최근 전송 ${formatDateTimeKST(webhookHealth.lastSuccessAt)}` : ""}`
        : webhookSummaryText(webhookHealth);

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-xl font-bold text-slate-900">시스템 상태</h1>
      </header>

      {sentrySlot ?? <SentryIssueHistory cursor={cursor} />}

      {syntheticsSlot ?? <SyntheticsStatusSection dashboardUrl={syntheticsDashboardUrl} />}

      <section aria-label="공개 캐시 관리">
        <AdminSurface tone="white" className="space-y-3 rounded-2xl p-4 sm:p-6">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${cacheDotClass}`} aria-hidden="true" />
              <h2 className="text-lg font-bold break-keep text-slate-900">{cacheHeadingTitle}</h2>
            </div>
            <p role="status" className="mt-0.5 text-xs leading-5 break-keep text-slate-500 tabular-nums">
              {cacheSubtitleText}
            </p>
          </div>

          {webhookHasAlert ? (
            <div className="space-y-3">
              <AdminNotice tone="warning">{webhookSummaryText(webhookHealth)}</AdminNotice>
              <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap">
                {MANUAL_REVALIDATE_ACTIONS.map(({ target, label }) => (
                  <AdminActionButton
                    key={target}
                    tone="dark"
                    className="w-full border-slate-200 bg-white hover:bg-slate-50 sm:w-auto"
                    disabled={runningTarget !== null}
                    onClick={() => handleManualRevalidate(target, label)}
                  >
                    {runningTarget === target ? "갱신 중…" : label}
                  </AdminActionButton>
                ))}
              </div>
            </div>
          ) : (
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
                      className="w-full border-slate-200 bg-white hover:bg-slate-50 sm:w-auto"
                      disabled={runningTarget !== null}
                      onClick={() => handleManualRevalidate(target, label)}
                    >
                      {runningTarget === target ? "갱신 중…" : label}
                    </AdminActionButton>
                  ))}
                </div>
              </details>
          )}

          {revalidateNotice && <AdminNotice tone={revalidateNotice.tone}>{revalidateNotice.message}</AdminNotice>}
        </AdminSurface>
      </section>

      <EnvHealthSection />

      <section aria-labelledby="dev-service-links-heading">
        <AdminSurface tone="white" className="rounded-2xl p-4 sm:p-6">
          <h2 id="dev-service-links-heading" className="mb-3 text-lg font-bold break-keep text-slate-900 sm:mb-4">
            개발·운영 서비스 바로가기
          </h2>
          <div className="grid grid-cols-2 gap-2 sm:gap-2.5 lg:grid-cols-4">
            {serviceLinks.map((item) => (
              <a
                key={item.label}
                href={item.href}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-11 items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5 transition-colors hover:border-[var(--color-primary)] hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 sm:rounded-xl sm:px-3.5"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold leading-snug break-keep text-slate-900 sm:text-sm">{item.label}</p>
                  <p className="mt-0.5 truncate text-[11px] text-slate-500 sm:text-xs">{item.description}</p>
                </div>
                <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                <span className="sr-only"> (새 탭)</span>
              </a>
            ))}
          </div>
        </AdminSurface>
      </section>
    </div>
  );
}

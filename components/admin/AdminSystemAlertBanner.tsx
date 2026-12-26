"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { AlertTriangle, X } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";
import type { SentryIssuesData } from "@/lib/admin-sentry-issues";
import type { SyntheticsStatusData } from "@/lib/admin-synthetics";

const SYSTEM_OVERVIEW_PATH = "/admin/system/overview";
const RECENT_24H_MS = 24 * 60 * 60 * 1000;

interface SystemAlertSummary {
  recentSentryCount: number;
  syntheticsFailingCount: number;
  metricsUnavailable: boolean;
}

export function AdminSystemAlertBanner() {
  const pathname = usePathname();
  const isSystemPage = pathname === SYSTEM_OVERVIEW_PATH;
  const [summary, setSummary] = useState<SystemAlertSummary | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (isSystemPage) return;

    const controller = new AbortController();
    let cancelled = false;

    async function checkAlerts() {
      try {
        const [sentryRes, syntheticsRes] = await Promise.all([
          adminFetch("/api/admin/sentry-issues", { cache: "no-store", signal: controller.signal }).catch(() => null),
          adminFetch("/api/admin/synthetics-status", { cache: "no-store", signal: controller.signal }).catch(() => null),
        ]);

        let recentSentryCount = 0;
        if (sentryRes?.ok) {
          const json = (await sentryRes.json().catch(() => null)) as { data?: SentryIssuesData } | null;
          if (json?.data?.configured) {
            const now = Date.now();
            recentSentryCount = json.data.items.filter((item) => {
              const ms = Date.parse(item.lastSeen);
              return Number.isFinite(ms) && now - ms <= RECENT_24H_MS;
            }).length;
          }
        }

        let syntheticsFailingCount = 0;
        let metricsUnavailable = false;
        if (syntheticsRes?.ok) {
          const json = (await syntheticsRes.json().catch(() => null)) as { data?: SyntheticsStatusData } | null;
          if (json?.data?.configured) {
            metricsUnavailable = !json.data.metricsAvailable;
            syntheticsFailingCount = json.data.checks.filter(
              (c) => c.enabled && c.statusKnown && c.hasFailures,
            ).length;
          }
        }

        if (!cancelled) {
          setSummary({ recentSentryCount, syntheticsFailingCount, metricsUnavailable });
        }
      } catch {
        // Silent background check: never block admin pages on health check failure.
      }
    }

    void checkAlerts();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [isSystemPage]);

  if (isSystemPage || dismissed || !summary) return null;

  const hasIssue =
    summary.recentSentryCount > 0 || summary.syntheticsFailingCount > 0 || summary.metricsUnavailable;
  if (!hasIssue) return null;

  const isCritical = summary.recentSentryCount > 0 || summary.syntheticsFailingCount > 0;
  const parts: string[] = [];
  if (summary.syntheticsFailingCount > 0) {
    parts.push(`외부 가용성 장애 ${summary.syntheticsFailingCount}건`);
  }
  if (summary.recentSentryCount > 0) {
    parts.push(`최근 24시간 운영 오류 ${summary.recentSentryCount}건`);
  }
  if (summary.metricsUnavailable && summary.syntheticsFailingCount === 0) {
    parts.push("외부 가용성 지표 미확인");
  }

  return (
    <div
      role="status"
      className={`mb-4 flex items-start justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-sm sm:items-center ${
        isCritical
          ? "border-rose-200 bg-rose-50/80 text-rose-900"
          : "border-amber-200 bg-amber-50/80 text-amber-900"
      }`}
    >
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
        <span className="inline-flex items-center gap-1.5 font-semibold break-keep">
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{parts.join(" · ")}</span>
        </span>
        <Link
          href={SYSTEM_OVERVIEW_PATH}
          className="inline-flex items-center font-medium underline underline-offset-2 hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
        >
          시스템 상태 확인 →
        </Link>
      </div>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="시스템 알림 닫기"
        className="-mr-1.5 inline-flex min-h-9 min-w-9 shrink-0 items-center justify-center rounded-lg opacity-70 transition-opacity hover:opacity-100 focus-visible:outline-2 focus-visible:outline-blue-700"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}

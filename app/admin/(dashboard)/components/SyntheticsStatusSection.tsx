"use client";

import { ExternalLink, RefreshCw } from "lucide-react";
import { AdminActionButton, AdminSurface } from "@/components/admin/AdminChrome";
import { AdminNotice } from "@/components/admin/AdminNotice";
import {
  formatSyntheticsFrequency,
  formatSyntheticsProbe,
  type SyntheticsCheckSummary,
  type SyntheticsStatusData,
} from "@/lib/admin-synthetics";
import { formatDateTimeKST } from "@/lib/date";
import { AdminErrorState } from "./AdminErrorState";
import { AdminLoadingSkeleton } from "./AdminLoadingSkeleton";
import { useAdminApi } from "./useAdminApi";

const CHECK_TYPE_LABELS: Record<string, string> = {
  BROWSER: "브라우저",
  SCRIPTED: "스크립트",
  HTTP: "HTTP",
  MULTI_STEP: "다단계",
  PING: "Ping",
  DNS: "DNS",
  TCP: "TCP",
};

function shortProbeLabel(probe: string): string {
  if (probe === "Seoul") return "서울";
  if (probe === "Tokyo") return "도쿄";
  return formatSyntheticsProbe(probe);
}

function StatusIndicator({ check }: { check: SyntheticsCheckSummary }) {
  if (!check.enabled) {
    return (
      <span
        className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium whitespace-nowrap text-slate-600"
        title="비활성"
      >
        <span className="h-1.5 w-1.5 rounded-full bg-slate-400" aria-hidden="true" />
        비활성
      </span>
    );
  }
  if (check.hasFailures) {
    return (
      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-rose-50 px-2 py-0.5 text-xs font-semibold whitespace-nowrap text-rose-700 ring-1 ring-rose-200">
        <span className="h-1.5 w-1.5 rounded-full bg-rose-600" aria-hidden="true" />
        장애
      </span>
    );
  }
  return (
    <span
      className="inline-block h-2 w-2 shrink-0 rounded-full bg-emerald-500"
      aria-label="정상"
      title="정상"
    />
  );
}

export function SyntheticsStatusSection({ dashboardUrl }: { dashboardUrl: string }) {
  const { data, error, loading, refetch } = useAdminApi<SyntheticsStatusData>("/api/admin/synthetics-status");

  const activeChecks = data?.configured ? data.checks.filter((check) => check.enabled) : [];
  const failingCount = activeChecks.filter((check) => check.hasFailures).length;

  return (
    <section aria-labelledby="synthetics-monitoring-heading">
      <AdminSurface tone="white" className="space-y-3 rounded-2xl p-4 sm:p-5">
        <header className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <h2 id="synthetics-monitoring-heading" className="text-base font-bold break-keep text-slate-900 sm:text-lg">
              외부 가용성 모니터링
            </h2>
            {data?.configured && activeChecks.length > 0 && failingCount === 0 && (
              <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200/80">
                {activeChecks.length}개 정상
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <AdminActionButton
              tone="dark"
              className="break-keep"
              disabled={loading}
              onClick={refetch}
              aria-label="Grafana Synthetic Monitoring 상태 새로고침"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 shrink-0 ${loading ? "animate-spin motion-reduce:animate-none" : ""}`}
                aria-hidden="true"
              />
              <span>{loading ? "조회 중…" : "새로고침"}</span>
            </AdminActionButton>
            <a
              href={dashboardUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl px-2.5 py-2 text-sm font-medium break-keep text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            >
              <span>Grafana</span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="sr-only"> 대시보드 (새 탭)</span>
            </a>
          </div>
        </header>

        {loading && !data && <AdminLoadingSkeleton variant="table" />}
        {error && <AdminErrorState message={error} onRetry={refetch} />}
        {!error && data?.configured === false && (
          <p className="text-sm text-slate-600">
            Grafana Cloud Synthetic Monitoring 조회 설정이 필요합니다.
          </p>
        )}

        {!error && data?.configured && (
          <>
            {failingCount > 0 && (
              <AdminNotice tone="warning">
                활성 모니터 중 {failingCount}건에서 장애가 감지되었습니다.
              </AdminNotice>
            )}

            {data.checks.length > 0 ? (
              <ul
                aria-label="Grafana Synthetic Monitoring 목록"
                className="divide-y divide-slate-100 rounded-xl border border-slate-200/80"
              >
                {data.checks.map((check) => {
                  const typeLabel = CHECK_TYPE_LABELS[check.checkType] ?? check.checkType;
                  const metaParts = [
                    typeLabel,
                    formatSyntheticsFrequency(check.frequencyMs),
                    check.probes.length > 0 ? check.probes.map(shortProbeLabel).join("·") : null,
                  ].filter(Boolean);

                  return (
                    <li key={check.id} className="space-y-2 px-3.5 py-2.5 sm:px-4">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex min-w-0 flex-1 items-center gap-2.5">
                          <StatusIndicator check={check} />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-slate-900">{check.name}</p>
                            <p className="truncate text-xs tabular-nums text-slate-500">
                              {metaParts.join(" · ")}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-3">
                          {check.avgLatencyMs !== null && (
                            <span className="hidden text-xs font-medium tabular-nums text-slate-500 sm:inline">
                              {check.avgLatencyMs}ms
                            </span>
                          )}
                          <a
                            href={check.href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-blue-700"
                            aria-label={`Grafana에서 ${check.name} 상세 보기 (새 탭)`}
                            title="Grafana에서 상세 보기"
                          >
                            <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
                          </a>
                        </div>
                      </div>

                      {check.latestFailure && (
                        <div className="rounded-lg border border-rose-200 bg-rose-50/70 p-2.5 text-xs text-rose-900">
                          <p className="font-semibold tabular-nums">
                            최근 실패: {formatSyntheticsProbe(check.latestFailure.probe)} ·{" "}
                            <time dateTime={check.latestFailure.startedAt}>
                              {formatDateTimeKST(check.latestFailure.startedAt)}
                            </time>
                          </p>
                          {check.latestFailure.errorMessage && (
                            <p className="mt-1 break-words font-mono text-[11px] leading-relaxed text-rose-800">
                              {check.latestFailure.errorMessage}
                            </p>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p role="status" className="text-sm text-slate-600">
                등록된 Grafana 모니터가 없습니다.
              </p>
            )}
          </>
        )}
      </AdminSurface>
    </section>
  );
}

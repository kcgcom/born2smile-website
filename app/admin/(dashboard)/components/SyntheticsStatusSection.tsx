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
  BROWSER: "브라우저 점검",
  SCRIPTED: "스크립트 점검",
  HTTP: "가용성 점검",
  MULTI_STEP: "다단계 점검",
  PING: "Ping 점검",
  DNS: "DNS 점검",
  TCP: "TCP 점검",
};

function getCheckStatusBadge(check: SyntheticsCheckSummary): { label: string; className: string } {
  const base =
    "inline-flex shrink-0 items-center whitespace-nowrap break-keep rounded-full px-2.5 py-0.5 text-xs font-semibold";
  if (!check.enabled) {
    return { label: "비활성", className: `${base} bg-slate-100 text-slate-600 ring-1 ring-slate-200` };
  }
  if (check.hasFailures) {
    return { label: "장애", className: `${base} bg-rose-50 text-rose-700 ring-1 ring-rose-200` };
  }
  return { label: "정상", className: `${base} bg-slate-100 text-emerald-700 ring-1 ring-emerald-200/80` };
}

export function SyntheticsStatusSection({ dashboardUrl }: { dashboardUrl: string }) {
  const { data, error, loading, refetch } = useAdminApi<SyntheticsStatusData>("/api/admin/synthetics-status");

  const failingCount = data?.configured
    ? data.checks.filter((check) => check.enabled && check.hasFailures).length
    : 0;

  return (
    <section aria-labelledby="synthetics-monitoring-heading">
      <AdminSurface tone="white" className="space-y-4 rounded-2xl p-4 sm:p-6">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 sm:flex-1">
            <h2 id="synthetics-monitoring-heading" className="text-lg font-bold break-keep text-slate-900">
              외부 가용성 모니터링 (Grafana Cloud)
            </h2>
            <p className="mt-1 text-xs leading-5 break-keep text-slate-600">
              서울·도쿄 HTTP 가용성(10~15분) 및 서울 브라우저 핵심 화면 점검(1시간)이 외부에서 자동 실행됩니다.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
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
              className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium break-keep text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            >
              <span>Grafana 대시보드</span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="sr-only"> (새 탭)</span>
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
                현재 활성 모니터 중 {failingCount}건에서 장애가 감지되었습니다.
              </AdminNotice>
            )}

            {data.checks.length > 0 ? (
              <ul
                aria-label="Grafana Synthetic Monitoring 목록"
                className="divide-y divide-slate-200 rounded-xl border border-slate-200"
              >
                {data.checks.map((check) => {
                  const badge = getCheckStatusBadge(check);
                  const typeLabel = CHECK_TYPE_LABELS[check.checkType] ?? check.checkType;

                  return (
                    <li key={check.id} className="space-y-2 p-3 sm:px-4 sm:py-3.5">
                      <div className="flex items-start justify-between gap-2 sm:items-center">
                        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                          <span className={badge.className}>{badge.label}</span>
                          <p className="min-w-0 break-words font-semibold text-slate-900">{check.name}</p>
                        </div>
                        <a
                          href={check.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-11 shrink-0 items-center gap-1 whitespace-nowrap py-2 text-sm break-keep text-blue-700 underline focus-visible:outline-2 focus-visible:outline-blue-700"
                          aria-label={`Grafana에서 ${check.name} 상세 보기 (새 탭)`}
                        >
                          <span>상세 보기</span>
                          <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        </a>
                      </div>

                      <dl className="flex flex-wrap gap-x-4 gap-y-1 text-xs tabular-nums text-slate-600 sm:text-sm">
                        <div className="flex gap-x-1.5">
                          <dt>유형</dt>
                          <dd>{typeLabel}</dd>
                        </div>
                        <div className="flex gap-x-1.5">
                          <dt>주기</dt>
                          <dd>{formatSyntheticsFrequency(check.frequencyMs)}</dd>
                        </div>
                        {check.probes.length > 0 && (
                          <div className="flex gap-x-1.5">
                            <dt>리전</dt>
                            <dd>{check.probes.map(formatSyntheticsProbe).join(" · ")}</dd>
                          </div>
                        )}
                        {check.avgLatencyMs !== null && (
                          <div className="flex gap-x-1.5">
                            <dt>응답</dt>
                            <dd>{check.avgLatencyMs}ms</dd>
                          </div>
                        )}
                        {check.lastCheckedAt && (
                          <div className="flex gap-x-1.5">
                            <dt>최근 갱신</dt>
                            <dd>
                              <time dateTime={check.lastCheckedAt}>{formatDateTimeKST(check.lastCheckedAt)}</time>
                            </dd>
                          </div>
                        )}
                      </dl>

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

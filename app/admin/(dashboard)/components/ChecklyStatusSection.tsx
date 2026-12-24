"use client";

import { ExternalLink, RefreshCw } from "lucide-react";
import { AdminActionButton, AdminSurface } from "@/components/admin/AdminChrome";
import { AdminLoadingSkeleton } from "./AdminLoadingSkeleton";
import { AdminNotice } from "@/components/admin/AdminNotice";
import {
  formatChecklyFrequency,
  formatChecklyLocation,
  type ChecklyCheckSummary,
  type ChecklyStatusData,
} from "@/lib/admin-checkly";
import { formatDateTimeKST } from "@/lib/date";
import { AdminErrorState } from "./AdminErrorState";
import { useAdminApi } from "./useAdminApi";

const CHECK_TYPE_LABELS: Record<string, string> = {
  BROWSER: "브라우저 점검",
  API: "가용성 점검",
  MULTI_STEP: "다단계 점검",
};

function getCheckStatusBadge(check: ChecklyCheckSummary): { label: string; className: string } {
  const base = "inline-flex shrink-0 items-center whitespace-nowrap break-keep rounded-full px-2.5 py-0.5 text-xs font-semibold";
  if (!check.activated) {
    return { label: "비활성", className: `${base} bg-slate-100 text-slate-600 ring-1 ring-slate-200` };
  }
  if (check.hasFailures || check.hasErrors) {
    return { label: "장애", className: `${base} bg-rose-50 text-rose-700 ring-1 ring-rose-200` };
  }
  if (check.isDegraded) {
    return { label: "지연", className: `${base} bg-amber-50 text-amber-800 ring-1 ring-amber-200` };
  }
  return { label: "정상", className: `${base} bg-slate-100 text-emerald-700 ring-1 ring-emerald-200/80` };
}

export function ChecklyStatusSection({ dashboardUrl }: { dashboardUrl: string }) {
  const { data, error, loading, refetch } = useAdminApi<ChecklyStatusData>("/api/admin/checkly-status");

  const failingCount = data?.configured
    ? data.checks.filter((check) => check.activated && (check.hasFailures || check.hasErrors)).length
    : 0;

  return (
    <section aria-labelledby="checkly-monitoring-heading">
      <AdminSurface tone="white" className="space-y-4 rounded-2xl p-4 sm:p-6">
        <header className="flex flex-wrap items-start justify-between gap-3 sm:items-center">
          <div className="min-w-0 flex-1">
            <h2 id="checkly-monitoring-heading" className="text-lg font-bold break-keep text-slate-900">
              외부 가용성 모니터링 (Checkly)
            </h2>
            <p className="mt-1 text-xs leading-5 break-keep text-slate-600">
              홈 가용성(15분) · 핵심 화면 점검(3시간)이 외부에서 자동 실행되며 장애 시 이메일로 알림이 발송됩니다.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <AdminActionButton
              tone="dark"
              className="break-keep"
              disabled={loading}
              onClick={refetch}
              aria-label="Checkly 상태 새로고침"
            >
              <RefreshCw className={`h-3.5 w-3.5 shrink-0 ${loading ? "animate-spin motion-reduce:animate-none" : ""}`} aria-hidden="true" />
              <span>{loading ? "조회 중…" : "새로고침"}</span>
            </AdminActionButton>
            <a
              href={dashboardUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-900/12 bg-slate-950/5 px-3.5 py-2 text-sm font-medium break-keep text-slate-800 transition-colors hover:bg-slate-950/8 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            >
              <span>Checkly 대시보드</span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="sr-only"> (새 탭)</span>
            </a>
          </div>
        </header>

        {loading && !data && <AdminLoadingSkeleton variant="table" />}
        {error && <AdminErrorState message={error} onRetry={refetch} />}
        {!error && data?.configured === false && (
          <p className="text-sm text-slate-600">
            Checkly API 조회 설정(<code>CHECKLY_API_KEY</code> · <code>CHECKLY_ACCOUNT_ID</code>)이 필요합니다.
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
              <ul aria-label="Checkly 모니터 목록" className="divide-y divide-slate-200 rounded-xl border border-slate-200">
                {data.checks.map((check) => {
                  const badge = getCheckStatusBadge(check);
                  const typeLabel = CHECK_TYPE_LABELS[check.checkType] ?? check.checkType;

                  return (
                    <li key={check.id} className="space-y-2 p-3 sm:px-4 sm:py-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex min-w-0 flex-wrap items-center gap-2">
                          <span className={badge.className}>
                            {badge.label}
                          </span>
                          <p className="break-words font-semibold text-slate-900">{check.name}</p>
                        </div>
                        <a
                          href={check.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-11 shrink-0 items-center gap-1 py-2 text-sm break-keep text-blue-700 underline focus-visible:outline-2 focus-visible:outline-blue-700"
                          aria-label={`Checkly에서 ${check.name} 상세 보기 (새 탭)`}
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
                          <dd>{formatChecklyFrequency(check.frequency)}</dd>
                        </div>
                        {check.locations.length > 0 && (
                          <div className="flex gap-x-1.5">
                            <dt>리전</dt>
                            <dd>{check.locations.map(formatChecklyLocation).join(" · ")}</dd>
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
                            최근 실패: {formatChecklyLocation(check.latestFailure.runLocation)} ·{" "}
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
              <p role="status" className="text-sm text-slate-600">등록된 Checkly 모니터가 없습니다.</p>
            )}
          </>
        )}
      </AdminSurface>
    </section>
  );
}

"use client";

import { useState } from "react";
import { ChevronDown, ExternalLink, Globe, Monitor } from "lucide-react";
import { AdminSurface } from "@/components/admin/AdminChrome";
import { AdminNotice } from "@/components/admin/AdminNotice";
import {
  formatSyntheticsFrequency,
  formatSyntheticsProbe,
  formatSyntheticsUptimePct,
  type SyntheticsCheckSummary,
  type SyntheticsSlotStatus,
  type SyntheticsStatusData,
  type SyntheticsTimelineSlot,
} from "@/lib/admin-synthetics";
import { formatDateTimeKST } from "@/lib/date";
import { AdminErrorState } from "./AdminErrorState";
import { AdminLoadingSkeleton } from "./AdminLoadingSkeleton";
import { useAdminApi } from "./useAdminApi";

const SLOT_STYLE: Record<SyntheticsSlotStatus, { bar: string; label: string }> = {
  up: { bar: "bg-emerald-500/90", label: "정상" },
  degraded: { bar: "bg-amber-400", label: "일부 실패" },
  down: { bar: "bg-rose-500", label: "장애" },
  unknown: { bar: "bg-slate-200", label: "미측정" },
};

function shortProbeLabel(probe: string): string {
  if (probe === "Seoul") return "서울";
  if (probe === "Tokyo") return "도쿄";
  return formatSyntheticsProbe(probe);
}

function CheckTypeIcon({ checkType }: { checkType: string }) {
  const isBrowser = checkType === "BROWSER" || checkType === "SCRIPTED" || checkType === "MULTI_STEP";
  const Icon = isBrowser ? Monitor : Globe;
  const label = isBrowser ? "브라우저 점검" : "HTTP 점검";
  return (
    <span
      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white text-slate-600 ring-1 ring-slate-200/80"
      title={label}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      <span className="sr-only">{label}</span>
    </span>
  );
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
  if (!check.statusKnown) {
    return (
      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold whitespace-nowrap text-amber-800 ring-1 ring-amber-200">
        <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden="true" />
        상태 미확인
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

function TimelineBar({ slots }: { slots: SyntheticsTimelineSlot[] }) {
  if (slots.length === 0) return null;
  const upCount = slots.filter((s) => s.status === "up").length;
  const downCount = slots.filter((s) => s.status === "down" || s.status === "degraded").length;

  return (
    <div
      role="img"
      aria-label={`최근 24시간 접속 상태 타임라인: 정상 ${upCount}시간, 이상 ${downCount}시간`}
      className="flex items-center gap-[3px]"
    >
      {slots.map((slot) => {
        const style = SLOT_STYLE[slot.status];
        return (
          <span
            key={slot.timestamp}
            className={`h-3.5 flex-1 rounded-[2px] ${style.bar}`}
            title={`${formatDateTimeKST(slot.timestamp)} · ${style.label}`}
          />
        );
      })}
    </div>
  );
}

export function SyntheticsStatusSection({
  dashboardUrl,
  initialData,
  embedded = false,
}: {
  dashboardUrl: string;
  initialData?: SyntheticsStatusData;
  embedded?: boolean;
}) {
  const [manualExpanded, setManualExpanded] = useState(false);
  const { data, error, loading, updatedAt, refetch } =
    useAdminApi<SyntheticsStatusData>("/api/admin/synthetics-status", true, initialData);

  const lastCheckedIso = updatedAt ? new Date(updatedAt).toISOString() : data?.configured ? data.fetchedAt : null;

  const activeChecks = data?.configured ? data.checks.filter((check) => check.enabled) : [];
  const failingCount = activeChecks.filter((check) => check.statusKnown && check.hasFailures).length;
  const unknownCount = activeChecks.filter((check) => !check.statusKnown).length;
  const allKnownOk =
    Boolean(data?.configured && data.metricsAvailable) &&
    activeChecks.length > 0 &&
    activeChecks.every((check) => check.statusKnown && !check.hasFailures);

  const statusDotClass = loading && !data
    ? "bg-slate-300"
    : error
      ? "bg-rose-600"
      : data?.configured === false
        ? "bg-amber-500"
        : failingCount > 0
          ? "bg-rose-600"
          : (data?.configured && (!data.metricsAvailable || unknownCount > 0))
            ? "bg-amber-500"
            : allKnownOk
              ? "bg-emerald-500"
              : "bg-slate-300";

  const headingTitle = loading && !data
    ? "사이트 접속 확인 중…"
    : error
      ? "사이트 접속 상태를 불러오지 못했습니다"
      : data?.configured === false
        ? "사이트 접속 모니터링 미설정"
        : failingCount > 0
          ? `사이트 접속 장애 ${failingCount}건 감지`
          : data?.configured && (!data.metricsAvailable || unknownCount > 0)
            ? "사이트 접속 상태 미확인"
            : allKnownOk
              ? "사이트 접속 모두 정상"
              : "사이트 접속 모니터링";

  const HeadingTag = embedded ? "h3" : "h2";
  const headingClass = embedded
    ? "text-sm font-semibold break-keep text-slate-900"
    : "text-base font-bold break-keep text-slate-900 sm:text-lg";
  const showDetails = !allKnownOk || manualExpanded;
  const hasVisibleBody = Boolean(
    (loading && !data) || error || data?.configured === false || (data?.configured && showDetails),
  );

  const canToggleDetails = Boolean(allKnownOk && data?.configured && data.checks.length > 0);

  const headerTextContent = (
    <>
      <div className="flex items-center gap-2">
        <span className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${statusDotClass}`} aria-hidden="true" />
        <HeadingTag className={headingClass}>
          {headingTitle}
        </HeadingTag>
        {canToggleDetails && (
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-slate-400 transition-transform motion-reduce:transition-none ${
              manualExpanded ? "rotate-180" : ""
            }`}
            aria-hidden="true"
          />
        )}
      </div>
      {data?.configured && lastCheckedIso && (
        <p className="mt-0.5 text-xs leading-5 tabular-nums text-slate-500">
          마지막 확인 <time dateTime={lastCheckedIso}>{formatDateTimeKST(lastCheckedIso)}</time>
        </p>
      )}
    </>
  );

  const inner = (
    <>
      <header className="flex items-center justify-between gap-3">
        {canToggleDetails ? (
          <button
            type="button"
            onClick={() => setManualExpanded((prev) => !prev)}
            aria-expanded={manualExpanded}
            aria-label={`사이트 접속 상세 내역 ${manualExpanded ? "접기" : "펼치기"}`}
            className="-my-1 -ml-1.5 min-w-0 flex-1 rounded-xl px-1.5 py-1 text-left transition-colors hover:bg-slate-100/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            {headerTextContent}
          </button>
        ) : (
          <div className="min-w-0 flex-1">{headerTextContent}</div>
        )}
        <a
          href={dashboardUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl px-2.5 py-2 text-sm font-medium break-keep text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 sm:min-h-8"
        >
          <span>Grafana</span>
          <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="sr-only"> 대시보드 (새 탭)</span>
        </a>
      </header>

      {loading && !data && <AdminLoadingSkeleton variant="table" />}
      {error && <AdminErrorState message={error} onRetry={refetch} />}
      {!error && data?.configured === false && (
        <p className="text-sm text-slate-600">
          Grafana Cloud Synthetic Monitoring 조회 설정이 필요합니다.
        </p>
      )}

      {!error && data?.configured && showDetails && (
        <>
          {!data.metricsAvailable && (
            <AdminNotice tone="warning">
              실시간 상태 지표(Prometheus)를 불러오지 못했습니다. GRAFANA_API_TOKEN 설정·권한을 확인해 주세요.
            </AdminNotice>
          )}
          {failingCount > 0 && (
            <AdminNotice tone="warning">
              활성 모니터 중 {failingCount}건에서 장애가 감지되었습니다.
            </AdminNotice>
          )}

          {data.checks.length > 0 ? (
            <ul
              aria-label="Grafana Synthetic Monitoring 목록"
              className={
                embedded
                  ? "divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200/80 bg-slate-50/40"
                  : "grid grid-cols-1 gap-3 sm:grid-cols-2"
              }
            >
              {data.checks.map((check) => {
                const uptimeLabel = formatSyntheticsUptimePct(check.uptime24hPct);
                const metaParts = [
                  formatSyntheticsFrequency(check.frequencyMs),
                  check.probes.length > 0 ? check.probes.map(shortProbeLabel).join("·") : null,
                ].filter(Boolean);

                const rowTone =
                  check.enabled && check.statusKnown && check.hasFailures
                    ? "bg-rose-50/40"
                    : check.enabled && !check.statusKnown
                      ? "bg-amber-50/30"
                      : "";

                const cardTone =
                  check.enabled && check.statusKnown && check.hasFailures
                    ? "border-rose-200 bg-rose-50/40"
                    : check.enabled && !check.statusKnown
                      ? "border-amber-200 bg-amber-50/30"
                      : "border-slate-200/80 bg-slate-50/40";

                return (
                  <li
                    key={check.id}
                    className={
                      embedded
                        ? `flex flex-col justify-between gap-2 px-3 py-2.5 ${rowTone}`
                        : `flex flex-col justify-between gap-2.5 rounded-xl border p-3.5 ${cardTone} ${
                            check.latestFailure ? "sm:col-span-2" : ""
                          }`
                    }
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 flex-1 items-center gap-2.5">
                        <CheckTypeIcon checkType={check.checkType} />
                        <div className="flex min-w-0 flex-1 items-center gap-2">
                          <StatusIndicator check={check} />
                          <p className="truncate text-sm font-semibold text-slate-900">{check.name}</p>
                        </div>
                      </div>
                      <a
                        href={check.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="-mr-2 -mt-1.5 inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-200/60 hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-blue-700 sm:-mr-1 sm:-mt-0.5 sm:min-h-8 sm:min-w-8"
                        aria-label={`Grafana에서 ${check.name} 상세 보기 (새 탭)`}
                        title="Grafana에서 상세 보기"
                      >
                        <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
                      </a>
                    </div>

                    <TimelineBar slots={check.timeline24h} />

                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs tabular-nums text-slate-500">
                      {uptimeLabel && (
                        <span
                          className={`text-sm font-bold ${
                            (check.uptime24hPct ?? 100) < 100 ? "text-amber-700" : "text-slate-900"
                          }`}
                          title="최근 24시간 정상 비율"
                        >
                          24h {uptimeLabel}
                        </span>
                      )}
                      {check.avgLatencyMs !== null && (
                        <span className="font-medium text-slate-600">{check.avgLatencyMs}ms</span>
                      )}
                      {metaParts.length > 0 && (
                        <span>
                          {(uptimeLabel || check.avgLatencyMs !== null) ? "· " : ""}
                          {metaParts.join(" · ")}
                        </span>
                      )}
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
    </>
  );

  if (embedded) {
    return (
      <section
        aria-label="사이트 접속 모니터링"
        className={hasVisibleBody ? "space-y-4 p-4 sm:p-6" : "px-4 py-3.5 sm:px-6 sm:py-4"}
      >
        {inner}
      </section>
    );
  }

  return (
    <section aria-label="사이트 접속 모니터링">
      <AdminSurface
        tone="white"
        className={`space-y-4 rounded-2xl ${hasVisibleBody ? "p-4 sm:p-6" : "px-4 py-3.5 sm:px-6 sm:py-4"}`}
      >
        {inner}
      </AdminSurface>
    </section>
  );
}

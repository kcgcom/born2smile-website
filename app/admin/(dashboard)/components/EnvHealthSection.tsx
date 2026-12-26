"use client";

import { useState } from "react";
import { Check, AlertTriangle, ChevronDown, X, Copy, CheckCheck, Minus } from "lucide-react";
import { useAdminAuthState } from "@/components/admin/AdminAuthProvider";
import { AdminSurface } from "@/components/admin/AdminChrome";
import { ENV_GROUP_LABELS, type EnvGroup } from "@/lib/dev-data";
import type { EnvVariableStatus, RuntimeEnvironment } from "@/lib/env-status";
import { adminFetchJson } from "@/lib/admin-fetch";
import { useAdminApi } from "@/app/admin/(dashboard)/components/useAdminApi";
import { AdminErrorState } from "@/app/admin/(dashboard)/components/AdminErrorState";
import { AdminLoadingSkeleton } from "@/app/admin/(dashboard)/components/AdminLoadingSkeleton";

interface EnvStatusVariable {
  key: string;
  label: string;
  configured: boolean;
  copyable: boolean;
  required: boolean;
  scope: "public" | "private";
  group: EnvGroup;
  vercelOnly?: boolean;
  status?: EnvVariableStatus;
  statusNote?: string | null;
}

interface EnvStatusData {
  runtime?: {
    environment: RuntimeEnvironment;
    label: string;
  };
  variables: EnvStatusVariable[];
  summary: {
    total: number;
    configured: number;
    missing: number;
    applicableTotal?: number;
    applicableConfigured?: number;
    satisfied?: number;
    notApplicable?: number;
    missingRequired?: number;
    missingOptional?: number;
  };
}

function getVariableStatus(v: EnvStatusVariable): EnvVariableStatus {
  if (v.status) return v.status;
  return v.configured ? "configured" : "missing";
}

function getRuntimeBadgeStyle(environment?: RuntimeEnvironment): string {
  if (environment === "production") return "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200";
  if (environment === "preview") return "bg-blue-50 text-blue-700 ring-1 ring-blue-200";
  return "bg-slate-100 text-slate-700 ring-1 ring-slate-200";
}

function formatInactiveNote(notApplicable: number, satisfied: number): string | null {
  const parts: string[] = [];
  if (notApplicable > 0) parts.push(`운영 전용 ${notApplicable}`);
  if (satisfied > 0) parts.push(`대체 충족 ${satisfied}`);
  return parts.length > 0 ? parts.join(" · ") : null;
}

function EnvSectionHeader({
  title,
  dotClass,
  runtime,
}: {
  title: string;
  dotClass: string;
  runtime?: EnvStatusData["runtime"];
}) {
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${dotClass}`} aria-hidden="true" />
          <h2 className="text-lg font-bold break-keep text-slate-900">
            {title}
          </h2>
        </div>
        {runtime && (
          <span
            aria-label={`현재 환경: ${runtime.label}`}
            className={`inline-flex shrink-0 whitespace-nowrap break-keep items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${getRuntimeBadgeStyle(runtime.environment)}`}
          >
            {runtime.label}
          </span>
        )}
      </div>
    </div>
  );
}

export function EnvHealthSection() {
  const canCopy = useAdminAuthState().access?.isOwner === true;
  const [expanded, setExpanded] = useState(false);
  const [copyState, setCopyState] = useState<{ key: string; status: "pending" | "success" | "error" } | null>(null);

  const copyEnvValue = async (key: string) => {
    setCopyState({ key, status: "pending" });
    try {
      const data = await adminFetchJson<{ value?: unknown }>(
        `/api/dev/env-value?key=${encodeURIComponent(key)}`,
      );
      const value = data?.value;
      if (typeof value !== "string" || !value) throw new Error();
      await navigator.clipboard.writeText(value);
      setCopyState({ key, status: "success" });
    } catch {
      setCopyState({ key, status: "error" });
    }
  };

  const {
    data: envData,
    loading: envLoading,
    error: envError,
    refetch: envRefetch,
  } = useAdminApi<EnvStatusData>("/api/dev/env-status");

  if (envLoading) {
    return (
      <section aria-label="환경변수 상태">
        <AdminSurface tone="white" className="space-y-3 rounded-2xl p-4 sm:p-6">
          <EnvSectionHeader title="환경변수 확인 중…" dotClass="bg-slate-300" />
          <AdminLoadingSkeleton variant="table" />
        </AdminSurface>
      </section>
    );
  }

  if (envError) {
    return (
      <section aria-label="환경변수 상태">
        <AdminSurface tone="white" className="space-y-3 rounded-2xl p-4 sm:p-6">
          <EnvSectionHeader title="환경변수 상태를 불러오지 못했습니다" dotClass="bg-rose-600" />
          <AdminErrorState compact message={envError} onRetry={envRefetch} />
        </AdminSurface>
      </section>
    );
  }

  if (!envData) return null;

  const normalizedVars = envData.variables.map((v) => ({
    ...v,
    status: getVariableStatus(v),
  }));

  const missingRequired = normalizedVars.filter((v) => v.status === "missing" && v.required);
  const hasMissingRequired = missingRequired.length > 0;
  const satisfiedCount = envData.summary.satisfied ?? normalizedVars.filter((v) => v.status === "satisfied").length;
  const notApplicableCount = envData.summary.notApplicable ?? normalizedVars.filter((v) => v.status === "not-applicable").length;
  const applicableTotal = envData.summary.applicableTotal ?? (envData.summary.total - satisfiedCount - notApplicableCount);
  const applicableConfigured = envData.summary.applicableConfigured ?? envData.summary.configured;
  const inactiveSummary = formatInactiveNote(notApplicableCount, satisfiedCount);

  return (
    <section aria-label="환경변수 상태">
      <AdminSurface tone="white" className="space-y-3 rounded-2xl p-4 sm:p-6">
        <EnvSectionHeader
          title={hasMissingRequired ? `필수 환경변수 ${missingRequired.length}건 누락` : "환경변수 모두 정상"}
          dotClass={hasMissingRequired ? "bg-rose-600" : "bg-emerald-500"}
          runtime={envData.runtime}
        />

        {/* 요약 카운트 + 아코디언 토글 */}
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          aria-label={`환경변수 상세 목록 ${expanded ? "접기" : "펼치기"}`}
          className="-mx-1.5 flex min-h-11 w-[calc(100%+0.75rem)] items-center gap-2 rounded-lg px-1.5 py-2 text-sm transition-colors hover:bg-[var(--background)]/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary-dark)]"
        >
          <span
            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
              hasMissingRequired ? "bg-rose-100 text-rose-600" : "bg-emerald-100 text-emerald-600"
            }`}
          >
            {hasMissingRequired ? (
              <AlertTriangle className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
            ) : (
              <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
            )}
          </span>
          <span className="flex-1 text-left text-slate-900">
            {hasMissingRequired ? (
              <>
                <strong className="tabular-nums text-rose-700">필수 설정 {missingRequired.length}건 누락</strong>
                <span className="ml-1.5 text-xs tabular-nums text-slate-500">
                  ({applicableConfigured}/{applicableTotal} 설정됨)
                </span>
              </>
            ) : (
              <>
                <strong className="tabular-nums">{applicableConfigured}/{applicableTotal}</strong> 설정됨
                {inactiveSummary && (
                  <span className="ml-1.5 inline-block text-xs tabular-nums text-slate-500">
                    ({inactiveSummary})
                  </span>
                )}
              </>
            )}
          </span>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-slate-500 transition-transform motion-reduce:transition-none ${expanded ? "rotate-180" : ""}`}
            aria-hidden="true"
          />
        </button>

        {/* 아코디언 상세 목록 — 서비스 그룹별 */}
        {expanded && (
          <div className="space-y-4">
            {Object.entries(ENV_GROUP_LABELS).map(([group, label]) => {
              const groupVars = normalizedVars.filter((v) => v.group === group);
              if (groupVars.length === 0) return null;

              const groupConfigured = groupVars.filter((v) => v.status === "configured").length;
              const groupRequiredMissing = groupVars.filter((v) => v.status === "missing" && v.required).length;
              const groupNotApplicable = groupVars.filter((v) => v.status === "not-applicable").length;
              const groupSatisfied = groupVars.filter((v) => v.status === "satisfied").length;
              const groupApplicableTotal = groupVars.length - groupNotApplicable - groupSatisfied;
              const groupInactiveNote = formatInactiveNote(groupNotApplicable, groupSatisfied);
              const groupHealthy = groupRequiredMissing === 0;

              return (
                <div key={group}>
                  <p className={`mb-2 flex flex-wrap items-center gap-1.5 text-xs font-semibold ${
                    groupHealthy ? "text-emerald-700" : "text-rose-700"
                  }`}>
                    <span className={`inline-flex h-4 w-4 items-center justify-center rounded-full text-[11px] ${
                      groupHealthy ? "bg-emerald-100 text-emerald-600" : "bg-rose-100 text-rose-600"
                    }`}>
                      {groupHealthy ? "✓" : groupRequiredMissing}
                    </span>
                    {label}
                    <span className="font-normal tabular-nums text-slate-500">
                      ({groupConfigured}/{groupApplicableTotal}
                      {groupInactiveNote ? ` · ${groupInactiveNote}` : ""})
                    </span>
                  </p>
                  <ul className="space-y-1.5">
                    {groupVars.map((v) => {
                      const isConfigured = v.status === "configured";
                      const isRequiredMissing = v.status === "missing" && v.required;
                      const isCopying = copyState?.key === v.key;

                      const rowBg = isConfigured
                        ? "bg-slate-50/70"
                        : isRequiredMissing
                          ? "bg-rose-50"
                          : "bg-slate-50";

                      const iconStyle = isConfigured
                        ? "bg-emerald-100 text-emerald-600"
                        : isRequiredMissing
                          ? "bg-rose-100 text-rose-600"
                          : "bg-slate-200/80 text-slate-500";

                      const badgeStyle = isConfigured
                        ? v.scope === "public" ? "bg-blue-100 text-blue-700" : "bg-white/90 text-slate-600 ring-1 ring-slate-200/80"
                        : isRequiredMissing
                          ? "bg-rose-100 text-rose-700"
                          : "bg-slate-200/70 text-slate-600";

                      const badgeLabel = isConfigured
                        ? (v.scope === "public" ? "공개" : "서버 전용")
                        : isRequiredMissing
                          ? (v.statusNote ?? "필수 누락")
                          : (v.statusNote ?? "선택 미설정");

                      return (
                        <li
                          key={v.key}
                          className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs sm:py-1.5 ${rowBg}`}
                        >
                          <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${iconStyle}`}>
                            {isConfigured ? (
                              <Check className="h-2.5 w-2.5" strokeWidth={3} aria-hidden="true" />
                            ) : isRequiredMissing ? (
                              <X className="h-2.5 w-2.5" strokeWidth={3} aria-hidden="true" />
                            ) : (
                              <Minus className="h-2.5 w-2.5" strokeWidth={3} aria-hidden="true" />
                            )}
                          </span>
                          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-0.5 sm:items-baseline sm:gap-x-2">
                            <span className="order-1 font-medium text-[var(--foreground)]">{v.label}</span>
                            <span className={`order-2 shrink-0 whitespace-nowrap break-keep rounded-md px-1.5 py-0.5 text-[11px] font-medium sm:order-4 sm:ml-auto sm:px-2 ${badgeStyle}`}>
                              {badgeLabel}
                            </span>
                            <code className="order-3 basis-full break-all font-mono text-[11px] leading-4 text-slate-500 sm:order-2 sm:basis-auto">
                              {v.key}
                            </code>
                            {isCopying && (
                              <span
                                role="status"
                                className={`order-4 basis-full text-[11px] font-medium sm:order-3 sm:basis-auto ${copyState.status === "error" ? "text-rose-700" : "text-emerald-800"}`}
                              >
                                {copyState.status === "success" ? "복사 완료" : copyState.status === "error" ? "복사 실패" : "복사 중…"}
                              </span>
                            )}
                          </div>
                          {isConfigured && v.copyable && canCopy && (
                            <button
                              type="button"
                              onClick={() => copyEnvValue(v.key)}
                              disabled={copyState?.status === "pending"}
                              aria-label={`${v.label} 값 복사`}
                              title="값 복사"
                              className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-white/80 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary-dark)] disabled:opacity-50 sm:min-h-8 sm:min-w-8"
                            >
                              {isCopying && copyState.status === "success" ? (
                                <CheckCheck className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                              ) : (
                                <Copy className="h-4 w-4" aria-hidden="true" />
                              )}
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </div>
        )}

        {/* 미설정 키 목록 (아코디언 닫혀있을 때만 1줄 표시) */}
        {!expanded && hasMissingRequired && (
          <p className="text-xs text-rose-700">
            누락 키: {missingRequired.map((v) => v.key).join(", ")}
          </p>
        )}
      </AdminSurface>
    </section>
  );
}

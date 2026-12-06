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

function EnvSectionHeader({ runtime }: { runtime?: EnvStatusData["runtime"] }) {
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="env-health-heading" className="text-base font-bold text-slate-900">
          환경변수 상태
        </h2>
        {runtime && (
          <span
            aria-label={`현재 환경: ${runtime.label}`}
            className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${getRuntimeBadgeStyle(runtime.environment)}`}
          >
            {runtime.label}
          </span>
        )}
      </div>
      <p className="mt-1 text-xs leading-5 text-slate-600">
        현재 실행 환경 기준으로 외부 서비스 연동 설정 여부를 확인하고 값을 복사합니다.
      </p>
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
      <section aria-labelledby="env-health-heading">
        <AdminSurface tone="white" className="space-y-3 rounded-2xl p-4 sm:p-6">
          <EnvSectionHeader />
          <AdminLoadingSkeleton variant="table" />
        </AdminSurface>
      </section>
    );
  }

  if (envError) {
    return (
      <section aria-labelledby="env-health-heading">
        <AdminSurface tone="white" className="space-y-3 rounded-2xl p-4 sm:p-6">
          <EnvSectionHeader />
          <AdminErrorState message={envError} onRetry={envRefetch} />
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
    <section aria-labelledby="env-health-heading">
      <AdminSurface tone="white" className="space-y-3 rounded-2xl p-4 sm:p-6">
        <EnvSectionHeader runtime={envData.runtime} />

        {/* 요약 카운트 + 아코디언 토글 */}
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          aria-label={`환경변수 상세 목록 ${expanded ? "접기" : "펼치기"}`}
          className="-mx-1.5 flex min-h-11 w-[calc(100%+0.75rem)] items-center gap-2 rounded-xl px-1.5 py-2 text-sm transition-colors hover:bg-[var(--background)]/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary-dark)]"
        >
          <span
            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
              hasMissingRequired ? "bg-red-100 text-red-600" : "bg-green-100 text-green-600"
            }`}
          >
            {hasMissingRequired ? (
              <AlertTriangle className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
            ) : (
              <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
            )}
          </span>
          <span className="flex-1 text-left text-[var(--foreground)]">
            {hasMissingRequired ? (
              <>
                <strong className="text-red-700">필수 설정 {missingRequired.length}건 누락</strong>
                <span className="ml-1.5 text-xs text-[var(--muted)]">
                  ({applicableConfigured}/{applicableTotal} 설정됨)
                </span>
              </>
            ) : (
              <>
                <strong>{applicableConfigured}/{applicableTotal}</strong> 설정됨
                {inactiveSummary && (
                  <span className="ml-1.5 inline-block text-xs text-[var(--muted)]">
                    ({inactiveSummary})
                  </span>
                )}
              </>
            )}
          </span>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-[var(--muted)] transition-transform ${expanded ? "rotate-180" : ""}`}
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
                    groupHealthy ? "text-green-700" : "text-red-700"
                  }`}>
                    <span className={`inline-flex h-4 w-4 items-center justify-center rounded-full text-[11px] ${
                      groupHealthy ? "bg-green-100 text-green-600" : "bg-red-100 text-red-600"
                    }`}>
                      {groupHealthy ? "✓" : groupRequiredMissing}
                    </span>
                    {label}
                    <span className="font-normal text-[var(--muted)]">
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
                        ? "bg-green-50"
                        : isRequiredMissing
                          ? "bg-red-50"
                          : "bg-slate-50";

                      const iconStyle = isConfigured
                        ? "bg-green-100 text-green-600"
                        : isRequiredMissing
                          ? "bg-red-100 text-red-600"
                          : "bg-slate-200/80 text-slate-500";

                      const badgeStyle = isConfigured
                        ? v.scope === "public" ? "bg-blue-100 text-blue-700" : "bg-white/90 text-slate-600 ring-1 ring-slate-200/80"
                        : isRequiredMissing
                          ? "bg-red-100 text-red-700"
                          : "bg-slate-200/70 text-slate-600";

                      const badgeLabel = isConfigured
                        ? v.scope
                        : isRequiredMissing
                          ? (v.statusNote ?? "필수 누락")
                          : (v.statusNote ?? "선택 미설정");

                      return (
                        <li
                          key={v.key}
                          className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs sm:py-1 ${rowBg}`}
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
                          <div className="min-w-0 flex-1 sm:flex sm:flex-wrap sm:items-baseline sm:gap-x-2">
                            <div className="flex flex-wrap items-center gap-1.5 sm:contents">
                              <span className="font-medium text-[var(--foreground)]">{v.label}</span>
                              <span className={`shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-medium sm:hidden ${badgeStyle}`}>
                                {badgeLabel}
                              </span>
                            </div>
                            <code className="mt-0.5 block break-all font-mono text-[11px] leading-4 text-[var(--muted)] sm:mt-0">
                              {v.key}
                            </code>
                            {isCopying && (
                              <span
                                role="status"
                                className={`mt-0.5 block text-[11px] font-medium sm:mt-0 ${copyState.status === "error" ? "text-red-700" : "text-green-800"}`}
                              >
                                {copyState.status === "success" ? "복사 완료" : copyState.status === "error" ? "복사 실패" : "복사 중…"}
                              </span>
                            )}
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            {isConfigured && v.copyable && canCopy && (
                              <button
                                type="button"
                                onClick={() => copyEnvValue(v.key)}
                                disabled={copyState?.status === "pending"}
                                aria-label={`${v.label} 값 복사`}
                                title="값 복사"
                                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-[var(--muted)] transition-colors hover:bg-white/80 hover:text-[var(--foreground)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary-dark)] disabled:opacity-50 sm:min-h-8 sm:min-w-8"
                              >
                                {isCopying && copyState.status === "success" ? (
                                  <CheckCheck className="h-4 w-4 text-green-600" aria-hidden="true" />
                                ) : (
                                  <Copy className="h-4 w-4" aria-hidden="true" />
                                )}
                              </button>
                            )}
                            <span className={`hidden shrink-0 rounded-md px-2 py-0.5 text-[11px] font-medium sm:inline-flex ${badgeStyle}`}>
                              {badgeLabel}
                            </span>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </div>
        )}

        {/* 미설정 경고 (아코디언 닫혀있을 때만 표시) */}
        {!expanded && hasMissingRequired && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2">
            <p className="text-xs font-semibold text-red-700">
              필수 환경변수 미설정 ({missingRequired.length}건)
            </p>
            <p className="mt-1 text-xs text-red-600">
              {missingRequired.map((v) => v.key).join(", ")}
            </p>
          </div>
        )}
      </AdminSurface>
    </section>
  );
}

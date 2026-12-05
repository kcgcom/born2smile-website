"use client";
import { useAdminAuthState } from "@/components/admin/AdminAuthProvider";

import { useState } from "react";
import { Check, AlertTriangle, ChevronDown, X, Copy, CheckCheck } from "lucide-react";
import { AdminSurface } from "@/components/admin/AdminChrome";
import { ENV_GROUP_LABELS, type EnvGroup } from "@/lib/dev-data";
import { adminFetchJson } from "@/lib/admin-fetch";
import { useAdminApi } from "@/app/admin/(dashboard)/components/useAdminApi";
import { AdminErrorState } from "@/app/admin/(dashboard)/components/AdminErrorState";
import { AdminLoadingSkeleton } from "@/app/admin/(dashboard)/components/AdminLoadingSkeleton";

// -------------------------------------------------------------
// 환경변수 API 응답 타입
// -------------------------------------------------------------

interface EnvStatusVariable {
  key: string;
  label: string;
  configured: boolean;
  copyable: boolean;
  required: boolean;
  scope: "public" | "private";
  group: EnvGroup;
}

interface EnvStatusData {
  variables: EnvStatusVariable[];
  summary: {
    total: number;
    configured: number;
    missing: number;
  };
}

// -------------------------------------------------------------
// 환경변수 건강 상태 섹션
// -------------------------------------------------------------

function EnvHealthSection() {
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
      <AdminSurface tone="white" className="rounded-2xl p-6">
        <h3 className="mb-3 text-sm font-semibold text-[var(--foreground)]">
          환경변수 상태
        </h3>
        <AdminLoadingSkeleton variant="table" />
      </AdminSurface>
    );
  }

  if (envError) {
    return (
      <AdminSurface tone="white" className="rounded-2xl p-6">
        <h3 className="mb-3 text-sm font-semibold text-[var(--foreground)]">
          환경변수 상태
        </h3>
        <AdminErrorState message={envError} onRetry={envRefetch} />
      </AdminSurface>
    );
  }

  if (!envData) return null;

  const missingRequired = envData.variables.filter((v) => v.required && !v.configured);
  const hasMissingRequired = missingRequired.length > 0;

  return (
    <AdminSurface tone="white" className="rounded-2xl p-5">
      <h3 className="mb-3 text-sm font-semibold text-[var(--foreground)]">
        환경변수 상태
      </h3>

      {/* 요약 카운트 + 아코디언 토글 */}
      <button
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        aria-label={`환경변수 상세 목록 ${expanded ? "접기" : "펼치기"}`}
                className="mb-3 flex w-full items-center gap-2 rounded-lg px-1 py-1.5 text-sm transition-colors hover:bg-[var(--background)]/80"
      >
        <span
          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
            hasMissingRequired ? "bg-amber-100 text-amber-600" : "bg-green-100 text-green-600"
          }`}
        >
          {hasMissingRequired ? (
            <AlertTriangle className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
          ) : (
            <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
          )}
        </span>
        <span className="flex-1 text-left text-[var(--foreground)]">
          <strong>{envData.summary.configured}/{envData.summary.total}</strong> 설정됨
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[var(--muted)] transition-transform ${expanded ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </button>

      {/* 아코디언 상세 목록 — 서비스 그룹별 */}
      {expanded && (
        <div className="mb-3 space-y-3">
          {Object.entries(ENV_GROUP_LABELS).map(([group, label]) => {
            const groupVars = envData.variables.filter((v) => v.group === group);
            if (groupVars.length === 0) return null;
            const groupConfigured = groupVars.filter((v) => v.configured).length;
            const allConfigured = groupConfigured === groupVars.length;

            return (
              <div key={group}>
                <p className={`mb-1.5 flex items-center gap-1.5 text-xs font-semibold ${
                  allConfigured ? "text-green-700" : "text-[var(--foreground)]"
                }`}>
                  <span className={`inline-flex h-4 w-4 items-center justify-center rounded-full text-[11px] ${
                    allConfigured ? "bg-green-100 text-green-600" : "bg-amber-100 text-amber-600"
                  }`}>
                    {allConfigured ? "✓" : groupVars.length - groupConfigured}
                  </span>
                  {label}
                  <span className="font-normal text-[var(--muted)]">
                    ({groupConfigured}/{groupVars.length})
                  </span>
                </p>
                <ul className="space-y-1">
                  {groupVars.map((v) => (
                    <li
                      key={v.key}
                      className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs ${
                        v.configured ? "bg-green-50" : v.required ? "bg-red-50" : "bg-amber-50"
                      }`}
                    >
                      <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${
                        v.configured
                          ? "bg-green-100 text-green-600"
                          : v.required
                            ? "bg-red-100 text-red-600"
                            : "bg-amber-100 text-amber-600"
                      }`}>
                        {v.configured ? (
                          <Check className="h-2.5 w-2.5" strokeWidth={3} aria-hidden="true" />
                        ) : (
                          <X className="h-2.5 w-2.5" strokeWidth={3} aria-hidden="true" />
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="font-medium text-[var(--foreground)]">{v.label}</span>
                        <span className="ml-1.5 break-all text-[var(--muted)]">({v.key})</span>
                      </span>
                      {v.configured && v.copyable && canCopy && (
                        <div className="flex shrink-0 flex-col items-end">
                          <button
                            type="button"
                            onClick={() => copyEnvValue(v.key)}
                            disabled={copyState?.status === "pending"}
                            aria-label={`${v.label} 값 복사`}
                            title="값 복사"
                            className="rounded p-1 text-[var(--muted)] transition-colors hover:bg-[var(--background)] hover:text-[var(--foreground)] disabled:opacity-50"
                          >
                            {copyState?.key === v.key && copyState.status === "success" ? (
                              <CheckCheck className="h-3.5 w-3.5 text-green-600" aria-hidden="true" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                          </button>
                          <span role="status" className={copyState?.status === "error" ? "text-red-700" : "text-green-800"}>
                            {copyState?.key === v.key && (copyState.status === "success" ? "복사 완료" : copyState.status === "error" ? "복사 실패" : "복사 중…")}
                          </span>
                        </div>
                      )}
                      <span className={`shrink-0 rounded px-1.5 py-0.5 text-[11px] font-medium ${
                        v.configured
                          ? v.scope === "public" ? "bg-blue-100 text-blue-700" : "bg-[var(--background)] text-[var(--muted)]"
                          : v.required ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-700"
                      }`}>
                        {v.configured ? v.scope : v.required ? "필수" : "선택"}
                      </span>
                    </li>
                  ))}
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
  );
}

// -------------------------------------------------------------
// 개발 참고 탭 (환경변수 상태)
// -------------------------------------------------------------

export function ProjectTab() {
  return (
    <div className="space-y-6">
      <EnvHealthSection />
    </div>
  );
}

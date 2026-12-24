"use client";

import { useState } from "react";
import { LogOut, ShieldCheck } from "lucide-react";
import { AdminActionButton, AdminPill, AdminSurface } from "@/components/admin/AdminChrome";
import { useAdminAuthState } from "@/components/admin/AdminAuthProvider";
import { adminMutateJson } from "@/lib/admin-fetch";

export function SessionSecurityCard() {
  const { user, sessionMode } = useAdminAuthState();
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: "success" | "error"; message: string } | null>(null);

  const sessionLabel = sessionMode === "trusted"
    ? "개인 기기 · 30일 자동 연장"
    : sessionMode === "short"
      ? "일반 세션 · 브라우저 종료 / 최대 4시간"
      : "관리자 세션";

  async function handleRevokeOthers() {
    setPending(true);
    setFeedback(null);
    try {
      await adminMutateJson<{ revokedBefore: number }>(
        "/api/admin/auth/revoke-others",
        "POST",
        undefined,
        "다른 기기 로그아웃을 처리하지 못했습니다.",
      );
      setConfirming(false);
      setFeedback({
        tone: "success",
        message: "현재 기기를 제외한 모든 브라우저·기기의 관리자 세션을 만료했습니다.",
      });
    } catch (error) {
      setFeedback({
        tone: "error",
        message: error instanceof Error ? error.message : "다른 기기 로그아웃을 처리하지 못했습니다.",
      });
    } finally {
      setPending(false);
    }
  }

  return (
    <section role="region" aria-label="로그인 세션 보안">
      <AdminSurface tone="white" className="rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <ShieldCheck className="h-4.5 w-4.5 shrink-0 text-[var(--color-primary)]" aria-hidden="true" />
                로그인 세션 보안
              </h2>
              <AdminPill tone={sessionMode === "trusted" ? "sky" : "white"}>
                {sessionLabel}
              </AdminPill>
            </div>
            <p className="text-sm leading-6 text-slate-600">
              휴대폰 분실이나 공용 PC 로그아웃을 잊었을 때, 현재 기기를 제외한 모든 브라우저·기기의 관리자 세션을 즉시 만료시킵니다.
            </p>
            {user?.email && (
              <p className="break-all text-xs text-slate-500">
                현재 로그인 계정: {user.email}
              </p>
            )}
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {!confirming ? (
              <AdminActionButton
                type="button"
                tone="danger"
                onClick={() => {
                  setFeedback(null);
                  setConfirming(true);
                }}
                disabled={pending}
                className="min-h-11 px-4 text-sm"
              >
                <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                다른 모든 기기에서 로그아웃
              </AdminActionButton>
            ) : (
              <>
                <AdminActionButton
                  type="button"
                  tone="danger"
                  onClick={handleRevokeOthers}
                  disabled={pending}
                  className="min-h-11 px-4 text-sm"
                >
                  {pending ? "처리 중…" : "지금 모든 다른 기기 로그아웃"}
                </AdminActionButton>
                <AdminActionButton
                  type="button"
                  tone="dark"
                  onClick={() => setConfirming(false)}
                  disabled={pending}
                  className="min-h-11 px-4 text-sm"
                >
                  취소
                </AdminActionButton>
              </>
            )}
          </div>
        </div>

        {feedback && (
          <p
            role={feedback.tone === "error" ? "alert" : "status"}
            className={`mt-4 rounded-xl border px-4 py-3 text-sm leading-6 ${
              feedback.tone === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-red-200 bg-red-50 text-red-800"
            }`}
          >
            {feedback.message}
          </p>
        )}
      </AdminSurface>
    </section>
  );
}

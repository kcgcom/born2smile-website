"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { ShieldCheck } from "lucide-react";
import { AdminActionButton, AdminSurface } from "@/components/admin/AdminChrome";
import { ADMIN_HOME } from "@/lib/admin-access";
import { fetchAdminSession } from "@/lib/admin-auth";
import { CLINIC } from "@/lib/constants";

const ERROR_MESSAGES: Record<string, string> = {
  unauthorized: "등록된 관리자 계정이 아닙니다. 원장 Google 계정으로 로그인해 주세요.",
  cancelled: "Google 로그인이 취소되었습니다.",
  state: "로그인 요청이 만료되었거나 유효하지 않습니다. 다시 시도해 주세요.",
  config: "관리자 Google 로그인 설정이 완료되지 않았습니다. 환경변수를 확인해 주세요.",
  failed: "Google 로그인에 실패했습니다. 잠시 후 다시 시도해 주세요.",
};

const subscribeNoop = () => () => {};

function readLocationSearch(): string {
  return typeof window === "undefined" ? "" : window.location.search;
}

function getSafeNextPath(raw: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/admin")) return null;
  if (trimmed.startsWith("//") || trimmed.includes("\\")) return null;
  if (trimmed === "/admin/login" || trimmed.startsWith("/admin/login?")) return null;
  if (trimmed !== "/admin" && !trimmed.startsWith("/admin/")) return null;
  return trimmed;
}

export function WorkspaceLogin() {
  const locationSearch = useSyncExternalStore(subscribeNoop, readLocationSearch, () => "");
  const params = new URLSearchParams(locationSearch);
  const urlErrorCode = params.get("error");
  const nextPath = getSafeNextPath(params.get("next"));

  const [dismissedError, setDismissedError] = useState(false);
  const [loading, setLoading] = useState(false);
  const [sessionChecked, setSessionChecked] = useState(false);
  const [rememberDevice, setRememberDevice] = useState(false);

  const error = !dismissedError && urlErrorCode
    ? (ERROR_MESSAGES[urlErrorCode] ?? ERROR_MESSAGES.failed)
    : null;
  const checking = !urlErrorCode && !sessionChecked;

  useEffect(() => {
    if (urlErrorCode) return;
    let cancelled = false;

    (async () => {
      const result = await fetchAdminSession();
      if (cancelled) return;

      if (result.status === "authenticated" && result.access.isOwner) {
        try {
          localStorage.setItem("born2smile-admin", "1");
        } catch {
          // ignore storage failures
        }
        window.location.replace(nextPath ?? ADMIN_HOME.operations);
        return;
      }

      setSessionChecked(true);
    })();

    return () => {
      cancelled = true;
    };
  }, [nextPath, urlErrorCode]);

  const handleLogin = () => {
    setDismissedError(true);
    setLoading(true);
    const loginUrl = new URL("/api/admin/auth/login", window.location.origin);
    if (rememberDevice) {
      loginUrl.searchParams.set("remember", "1");
    }
    if (nextPath) {
      loginUrl.searchParams.set("next", nextPath);
    }
    window.location.assign(loginUrl.toString());
  };

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[linear-gradient(180deg,#eef4ff_0%,#f8fafc_55%,#f8fafc_100%)]">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-[var(--border)] border-t-[var(--color-primary)]" />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[linear-gradient(180deg,#eef4ff_0%,#f8fafc_55%,#f8fafc_100%)] px-4">
      <AdminSurface
        tone="white"
        className="w-full max-w-md rounded-[1.75rem] border-white/70 bg-white/92 p-8 shadow-[0_18px_40px_rgba(15,23,42,0.10)] backdrop-blur-sm"
      >
        <div className="mb-8 text-center">
          <div className="mb-4 flex justify-center">
            <span className="grid h-14 w-14 place-items-center rounded-2xl bg-blue-50 text-[var(--color-primary)]">
              <ShieldCheck aria-hidden="true" className="h-7 w-7" />
            </span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-[var(--foreground)]">{CLINIC.name}</h1>
          <p className="mt-2 text-base font-medium text-slate-600">관리자 전용</p>
        </div>

        {error && (
          <div role="alert" className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm leading-6 text-red-700">
            {error}
          </div>
        )}

        <label className="mb-4 flex cursor-pointer items-start gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/80 px-4 py-3 text-left transition-colors hover:bg-slate-100/80">
          <input
            type="checkbox"
            checked={rememberDevice}
            onChange={(event) => setRememberDevice(event.target.checked)}
            className="mt-0.5 h-5 w-5 shrink-0 rounded border-slate-300 text-[var(--color-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]"
          />
          <span className="text-sm leading-5 text-slate-700">
            <span className="block font-semibold text-slate-900">이 기기에서 로그인 유지 (개인 기기 전용)</span>
            <span className="mt-1 block text-xs leading-5 text-slate-500">
              체크 시 30일간 자동 연장됩니다. 해제 시 브라우저를 닫거나 4시간 후 만료되며, 공용 PC에서는 시크릿 창 사용을 권장합니다.
            </span>
          </span>
        </label>

        <AdminActionButton
          onClick={handleLogin}
          disabled={loading}
          tone="primary"
          className="mt-2 w-full justify-center rounded-2xl px-4 py-3.5 text-base shadow-md shadow-blue-950/15"
        >
          <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"
              fill="#4285F4"
            />
            <path
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              fill="#34A853"
            />
            <path
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              fill="#FBBC05"
            />
            <path
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              fill="#EA4335"
            />
          </svg>
          {loading ? "Google 로그인으로 이동 중..." : "Google 로그인"}
        </AdminActionButton>

        <div className="mt-4 text-center text-sm text-slate-500">
          등록된 관리자 계정만 접근 가능합니다
        </div>
      </AdminSurface>
    </div>
  );
}

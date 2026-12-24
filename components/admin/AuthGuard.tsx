"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { LogIn, ShieldAlert } from "lucide-react";
import { AdminActionButton, AdminSurface } from "@/components/admin/AdminChrome";
import { useAdminAuthState } from "@/components/admin/AdminAuthProvider";
import { signOutAdmin } from "@/lib/admin-auth";

function buildAdminLoginHref(pathname: string | null): string {
  if (!pathname || pathname === "/admin" || pathname === "/admin/login") {
    return "/admin/login";
  }
  const search = typeof window !== "undefined" ? window.location.search : "";
  return `/admin/login?next=${encodeURIComponent(`${pathname}${search}`)}`;
}

export function AuthGuard({
  children,
}: {
  children: React.ReactNode;
}) {
  const { access, loading, authError, sessionExpired, user, refreshSession } = useAdminAuthState();
  const pathname = usePathname();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);
  const allowed = Boolean(access?.isOwner);

  const navigateToLogin = useCallback(() => {
    router.replace(buildAdminLoginHref(pathname));
  }, [pathname, router]);

  useEffect(() => {
    if (!loading && !authError && !user) {
      navigateToLogin();
    }
  }, [loading, authError, navigateToLogin, user]);

  async function handleSwitchAccount() {
    setSigningOut(true);
    try {
      await signOutAdmin();
    } finally {
      router.replace("/admin/login");
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[linear-gradient(180deg,#eef4ff_0%,#f8fafc_55%,#f8fafc_100%)]">
        <div className="flex flex-col items-center gap-4">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-[var(--border)] border-t-[var(--color-primary)]" />
          <p className="text-base font-medium text-slate-600">관리자 권한 확인 중...</p>
        </div>
      </div>
    );
  }

  if (authError && !allowed) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[linear-gradient(180deg,#eef4ff_0%,#f8fafc_55%,#f8fafc_100%)] px-4">
        <AdminSurface tone="white" className="mx-4 max-w-md rounded-[1.75rem] border-white/70 bg-white/92 p-8 text-center shadow-[0_18px_40px_rgba(15,23,42,0.10)] backdrop-blur-sm">
          <div className="mb-4 flex justify-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
              <ShieldAlert className="h-6 w-6" aria-hidden="true" />
            </span>
          </div>
          <h1 className="mb-2 text-xl font-bold text-[var(--foreground)]">인증 상태를 확인하지 못했습니다</h1>
          <p className="mb-6 text-sm leading-6 text-slate-600">일시적인 네트워크 또는 서버 응답 지연일 수 있습니다. 잠시 후 다시 시도해 주세요.</p>
          <div className="flex justify-center gap-2">
            <AdminActionButton onClick={refreshSession} tone="primary" className="px-5 py-3">
              다시 확인
            </AdminActionButton>
            <AdminActionButton onClick={navigateToLogin} tone="dark" className="px-5 py-3">
              로그인 화면
            </AdminActionButton>
          </div>
        </AdminSurface>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  if (!allowed) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[linear-gradient(180deg,#eef4ff_0%,#f8fafc_55%,#f8fafc_100%)] px-4">
        <AdminSurface tone="white" className="mx-4 max-w-md rounded-[1.75rem] border-white/70 bg-white/92 p-8 text-center shadow-[0_18px_40px_rgba(15,23,42,0.10)] backdrop-blur-sm">
          <div className="mb-4 flex justify-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
              <ShieldAlert className="h-6 w-6" aria-hidden="true" />
            </span>
          </div>
          <h1 className="mb-2 text-xl font-bold text-[var(--foreground)]">접근 권한 없음</h1>
          <p className="mb-2 text-sm font-medium text-slate-600">등록된 관리자 계정이 아닙니다.</p>
          {user.email && (
            <p className="mb-6 text-sm leading-6 text-slate-500">현재 로그인 계정: {user.email}</p>
          )}
          <AdminActionButton
            onClick={handleSwitchAccount}
            disabled={signingOut}
            tone="primary"
            className="px-6 py-3"
          >
            {signingOut ? "로그아웃 중…" : "다른 계정으로 로그인"}
          </AdminActionButton>
        </AdminSurface>
      </div>
    );
  }

  return (
    <>
      {sessionExpired && (
        <div
          role="alert"
          className="sticky top-0 z-50 border-b border-amber-300 bg-amber-50/95 px-4 py-3 text-amber-950 backdrop-blur-sm"
        >
          <div className="mx-auto flex max-w-7xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5 text-sm leading-6">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
              <p>
                관리자 세션이 만료되었거나 다른 기기에서 로그아웃되었습니다. 작성 중인 내용을 보관한 뒤 다시 로그인해 주세요.
              </p>
            </div>
            <AdminActionButton
              type="button"
              onClick={navigateToLogin}
              tone="primary"
              className="min-h-10 shrink-0 px-4 py-2 text-sm"
            >
              <LogIn className="h-4 w-4 shrink-0" aria-hidden="true" />
              다시 로그인
            </AdminActionButton>
          </div>
        </div>
      )}
      {children}
    </>
  );
}

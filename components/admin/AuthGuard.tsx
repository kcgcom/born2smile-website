"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { AdminActionButton, AdminSurface } from "@/components/admin/AdminChrome";
import { useAdminAuthState } from "@/components/admin/AdminAuthProvider";

export function AuthGuard({
  children,
}: {
  children: React.ReactNode;
}) {
  const { access, loading, authError, user, refreshSession } = useAdminAuthState();
  const router = useRouter();
  const login = "/admin/login";
  const allowed = Boolean(access?.isOwner);

  useEffect(() => {
    if (!loading && !authError && !user) {
      router.replace(login);
    }
  }, [loading, authError, login, router, user]);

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
            <AdminActionButton onClick={() => router.replace(login)} tone="dark" className="px-5 py-3">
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
            onClick={() => {
              import("@/lib/admin-auth").then(({ signOutAdmin }) => signOutAdmin());
              router.replace(login);
            }}
            tone="primary"
            className="px-6 py-3"
          >
            다른 계정으로 로그인
          </AdminActionButton>
        </AdminSurface>
      </div>
    );
  }

  return <>{children}</>;
}

// =============================================================
// 관리자 인증 모듈
// Next.js 자체 Google OAuth + 서명 HttpOnly 세션 쿠키 기반
// =============================================================

import type { AdminAccess } from "./admin-access";
import type { AdminSessionMode } from "./admin-session";

export type AdminSessionCheckResult =
  | {
    status: "authenticated";
    email?: string;
    access: AdminAccess;
    sessionMode: AdminSessionMode | null;
  }
  | { status: "unauthenticated" }
  | { status: "error" };

export function clearClientAdminState(): void {
  try {
    localStorage.removeItem("born2smile-admin");
  } catch {
    // ignore storage failures
  }
  try {
    for (const key of Object.keys(sessionStorage)) {
      if (key.startsWith("swr:v2:") || key.startsWith("born2smile-admin-")) {
        sessionStorage.removeItem(key);
      }
    }
  } catch {
    // ignore storage failures
  }
}

/** 서버 API(/api/admin/auth-check)를 통해 현재 쿠키 세션과 관리자 권한을 확인한다. */
export async function fetchAdminSession(): Promise<AdminSessionCheckResult> {
  try {
    const response = await fetch("/api/admin/auth-check", {
      credentials: "same-origin",
      cache: "no-store",
    });

    if (response.status === 401 || response.status === 403) {
      return { status: "unauthenticated" };
    }
    if (!response.ok) {
      return { status: "error" };
    }

    const body = (await response.json()) as {
      email?: unknown;
      access?: { isOwner?: unknown };
      sessionMode?: unknown;
    };

    if (typeof body.access?.isOwner !== "boolean") {
      return { status: "unauthenticated" };
    }

    return {
      status: "authenticated",
      email: typeof body.email === "string" ? body.email : undefined,
      access: { isOwner: body.access.isOwner },
      sessionMode: body.sessionMode === "short" || body.sessionMode === "trusted" ? body.sessionMode : null,
    };
  } catch {
    return { status: "error" };
  }
}

/** 하위 호환 헬퍼: 현재 세션의 AdminAccess만 반환한다. */
export async function fetchAdminAccess(): Promise<AdminAccess | null> {
  const result = await fetchAdminSession();
  return result.status === "authenticated" ? result.access : null;
}

/** 로그아웃: 서버 HttpOnly 세션 쿠키 및 브라우저 관리자 상태 정리 */
export async function signOutAdmin(): Promise<{ error: Error | null }> {
  try {
    const response = await fetch("/api/admin/auth/logout", {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
    });
    if (!response.ok) {
      return { error: new Error(`Logout failed (${response.status})`) };
    }
    clearClientAdminState();
    return { error: null };
  } catch (error) {
    return { error: error instanceof Error ? error : new Error("Logout failed") };
  }
}

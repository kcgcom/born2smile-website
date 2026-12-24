import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAdminAccess } from "./admin-role-server";
import {
  ADMIN_SESSION_COOKIE_NAME,
  sanitizeAdminReturnTo,
  verifyAdminSessionToken,
} from "./admin-session";
import { isAdminSessionRevoked } from "./admin-session-revocation";

/**
 * 서버 컴포넌트에서 현재 요청이 관리자인지 확인합니다.
 * 서명된 HttpOnly 세션 쿠키를 로컬에서 검증하고 회수 여부·ADMIN_EMAILS 화이트리스트를 대조합니다.
 * React.cache로 감싸 같은 렌더링 패스(layout + page) 내 중복 검증을 방지합니다.
 */
export const getAdminAccessServer = cache(async () => {
  try {
    const cookieStore = await cookies();
    const rawToken = cookieStore.get(ADMIN_SESSION_COOKIE_NAME)?.value;
    const session = verifyAdminSessionToken(rawToken);
    if (!session) return null;
    if (await isAdminSessionRevoked(session)) return null;
    return getAdminAccess(session.email);
  } catch {
    return null;
  }
});

export async function getIsAdminServer(): Promise<boolean> {
  return (await getAdminAccessServer())?.isOwner === true;
}

/**
 * 보호된 관리자 레이아웃·페이지에서 소유자 권한을 강제합니다.
 * 미인증/비소유자 요청은 ?next= 복귀 경로를 보존해 /admin/login으로 리다이렉트합니다.
 */
export async function requireAdminServer(nextPath?: string) {
  const access = await getAdminAccessServer();
  if (!access?.isOwner) {
    let rawNext = nextPath ?? null;
    if (!rawNext) {
      try {
        const headerStore = await headers();
        rawNext = headerStore.get("x-admin-pathname");
      } catch {
        rawNext = null;
      }
    }
    const safeNext = rawNext ? sanitizeAdminReturnTo(rawNext) : null;
    redirect(safeNext ? `/admin/login?next=${encodeURIComponent(safeNext)}` : "/admin/login");
  }
  return access;
}

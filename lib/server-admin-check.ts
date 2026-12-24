import { cookies } from "next/headers";
import { getAdminAccess } from "./admin-role-server";
import { ADMIN_SESSION_COOKIE_NAME, verifyAdminSessionToken } from "./admin-session";
import { isAdminSessionRevoked } from "./admin-session-revocation";

/**
 * 서버 컴포넌트에서 현재 요청이 관리자인지 확인합니다.
 * 서명된 HttpOnly 세션 쿠키를 로컬에서 검증하고 회수 여부·ADMIN_EMAILS 화이트리스트를 대조합니다.
 */
export async function getAdminAccessServer() {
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
}

export async function getIsAdminServer(): Promise<boolean> {
  return (await getAdminAccessServer())?.isOwner === true;
}

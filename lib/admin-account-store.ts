import { getAdminAccess } from "./admin-role-server";
import type { AdminAccess } from "./admin-access";

/**
 * 웹사이트 관리자 권한은 원장 이메일 화이트리스트(ADMIN_EMAILS)만 허용합니다.
 * 직원 계정·업무는 원내 로컬 운영 플랫폼(clinic-ops)에서 관리합니다.
 */
export async function resolveAdminAccess(email?: string): Promise<AdminAccess | null> {
  return getAdminAccess(email);
}

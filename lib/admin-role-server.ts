import { OWNER_ACCESS, type AdminAccess } from "./admin-access";

function emailList(value?: string) {
  return new Set((value ?? "").split(",").map((email) => email.trim().toLowerCase()).filter(Boolean));
}

export function getAdminAccess(email?: string): AdminAccess | null {
  if (!email) return null;
  return emailList(process.env.ADMIN_EMAILS).has(email.trim().toLowerCase()) ? OWNER_ACCESS : null;
}

export function listConfiguredAdminAccounts() {
  return [...emailList(process.env.ADMIN_EMAILS)].map((email) => ({ email, enabled: true, isOwner: true }));
}

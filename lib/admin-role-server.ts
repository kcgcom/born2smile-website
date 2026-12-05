import { OWNER_ACCESS, type AdminAccess } from "./admin-access";

function emailList(value?: string) {
  return new Set((value ?? "").split(",").map((email) => email.trim().toLowerCase()).filter(Boolean));
}

const owners = emailList(process.env.ADMIN_EMAILS);

export function getAdminAccess(email?: string): AdminAccess | null {
  if (!email) return null;
  return owners.has(email.toLowerCase()) ? OWNER_ACCESS : null;
}

export function listConfiguredAdminAccounts() {
  return [...owners].map((email) => ({ email, enabled: true, isOwner: true }));
}

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AuthGuard } from "@/components/admin/AuthGuard";
import { AdminWorkspaceShell } from "@/components/admin/AdminWorkspaceShell";
import { sanitizeAdminReturnTo } from "@/lib/admin-session";
import { getAdminAccessServer } from "@/lib/server-admin-check";

export const dynamic = "force-dynamic";

export default async function AdminDashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const access = await getAdminAccessServer();
  if (!access?.isOwner) {
    const headerStore = await headers();
    const requestedPath = headerStore.get("x-admin-pathname");
    const safeNext = requestedPath ? sanitizeAdminReturnTo(requestedPath) : null;
    redirect(safeNext ? `/admin/login?next=${encodeURIComponent(safeNext)}` : "/admin/login");
  }

  return (
    <AuthGuard>
      <AdminWorkspaceShell>{children}</AdminWorkspaceShell>
    </AuthGuard>
  );
}

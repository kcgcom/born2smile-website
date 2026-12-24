import { AuthGuard } from "@/components/admin/AuthGuard";
import { AdminWorkspaceShell } from "@/components/admin/AdminWorkspaceShell";
import { requireAdminServer } from "@/lib/server-admin-check";

export const dynamic = "force-dynamic";

export default async function AdminDashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireAdminServer();

  return (
    <AuthGuard>
      <AdminWorkspaceShell>{children}</AdminWorkspaceShell>
    </AuthGuard>
  );
}

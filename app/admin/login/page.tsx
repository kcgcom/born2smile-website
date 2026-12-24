import { redirect } from "next/navigation";
import { WorkspaceLogin } from "@/components/admin/WorkspaceLogin";
import { sanitizeAdminReturnTo } from "@/lib/admin-session";
import { getAdminAccessServer } from "@/lib/server-admin-check";

export const dynamic = "force-dynamic";

interface AdminLoginPageProps {
  searchParams: Promise<{
    error?: string | string[];
    next?: string | string[];
  }>;
}

function pickSingleParam(value: string | string[] | undefined): string | null {
  if (typeof value === "string") return value;
  if (Array.isArray(value) && typeof value[0] === "string") return value[0];
  return null;
}

export default async function AdminLoginPage({ searchParams }: AdminLoginPageProps) {
  const params = await searchParams;
  const errorCode = pickSingleParam(params.error);
  const rawNext = pickSingleParam(params.next);
  const safeNext = rawNext ? sanitizeAdminReturnTo(rawNext) : null;

  const access = await getAdminAccessServer();
  if (!errorCode && access?.isOwner) {
    redirect(safeNext ?? sanitizeAdminReturnTo(null));
  }

  return (
    <WorkspaceLogin
      initialErrorCode={errorCode}
      nextPath={safeNext}
      isAuthenticated={access?.isOwner === true}
    />
  );
}

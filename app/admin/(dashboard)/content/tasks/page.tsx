import { Suspense } from "react";
import { requireAdminServer } from "@/lib/server-admin-check";
import { ContentWorkInbox } from "../../components/planner/ContentWorkInbox";
import { AdminLoadingSkeleton } from "../../components/AdminLoadingSkeleton";

export default async function AdminContentTasksPage() {
  await requireAdminServer();
  return <Suspense fallback={<AdminLoadingSkeleton variant="work-card" />}><ContentWorkInbox /></Suspense>;
}

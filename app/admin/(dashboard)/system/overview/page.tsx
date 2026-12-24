import { Suspense } from "react";
import { requireAdminServer } from "@/lib/server-admin-check";
import { AdminLoadingSkeleton } from "../../components/AdminLoadingSkeleton";
import { MonitoringOverviewRoute } from "../../components/MonitoringOverview";

export default async function AdminSystemOverviewPage() {
  await requireAdminServer();
  return (
    <Suspense fallback={<AdminLoadingSkeleton variant="full" />}>
      <MonitoringOverviewRoute />
    </Suspense>
  );
}

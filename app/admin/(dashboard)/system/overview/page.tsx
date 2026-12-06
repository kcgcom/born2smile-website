import { Suspense } from "react";
import { AdminLoadingSkeleton } from "../../components/AdminLoadingSkeleton";
import { MonitoringOverviewRoute } from "../../components/MonitoringOverview";

export default function AdminSystemOverviewPage() {
  return (
    <Suspense fallback={<AdminLoadingSkeleton variant="full" />}>
      <MonitoringOverviewRoute />
    </Suspense>
  );
}

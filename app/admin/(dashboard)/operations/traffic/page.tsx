import { Suspense } from "react";
import { requireAdminServer } from "@/lib/server-admin-check";
import { AdminLoadingSkeleton } from "../../components/AdminLoadingSkeleton";
import { TrafficTabRoute } from "../../components/TrafficTab";

export default async function AdminAnalysisTrafficPage() {
  await requireAdminServer();
  return (
    <Suspense fallback={<AdminLoadingSkeleton variant="full" />}>
      <TrafficTabRoute />
    </Suspense>
  );
}

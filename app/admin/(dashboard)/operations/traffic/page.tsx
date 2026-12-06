import { Suspense } from "react";
import { AdminLoadingSkeleton } from "../../components/AdminLoadingSkeleton";
import { TrafficTabRoute } from "../../components/TrafficTab";

export default function AdminAnalysisTrafficPage() {
  return (
    <Suspense fallback={<AdminLoadingSkeleton variant="full" />}>
      <TrafficTabRoute />
    </Suspense>
  );
}

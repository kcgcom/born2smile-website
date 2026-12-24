import { Suspense } from "react";
import { requireAdminServer } from "@/lib/server-admin-check";
import { AdminLoadingSkeleton } from "../../components/AdminLoadingSkeleton";
import { BlogPerformanceTab } from "../../components/traffic/BlogPerformanceTab";

export default async function AdminAnalysisBlogPage() {
  await requireAdminServer();
  return (
    <Suspense fallback={<AdminLoadingSkeleton variant="full" />}>
      <BlogPerformanceTab />
    </Suspense>
  );
}

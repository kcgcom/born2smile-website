import { Suspense } from "react";
import { AdminLoadingSkeleton } from "../../components/AdminLoadingSkeleton";
import { BlogPerformanceTab } from "../../components/traffic/BlogPerformanceTab";

export default function AdminAnalysisBlogPage() {
  return (
    <Suspense fallback={<AdminLoadingSkeleton variant="full" />}>
      <BlogPerformanceTab />
    </Suspense>
  );
}

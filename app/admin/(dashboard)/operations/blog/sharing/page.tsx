import { Suspense } from "react";
import { AdminLoadingSkeleton } from "../../../components/AdminLoadingSkeleton";
import { BlogSharingTab } from "../../../components/insight/BlogSharingTab";

export default function AdminAnalysisBlogSharingPage() {
  return (
    <Suspense fallback={<AdminLoadingSkeleton variant="metrics" />}>
      <BlogSharingTab />
    </Suspense>
  );
}

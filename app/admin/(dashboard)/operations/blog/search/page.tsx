import { Suspense } from "react";
import { AdminLoadingSkeleton } from "../../../components/AdminLoadingSkeleton";
import { BlogSearchTab } from "../../../components/search/BlogSearchTab";

export default function AdminAnalysisBlogSearchPage() {
  return (
    <Suspense fallback={<AdminLoadingSkeleton variant="metrics" />}>
      <BlogSearchTab />
    </Suspense>
  );
}

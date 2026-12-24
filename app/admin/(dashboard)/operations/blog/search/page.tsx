import { Suspense } from "react";
import { requireAdminServer } from "@/lib/server-admin-check";
import { AdminLoadingSkeleton } from "../../../components/AdminLoadingSkeleton";
import { BlogSearchTab } from "../../../components/search/BlogSearchTab";

export default async function AdminAnalysisBlogSearchPage() {
  await requireAdminServer();
  return (
    <Suspense fallback={<AdminLoadingSkeleton variant="metrics" />}>
      <BlogSearchTab />
    </Suspense>
  );
}

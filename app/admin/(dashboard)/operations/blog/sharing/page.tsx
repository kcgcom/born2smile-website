import { Suspense } from "react";
import { requireAdminServer } from "@/lib/server-admin-check";
import { AdminLoadingSkeleton } from "../../../components/AdminLoadingSkeleton";
import { BlogSharingTab } from "../../../components/insight/BlogSharingTab";

export default async function AdminAnalysisBlogSharingPage() {
  await requireAdminServer();
  return (
    <Suspense fallback={<AdminLoadingSkeleton variant="metrics" />}>
      <BlogSharingTab />
    </Suspense>
  );
}

import { Suspense } from "react";
import { requireAdminServer } from "@/lib/server-admin-check";
import { AdminLoadingSkeleton } from "../../components/AdminLoadingSkeleton";
import { PostsSubTab } from "../../components/blog/PostsSubTab";

export default async function AdminContentPostsPage() {
  await requireAdminServer();
  return <Suspense fallback={<AdminLoadingSkeleton variant="table" />}><PostsSubTab /></Suspense>;
}

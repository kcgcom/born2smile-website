import { requireAdminServer } from "@/lib/server-admin-check";
import { BlogEditorScreen } from "../../../components/blog/BlogEditorScreen";

export default async function AdminEditPostPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  await requireAdminServer();
  const { slug } = await params;

  return <BlogEditorScreen mode="edit" slug={slug} />;
}

import { requireAdminServer } from "@/lib/server-admin-check";
import { BlogEditorScreen } from "../../../components/blog/BlogEditorScreen";

export default async function AdminCreatePostPage() {
  await requireAdminServer();
  return <BlogEditorScreen mode="create" />;
}

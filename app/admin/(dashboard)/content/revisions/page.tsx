import { requireAdminServer } from "@/lib/server-admin-check";
import { PublicationReviewQueue } from "../../components/blog/PublicationReviewQueue";

export default async function AdminContentRevisionsPage() {
  await requireAdminServer();
  return <PublicationReviewQueue standalone returnTo="/admin/content/revisions" />;
}

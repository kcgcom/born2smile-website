import { requireAdminServer } from "@/lib/server-admin-check";
import { IndexingStatusTab } from "../../components/IndexingStatusTab";

export default async function AdminAnalysisIndexingPage() {
  await requireAdminServer();
  return <IndexingStatusTab />;
}

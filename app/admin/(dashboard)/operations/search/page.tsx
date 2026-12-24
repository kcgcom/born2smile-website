import { requireAdminServer } from "@/lib/server-admin-check";
import { SearchTab } from "../../components/SearchTab";

export default async function AdminAnalysisSearchPage() {
  await requireAdminServer();
  return <SearchTab />;
}

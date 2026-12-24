import { requireAdminServer } from "@/lib/server-admin-check";
import { TaxonomySubTab } from "../../components/insight/TaxonomySubTab";

export default async function AdminContentTrendsPage() {
  await requireAdminServer();
  return <TaxonomySubTab />;
}

import { requireAdminServer } from "@/lib/server-admin-check";
import { GrowthOverviewPanel } from "../../components/GrowthOverviewPanel";

export default async function AdminOperationsOverviewPage() {
  await requireAdminServer();
  return <GrowthOverviewPanel />;
}

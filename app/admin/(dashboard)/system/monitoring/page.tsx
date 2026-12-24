import { requireAdminServer } from "@/lib/server-admin-check";
import { PerformanceTab } from "../../components/PerformanceTab";

export default async function AdminSystemMonitoringPage() {
  await requireAdminServer();
  return <PerformanceTab />;
}

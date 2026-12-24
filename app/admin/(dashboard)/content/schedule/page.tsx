import { requireAdminServer } from "@/lib/server-admin-check";
import { ContentScheduleManager } from "../../components/ContentScheduleManager";

export default async function AdminContentSchedulePage() {
  await requireAdminServer();
  return <ContentScheduleManager />;
}

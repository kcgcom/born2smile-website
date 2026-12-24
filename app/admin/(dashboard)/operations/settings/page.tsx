import { requireAdminServer } from "@/lib/server-admin-check";
import { SettingsTab } from "../../components/SettingsTab";

export default async function AdminSystemSettingsPage() {
  await requireAdminServer();
  return <SettingsTab />;
}

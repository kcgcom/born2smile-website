import { requireAdminServer } from "@/lib/server-admin-check";
import { SeasonThemeEditor } from "../../../components/settings/SeasonThemeEditor";

export default async function AdminSettingsThemePage() {
  await requireAdminServer();
  return <SeasonThemeEditor />;
}

import { requireAdminServer } from "@/lib/server-admin-check";
import { SitemapStatusTab } from "../../components/SitemapStatusTab";

export default async function AdminSitemapPage() {
  await requireAdminServer();
  return <SitemapStatusTab />;
}

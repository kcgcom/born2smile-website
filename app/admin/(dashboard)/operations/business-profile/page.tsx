import { requireAdminServer } from "@/lib/server-admin-check";
import { BusinessProfileCard } from "../../components/BusinessProfileCard";

export default async function AdminBusinessProfilePage() {
  await requireAdminServer();
  return <BusinessProfileCard />;
}

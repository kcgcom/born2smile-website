import { requireAdminServer } from "@/lib/server-admin-check";
import { ImagesSubTab } from "../../components/blog/ImagesSubTab";

export default async function AdminContentImagesPage() {
  await requireAdminServer();
  return <ImagesSubTab />;
}

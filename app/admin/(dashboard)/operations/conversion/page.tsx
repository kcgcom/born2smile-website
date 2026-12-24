import { Suspense } from "react";
import { requireAdminServer } from "@/lib/server-admin-check";
import { AdminLoadingSkeleton } from "../../components/AdminLoadingSkeleton";
import { ConversionReportTabRoute } from "../../components/ConversionTab";

export default async function AdminOperationsConversionPage() {
  await requireAdminServer();
  return (
    <Suspense fallback={<AdminLoadingSkeleton variant="full" />}>
      <ConversionReportTabRoute />
    </Suspense>
  );
}

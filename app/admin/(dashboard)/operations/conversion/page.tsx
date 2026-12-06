import { Suspense } from "react";
import { AdminLoadingSkeleton } from "../../components/AdminLoadingSkeleton";
import { ConversionReportTabRoute } from "../../components/ConversionTab";

export default function AdminOperationsConversionPage() {
  return (
    <Suspense fallback={<AdminLoadingSkeleton variant="full" />}>
      <ConversionReportTabRoute />
    </Suspense>
  );
}

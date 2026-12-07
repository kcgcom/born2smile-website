"use client";

import { useSearchParams } from "next/navigation";
import { AdminSurface } from "@/components/admin/AdminChrome";
import { ConversionSubTab } from "@/app/admin/(dashboard)/components/insight/ConversionSubTab";

export function ConversionReportTabRoute() {
  const searchParams = useSearchParams();
  const location = searchParams.get("location");
  return (
    <ConversionReportTab
      key={location === "mobile" ? "mobile" : "all"}
      initialMobileLocations={location === "mobile"}
    />
  );
}

export function ConversionReportTab({ initialMobileLocations = false }: { initialMobileLocations?: boolean }) {
  return (
    <div className="space-y-6">
      <AdminSurface tone="white" className="rounded-2xl px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-[var(--foreground)]">문의·공유</h1>

          </div>

        </div>
      </AdminSurface>
      <ConversionSubTab initialMobileLocations={initialMobileLocations} />
    </div>
  );
}

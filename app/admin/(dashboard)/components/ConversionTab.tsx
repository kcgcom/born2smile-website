"use client";

import { useSearchParams } from "next/navigation";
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
    <div>
      <h1 className="sr-only">문의 전환</h1>
      <ConversionSubTab initialMobileLocations={initialMobileLocations} />
    </div>
  );
}

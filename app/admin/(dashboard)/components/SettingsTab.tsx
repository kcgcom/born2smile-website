"use client";

import { SnsLinksEditor } from "./settings/SnsLinksEditor";
import { ClinicInfoEditor } from "./settings/ClinicInfoEditor";
import { RegularHoursEditor } from "./settings/RegularHoursEditor";
import { HoursSummaryCard } from "./settings/HoursSummaryCard";
import { QuickLinksSection } from "./settings/QuickLinksSection";

export function SettingsTab({ staffWorkspace = false }: { staffWorkspace?: boolean }) {
  return (
    <>
      <h1 className="sr-only">병원 설정</h1>
      <div className="space-y-6">
        <div className={`grid gap-6 ${staffWorkspace ? "items-stretch lg:grid-cols-2" : "items-start xl:grid-cols-2"}`}>
          <ClinicInfoEditor readOnly={staffWorkspace} />
          {staffWorkspace ? <HoursSummaryCard /> : <RegularHoursEditor />}
        </div>
        <div className={staffWorkspace ? undefined : "grid items-start gap-6 xl:grid-cols-2"}>
          {!staffWorkspace && <SnsLinksEditor />}
          <QuickLinksSection />
        </div>
      </div>
    </>
  );
}

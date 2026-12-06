"use client";

import { SnsLinksEditor } from "./settings/SnsLinksEditor";
import { ClinicInfoEditor } from "./settings/ClinicInfoEditor";
import { RegularHoursEditor } from "./settings/RegularHoursEditor";
import { HoursSummaryCard } from "./settings/HoursSummaryCard";
import { QuickLinksSection } from "./settings/QuickLinksSection";

export function SettingsTab({ staffWorkspace = false }: { staffWorkspace?: boolean }) {
  return (
    <>
      <h1 className="sr-only">{staffWorkspace ? "직원 홈" : "병원 설정"}</h1>
      <div className="space-y-6">
        <div className={`grid items-stretch gap-6 has-[[data-settings-editing="true"]]:items-start ${staffWorkspace ? "lg:grid-cols-2" : "xl:grid-cols-2"}`}>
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

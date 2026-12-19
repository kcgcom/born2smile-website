"use client";

import { SnsLinksEditor } from "./settings/SnsLinksEditor";
import { ClinicInfoEditor } from "./settings/ClinicInfoEditor";
import { HoursSummaryCard } from "./settings/HoursSummaryCard";
import { QuickLinksSection } from "./settings/QuickLinksSection";

export function SettingsTab({ staffWorkspace = false }: { staffWorkspace?: boolean }) {
  return (
    <>
      <h1 className="sr-only">{staffWorkspace ? "직원 홈" : "병원 설정"}</h1>
      <div className="space-y-6">
        <div className="grid items-stretch gap-6 has-[[data-settings-editing='true']]:items-start xl:grid-cols-2">
          <ClinicInfoEditor readOnly={staffWorkspace} />
          <HoursSummaryCard />
        </div>
        {staffWorkspace ? <QuickLinksSection /> : <SnsLinksEditor />}
      </div>
    </>
  );
}

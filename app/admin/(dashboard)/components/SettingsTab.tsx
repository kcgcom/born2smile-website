"use client";

import { ClinicInfoEditor } from "./settings/ClinicInfoEditor";
import { HoursSummaryCard } from "./settings/HoursSummaryCard";
import { SessionSecurityCard } from "./settings/SessionSecurityCard";
import { SnsLinksEditor } from "./settings/SnsLinksEditor";

export function SettingsTab() {
  return (
    <>
      <h1 className="sr-only">병원 설정</h1>
      <div className="space-y-6">
        <div className="grid items-stretch gap-6 xl:grid-cols-2">
          <ClinicInfoEditor />
          <HoursSummaryCard />
        </div>
        <SnsLinksEditor />
        <SessionSecurityCard />
      </div>
    </>
  );
}

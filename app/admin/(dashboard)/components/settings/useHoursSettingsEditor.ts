"use client";

import { useEffect } from "react";
import type { SiteHours } from "@/lib/site-config-supabase";
import { useSettingsEditor } from "./useSettingsEditor";

const HOURS_ENDPOINT = "/api/admin/site-config/hours";
const LEGACY_DRAFT_KEY = `born2smile-settings-recovery:${HOURS_ENDPOINT}`;

const HOURS_FIELDS = {
  regular: ({ schedule, lunchTime, closedDays, notice }: SiteHours) => ({ schedule, lunchTime, closedDays, notice }),
  exceptions: ({ exceptions }: SiteHours) => ({ exceptions }),
};

function migrateHoursDraft() {
  try {
    const raw = sessionStorage.getItem(LEGACY_DRAFT_KEY);
    if (!raw) return;
    const draft = JSON.parse(raw) as { baseline: string; form: SiteHours };
    const baseline = JSON.parse(draft.baseline) as SiteHours;
    for (const scope of ["regular", "exceptions"] as const) {
      const fields = HOURS_FIELDS[scope];
      const key = `${LEGACY_DRAFT_KEY}:${scope}`;
      const baselineFields = JSON.stringify(fields(baseline));
      if (!sessionStorage.getItem(key) && JSON.stringify(fields(draft.form)) !== baselineFields) {
        sessionStorage.setItem(key, JSON.stringify({ baseline: baselineFields, form: { ...baseline, ...fields(draft.form) } }));
      }
    }
    sessionStorage.removeItem(LEGACY_DRAFT_KEY);
  } catch {
    // Keep the old draft if it cannot be read or copied.
  }
}

export function useHoursSettingsEditor(scope: keyof typeof HOURS_FIELDS) {
  useEffect(migrateHoursDraft, []);

  return useSettingsEditor<SiteHours>(HOURS_ENDPOINT, {
    patch: HOURS_FIELDS[scope],
    draftStorageKey: `${LEGACY_DRAFT_KEY}:${scope}`,
  });
}

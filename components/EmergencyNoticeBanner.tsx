"use client";

import { useClinicStatus } from "@/components/clinic-status/ClinicStatusProvider";

export function EmergencyNoticeBanner() {
  const { emergencyNotice: notice } = useClinicStatus();

  return (
    <div aria-live="polite">
      {notice && (
        <aside aria-label="진료 안내" className="mx-auto mb-5 max-w-2xl rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-left text-sm text-amber-950">
          <p className="font-semibold">진료 안내</p>
          <p className="mt-1 whitespace-pre-wrap [overflow-wrap:anywhere]">{notice.message}</p>
        </aside>
      )}
    </div>
  );
}

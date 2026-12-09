"use client";

import { useClinicStatus } from "./ClinicStatusProvider";
import { ClinicStatusBadge } from "./ClinicStatusBadge";

export function MobileMenuStatusCard() {
  const { status } = useClinicStatus();

  if (!status || status.hideBadge) return null;

  return (
    <div
      data-testid="mobile-menu-clinic-status"
      className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-xs text-[var(--foreground)]"
    >
      <ClinicStatusBadge detail={status} size="sm" />
      <span className="min-w-0 flex-1 break-keep text-[var(--muted)]">
        {status.summary}
      </span>
    </div>
  );
}

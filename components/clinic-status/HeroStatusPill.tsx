"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { useClinicStatus } from "./ClinicStatusProvider";
import { ClinicStatusBadge } from "./ClinicStatusBadge";

export function HeroStatusPill() {
  const { status } = useClinicStatus();

  if (status?.hideBadge) return null;

  return (
    <div className="mt-5 flex min-h-11 items-center justify-center">
      {status && (
        <Link
          href="/contact#clinic-hours"
          data-testid="hero-clinic-status"
          className="group inline-flex min-h-11 max-w-full flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-full border border-[var(--border)] bg-[var(--surface)]/90 px-3.5 py-2 text-xs text-[var(--foreground)] shadow-xs backdrop-blur-xs transition-colors hover:border-[var(--color-primary)]/40 hover:bg-[var(--surface)] motion-reduce:transition-none sm:text-sm"
        >
          <ClinicStatusBadge detail={status} size="sm" />
          <span className="break-keep font-medium text-[var(--foreground)]">
            {status.summary}
          </span>
          <span className="inline-flex items-center gap-0.5 text-[var(--muted)] transition-colors group-hover:text-[var(--color-primary)]">
            <span className="sr-only sm:not-sr-only">진료시간</span>
            <ChevronRight size={14} aria-hidden="true" />
          </span>
        </Link>
      )}
    </div>
  );
}

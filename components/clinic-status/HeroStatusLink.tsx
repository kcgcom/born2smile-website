"use client";

import { ChevronRight } from "lucide-react";
import { TrackedLink } from "@/components/analytics/TrackedLink";
import { useClinicStatus } from "./ClinicStatusProvider";
import { ClinicStatusBadge } from "./ClinicStatusBadge";

export function HeroStatusLink() {
  const { status } = useClinicStatus();

  if (status?.hideBadge) return null;

  return (
    <div
      data-hero-status-anchor=""
      className="flex min-h-11 items-center justify-center"
    >
      {status && (
        <TrackedLink
          href="/contact"
          event="hero_contact_click"
          properties={{ cta_location: "hero", page_type: "home" }}
          data-testid="hero-clinic-status"
          className="group inline-flex min-h-11 max-w-full flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 rounded-lg px-2.5 py-1.5 text-center text-sm text-[var(--foreground)] transition-colors hover:text-[var(--color-primary)] motion-reduce:transition-none sm:text-[15px]"
        >
          <ClinicStatusBadge detail={status} variant="inline" size="sm" className="text-sm sm:text-[15px]" />
          <span aria-hidden="true" className="text-[var(--muted-light)]">
            ·
          </span>
          <span className="break-keep font-medium text-[var(--foreground)]/85 transition-colors group-hover:text-[var(--color-primary)] motion-reduce:transition-none">
            {status.summary}
          </span>
          <ChevronRight
            size={15}
            aria-hidden="true"
            className="shrink-0 text-[var(--muted)] transition-[color,transform] group-hover:translate-x-0.5 group-hover:text-[var(--color-primary)] motion-reduce:transition-none"
          />
        </TrackedLink>
      )}
    </div>
  );
}

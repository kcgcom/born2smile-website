"use client";

import Link from "next/link";
import { ChevronRight, ExternalLink } from "lucide-react";
import { NAVER_BOOKING_URL } from "@/lib/constants";
import { TrackedAnchor } from "@/components/analytics/TrackedAnchor";
import { useClinicStatus } from "./ClinicStatusProvider";
import { ClinicStatusBadge } from "./ClinicStatusBadge";

export function MobileMenuStatusCard({ onNavigate }: { onNavigate?: () => void }) {
  const { status } = useClinicStatus();

  if (!status || status.hideBadge) return null;

  return (
    <div className="mt-3 space-y-2.5">
      <Link
        href="/contact#clinic-hours"
        data-testid="mobile-menu-clinic-status"
        onClick={onNavigate}
        className="group flex min-h-11 items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--background)] px-3.5 py-2.5 text-xs text-[var(--foreground)] transition-colors hover:border-[var(--color-primary)]/40 motion-reduce:transition-none"
      >
        <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
          <ClinicStatusBadge detail={status} variant="inline" size="sm" />
          <span className="min-w-0 break-keep text-[var(--muted)]">
            {status.summary}
          </span>
        </span>
        <ChevronRight
          size={15}
          aria-hidden="true"
          className="shrink-0 text-[var(--muted)] transition-colors group-hover:text-[var(--color-primary)]"
        />
      </Link>

      {!status.isPhoneLikelyAvailable && (
        <TrackedAnchor
          href={NAVER_BOOKING_URL}
          event="naver_booking_click"
          properties={{ cta_location: "mobile_menu_booking", page_type: "global" }}
          className="naver-booking-button inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-full px-5 py-2.5 text-sm font-semibold"
        >
          24시간 네이버 예약
          <ExternalLink size={14} aria-hidden="true" />
        </TrackedAnchor>
      )}
    </div>
  );
}

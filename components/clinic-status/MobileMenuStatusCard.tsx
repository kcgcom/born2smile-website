"use client";

import Link from "next/link";
import { ChevronRight, Phone } from "lucide-react";
import { CLINIC, NAVER_BOOKING_URL } from "@/lib/constants";
import type { ResolvedSiteClinic } from "@/lib/site-config-supabase";
import { TrackedAnchor } from "@/components/analytics/TrackedAnchor";
import { NaverBookingIcon } from "@/components/ui/NaverBookingIcon";
import { useClinicStatus } from "./ClinicStatusProvider";
import { ClinicStatusBadge } from "./ClinicStatusBadge";

export function MobileMenuStatusCard({
  clinic = CLINIC,
  onNavigate,
}: {
  clinic?: Pick<ResolvedSiteClinic, "phone" | "phoneHref">;
  onNavigate?: () => void;
}) {
  const { status } = useClinicStatus();
  const visibleStatus = status && !status.hideBadge ? status : null;
  const isAfterHours = Boolean(visibleStatus && !visibleStatus.isPhoneLikelyAvailable);

  return (
    <div className="mt-3.5 flex flex-col gap-2.5 border-t border-[var(--border)] pt-3.5 md:flex-row md:items-center">
      {visibleStatus && (
        <Link
          href="/contact#clinic-hours"
          data-testid="mobile-menu-clinic-status"
          onClick={onNavigate}
          className="group flex min-h-11 items-center justify-between gap-2 rounded-xl border border-[var(--border)]/80 bg-[var(--background)] px-3.5 py-2 text-xs text-[var(--foreground)] transition-colors hover:border-[var(--color-primary)]/40 motion-reduce:transition-none md:min-w-0 md:flex-1"
        >
          <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
            <ClinicStatusBadge detail={visibleStatus} variant="inline" size="sm" />
            <span className="min-w-0 break-keep text-[var(--muted)]">
              {visibleStatus.summary}
            </span>
          </span>
          <span className="inline-flex shrink-0 items-center gap-0.5 text-[11px] font-medium text-[var(--muted)] transition-colors group-hover:text-[var(--color-primary)]">
            <span className="max-[360px]:sr-only">진료시간</span>
            <ChevronRight size={14} aria-hidden="true" />
          </span>
        </Link>
      )}

      <div className="grid grid-cols-2 gap-2 md:flex md:shrink-0">
        <TrackedAnchor
          href={NAVER_BOOKING_URL}
          event="naver_booking_click"
          properties={{ cta_location: "mobile_menu_booking", page_type: "global" }}
          className={`inline-flex min-h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border px-3 py-2.5 text-sm font-semibold transition-colors motion-reduce:transition-none md:px-4 ${
            isAfterHours
              ? "border-[var(--color-primary)]/50 bg-[var(--color-primary)]/[0.04] text-[var(--color-primary-dark)] hover:border-[var(--color-primary)] hover:bg-[var(--color-primary)]/8"
              : "border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] hover:border-[var(--color-primary)]/40 hover:text-[var(--color-primary)]"
          }`}
        >
          <NaverBookingIcon size={16} />
          <span>네이버 예약</span>
        </TrackedAnchor>

        <TrackedAnchor
          href={clinic.phoneHref}
          event="header_phone_click"
          properties={{ cta_location: "mobile_menu_phone", page_type: "global" }}
          aria-label={`전화 상담 ${clinic.phone}`}
          className="inline-flex min-h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[var(--color-primary)] px-3 py-2.5 text-sm font-semibold tabular-nums text-white transition-colors hover:bg-[var(--color-primary-dark)] motion-reduce:transition-none md:px-4"
        >
          <Phone size={15} aria-hidden="true" className="shrink-0" />
          <span>{clinic.phone}</span>
        </TrackedAnchor>
      </div>
    </div>
  );
}

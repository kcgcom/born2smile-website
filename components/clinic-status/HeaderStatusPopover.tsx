"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Calendar, ChevronDown, Clock, ExternalLink } from "lucide-react";
import { CLINIC, NAVER_BOOKING_URL } from "@/lib/constants";
import type { ResolvedSiteClinic } from "@/lib/site-config-supabase";
import { TrackedAnchor } from "@/components/analytics/TrackedAnchor";
import { closeMobileMenu } from "@/components/layout/mobileMenuEvents";
import { useClinicStatus } from "./ClinicStatusProvider";
import { ClinicStatusBadge, getStatusTone } from "./ClinicStatusBadge";

export function HeaderStatusPopover({
  clinic = CLINIC,
}: {
  clinic?: Pick<ResolvedSiteClinic, "phone" | "phoneHref">;
}) {
  const { hours, status } = useClinicStatus();
  const pathname = usePathname();
  const [openedPath, setOpenedPath] = useState<string | null>(null);
  const open = openedPath === pathname;
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogId = useId();

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenedPath(null);
        triggerRef.current?.focus();
      }
    };

    const handlePointerDown = (event: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpenedPath(null);
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("pointerdown", handlePointerDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [open]);

  if (!status || status.hideBadge) return null;

  const tone = getStatusTone(status);
  const lunchRowValue = status.todayIsOpen
    ? (status.todayHasLunch ? (hours?.lunchTime || null) : "점심시간 없이 진료")
    : null;

  return (
    <div ref={containerRef} className="relative inline-flex shrink-0">
      <button
        ref={triggerRef}
        type="button"
        data-testid="header-status-trigger"
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls={open ? dialogId : undefined}
        onClick={() => {
          if (!open) closeMobileMenu();
          setOpenedPath(open ? null : pathname);
        }}
        className="inline-flex h-11 items-center gap-1.5 whitespace-nowrap rounded-lg px-2 text-xs font-semibold text-[var(--foreground)] transition-colors hover:bg-[var(--background)]/90 hover:text-[var(--color-primary)] max-[360px]:gap-1 max-[360px]:px-1.5 sm:px-2.5 motion-reduce:transition-none"
      >
        <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
          {tone.ping && (
            <span
              className={`absolute inline-flex h-full w-full rounded-full opacity-60 motion-safe:animate-ping ${tone.ping}`}
            />
          )}
          <span className={`relative inline-flex h-2 w-2 rounded-full ${tone.dot}`} />
        </span>
        <span>{status.badgeLabel}</span>
        <ChevronDown
          size={13}
          aria-hidden="true"
          className={`text-[var(--muted)] transition-transform max-[360px]:hidden motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <div
          id={dialogId}
          role="dialog"
          aria-label="현재 진료 상태"
          data-testid="header-status-popover"
          className="fixed top-[4.75rem] right-4 left-4 z-50 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 text-left shadow-xl sm:absolute sm:top-[calc(100%+0.5rem)] sm:right-0 sm:left-auto sm:w-76 lg:right-auto lg:left-0"
        >
          <div className="flex items-center justify-between gap-2">
            <ClinicStatusBadge detail={status} variant="subtle" size="sm" />
            <span className="text-xs font-medium text-[var(--muted)]">{status.todayWeekdayKo}</span>
          </div>

          <p className="mt-2.5 text-sm font-semibold break-keep text-[var(--foreground)]">
            {status.summary}
          </p>

          {(status.todayTimeLabel || lunchRowValue) && (
            <dl className="mt-3 space-y-1.5 border-t border-[var(--border)] pt-3 text-xs text-[var(--muted)]">
              {status.todayTimeLabel && (
                <div className="flex items-center justify-between gap-2">
                  <dt className="flex items-center gap-1">
                    <Clock size={12} aria-hidden="true" />
                    오늘 진료
                  </dt>
                  <dd className="font-medium tabular-nums text-[var(--foreground)]">
                    {status.todayTimeLabel}
                  </dd>
                </div>
              )}
              {lunchRowValue && (
                <div className="flex items-center justify-between gap-2">
                  <dt>점심시간</dt>
                  <dd className="tabular-nums text-[var(--foreground)]">{lunchRowValue}</dd>
                </div>
              )}
            </dl>
          )}

          {status.upcomingException && (
            <p className="mt-3 flex items-start gap-1.5 rounded-lg bg-[var(--color-gold-bg)]/70 px-2.5 py-2 text-xs text-[var(--color-gold-text)]">
              <Calendar size={12} aria-hidden="true" className="mt-0.5 shrink-0" />
              <span className="break-keep">예정: {status.upcomingException.label}</span>
            </p>
          )}

          <div className="mt-3.5 grid grid-cols-2 gap-2 border-t border-[var(--border)] pt-3">
            <Link
              href="/contact#clinic-hours"
              onClick={() => setOpenedPath(null)}
              className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-1.5 text-xs font-semibold text-[var(--foreground)] transition-colors hover:border-[var(--color-primary)]/40 hover:text-[var(--color-primary)] sm:min-h-9"
            >
              전체 진료시간
            </Link>
            <TrackedAnchor
              href={NAVER_BOOKING_URL}
              event="naver_booking_click"
              properties={{ cta_location: "header_status_popover", page_type: "global" }}
              className="inline-flex min-h-11 items-center justify-center gap-1 rounded-xl bg-[var(--color-primary)] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[var(--color-primary-dark)] sm:min-h-9"
            >
              네이버 예약
              <ExternalLink size={11} aria-hidden="true" />
            </TrackedAnchor>
          </div>

          {status.todayIsOpen && (
            <p
              data-testid="header-status-same-day-hint"
              className="mt-2.5 text-center text-[11px] leading-relaxed break-keep text-[var(--muted)]"
            >
              {status.isPhoneLikelyAvailable
                ? "당일 진료나 예약이 닫혀 있는 시간대도 "
                : status.reason === "before_open"
                  ? "당일 진료나 예약이 닫혀 있는 시간대는 오전 9시부터 "
                  : "당일 진료나 예약이 닫혀 있는 시간대는 진료시간 중(오전 9시~) "}
              <TrackedAnchor
                href={clinic.phoneHref}
                event="header_phone_click"
                properties={{ cta_location: "header_status_popover", page_type: "global" }}
                className="font-semibold tabular-nums text-[var(--color-primary)] underline underline-offset-2 hover:text-[var(--color-primary-dark)]"
              >
                {clinic.phone}
              </TrackedAnchor>
              {status.isPhoneLikelyAvailable ? "로 연락 주시면 예약 가능합니다" : "로 예약 가능합니다"}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

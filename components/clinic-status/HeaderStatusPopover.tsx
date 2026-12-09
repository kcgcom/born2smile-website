"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Calendar, ChevronDown, Clock, ExternalLink } from "lucide-react";
import { NAVER_BOOKING_URL } from "@/lib/constants";
import { TrackedAnchor } from "@/components/analytics/TrackedAnchor";
import { useClinicStatus } from "./ClinicStatusProvider";
import { ClinicStatusBadge, getStatusDotClass } from "./ClinicStatusBadge";

export function HeaderStatusPopover() {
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

  return (
    <div ref={containerRef} className="relative hidden xl:inline-flex">
      <button
        ref={triggerRef}
        type="button"
        data-testid="header-status-trigger"
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls={open ? dialogId : undefined}
        onClick={() => setOpenedPath((prev) => (prev === pathname ? null : pathname))}
        className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--border)] bg-[var(--surface)]/95 px-3 text-xs font-semibold text-[var(--foreground)] shadow-2xs transition-colors hover:border-[var(--color-primary)]/40 hover:bg-[var(--background)] motion-reduce:transition-none"
      >
        <span
          className={`inline-block h-2 w-2 shrink-0 rounded-full ${getStatusDotClass(status)}`}
          aria-hidden="true"
        />
        <span>{status.badgeLabel}</span>
        <ChevronDown
          size={13}
          aria-hidden="true"
          className={`text-[var(--muted)] transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <div
          id={dialogId}
          role="dialog"
          aria-label="현재 진료 상태"
          data-testid="header-status-popover"
          className="absolute top-[calc(100%+0.5rem)] right-0 z-50 w-76 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 text-left shadow-xl"
        >
          <div className="flex items-center justify-between gap-2">
            <ClinicStatusBadge detail={status} size="sm" />
            <span className="text-xs font-medium text-[var(--muted)]">{status.todayWeekdayKo}</span>
          </div>

          <p className="mt-2.5 text-sm font-semibold break-keep text-[var(--foreground)]">
            {status.summary}
          </p>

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
            {hours?.lunchTime && (
              <div className="flex items-center justify-between gap-2">
                <dt>점심시간</dt>
                <dd className="tabular-nums text-[var(--foreground)]">{hours.lunchTime}</dd>
              </div>
            )}
            {status.upcomingException && (
              <div className="flex items-start gap-1.5 pt-1 text-[var(--color-gold-text)]">
                <Calendar size={12} aria-hidden="true" className="mt-0.5 shrink-0" />
                <span className="break-keep">예정: {status.upcomingException.label}</span>
              </div>
            )}
          </dl>

          <div className="mt-3.5 grid grid-cols-2 gap-2 border-t border-[var(--border)] pt-3">
            <Link
              href="/contact#clinic-hours"
              onClick={() => setOpenedPath(null)}
              className="inline-flex min-h-9 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--background)] px-3 py-1.5 text-xs font-semibold text-[var(--foreground)] transition-colors hover:border-[var(--color-primary)]/40 hover:text-[var(--color-primary)]"
            >
              전체 진료시간
            </Link>
            <TrackedAnchor
              href={NAVER_BOOKING_URL}
              event="naver_booking_click"
              properties={{ cta_location: "header_status_popover", page_type: "global" }}
              className="inline-flex min-h-9 items-center justify-center gap-1 rounded-xl bg-[var(--color-primary)] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[var(--color-primary-dark)]"
            >
              네이버 예약
              <ExternalLink size={11} aria-hidden="true" />
            </TrackedAnchor>
          </div>
        </div>
      )}
    </div>
  );
}

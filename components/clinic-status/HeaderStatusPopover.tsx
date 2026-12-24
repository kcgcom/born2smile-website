"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, Calendar, ChevronDown } from "lucide-react";
import { closeMobileMenu } from "@/components/layout/mobileMenuEvents";
import { useClinicStatus } from "./ClinicStatusProvider";
import { ClinicStatusBadge, getStatusTone } from "./ClinicStatusBadge";

export function HeaderStatusPopover({
  desktopSlot = false,
  hidden = false,
}: {
  desktopSlot?: boolean;
  hidden?: boolean;
}) {
  const { hours, status } = useClinicStatus();
  const pathname = usePathname();
  const [openedPath, setOpenedPath] = useState<string | null>(null);
  const open = !hidden && openedPath === pathname;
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

  if (status?.hideBadge) return null;

  if (!status) {
    if (!desktopSlot) return null;
    // 홈('/') ISR 재검증 시 서버·클라이언트 pathname 차이로 DOM 구조가 어긋나지 않도록 빈 슬롯 노드를 유지한다.
    return (
      <div
        aria-hidden="true"
        className={`hidden h-11 shrink-0 lg:block ${hidden ? "lg:w-0 overflow-hidden" : "lg:w-[8rem]"}`}
      />
    );
  }

  const tone = getStatusTone(status);
  const [, monthStr, dayStr] = status.todayYmd.split("-");
  const shortWeekday = status.todayWeekdayKo.slice(0, 1);
  const todayDateLabel =
    monthStr && dayStr && shortWeekday
      ? `${Number(monthStr)}월 ${Number(dayStr)}일 (${shortWeekday})`
      : status.todayWeekdayKo;
  const lunchRowValue = status.todayIsOpen
    ? (status.todayHasLunch ? (hours?.lunchTime || null) : "점심시간 없이 진료")
    : null;

  return (
    <div
      aria-hidden={hidden || undefined}
      className={`flex items-center transition-[opacity,width] duration-200 ease-out motion-reduce:transition-none ${
        desktopSlot
          ? hidden
            ? "pointer-events-none opacity-0 lg:w-0 lg:overflow-hidden"
            : "opacity-100 lg:w-[8rem] lg:shrink-0 lg:overflow-visible"
          : hidden
            ? "pointer-events-none opacity-0"
            : "opacity-100"
      }`}
    >
      {desktopSlot && (
        <span aria-hidden="true" className="hidden h-4 w-px shrink-0 bg-[var(--border)] lg:block" />
      )}
      <div
        ref={containerRef}
        className={`relative inline-flex shrink-0 ${desktopSlot ? "lg:flex-1 lg:justify-center" : ""}`}
      >
        <button
          ref={triggerRef}
          type="button"
          tabIndex={hidden ? -1 : undefined}
          data-testid="header-status-trigger"
          aria-expanded={open}
          aria-haspopup="dialog"
          aria-controls={open ? dialogId : undefined}
          onClick={() => {
            if (!open) closeMobileMenu();
            setOpenedPath(open ? null : pathname);
          }}
          className="inline-flex h-11 items-center gap-1.5 whitespace-nowrap rounded-lg px-2 text-xs font-semibold text-[var(--foreground)] transition-colors hover:bg-[var(--background)]/90 hover:text-[var(--color-primary)] max-[360px]:gap-1 max-[360px]:px-1.5 sm:px-2.5 lg:text-[13px] motion-reduce:transition-none"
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
          <>
            <div
              aria-hidden="true"
              onClick={() => setOpenedPath(null)}
              className="fixed top-18 right-0 left-0 z-40 h-[calc(100dvh-4.5rem)] bg-slate-900/25 backdrop-blur-[1px] sm:hidden"
            />
            <div
              id={dialogId}
              role="dialog"
              aria-label="현재 진료 상태"
              data-testid="header-status-popover"
              className={`popover-enter fixed top-[4.75rem] right-4 left-4 z-50 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 text-left shadow-xl sm:absolute sm:top-[calc(100%+0.5rem)] sm:right-0 sm:left-auto sm:w-80 sm:p-5 ${
                desktopSlot ? "lg:-right-[9.25rem] xl:-right-[9.5rem]" : ""
              }`}
            >
          <div className="flex items-center justify-between gap-2">
            <ClinicStatusBadge detail={status} variant="subtle" size="sm" />
            <span className="text-xs font-medium tabular-nums text-[var(--muted)]">{todayDateLabel}</span>
          </div>

          <p className="mt-2.5 text-[15px] font-bold break-keep text-[var(--foreground)]">
            {status.summary}
          </p>

          {(status.todayTimeLabel || lunchRowValue) && (
            <dl className="mt-3 space-y-1.5 rounded-xl bg-[var(--background)] px-3 py-2.5 text-[13px] text-[var(--muted)]">
              {status.todayTimeLabel && (
                <div className="flex items-center justify-between gap-2">
                  <dt>오늘 진료</dt>
                  <dd className="font-semibold tabular-nums text-[var(--foreground)]">
                    {status.todayTimeLabel}
                  </dd>
                </div>
              )}
              {lunchRowValue && (
                <div className="flex items-center justify-between gap-2">
                  <dt>점심시간</dt>
                  <dd className="font-medium tabular-nums text-[var(--foreground)]">{lunchRowValue}</dd>
                </div>
              )}
            </dl>
          )}

          {status.weekSchedule.length > 0 && (
            <div className="mt-4 border-t border-[var(--border)] pt-3.5" data-testid="header-status-week">
              <p className="mb-2 text-xs font-medium text-[var(--muted)]">이번 주 진료</p>
              <ul className="grid grid-cols-7 gap-1" aria-label="이번 주 요일별 진료 여부">
                {status.weekSchedule.map((day) => (
                  <li
                    key={day.date}
                    aria-label={day.label}
                    title={day.label}
                    data-day={day.dayShortKo}
                    data-closed={!day.open ? "true" : undefined}
                    data-today={day.isToday ? "true" : undefined}
                    className={`flex flex-col items-center rounded-lg py-2 text-center leading-tight ${
                      !day.open
                        ? day.isToday
                          ? "bg-rose-50 text-rose-600 ring-1 ring-rose-400"
                          : "bg-rose-50/75 text-rose-600"
                        : day.isToday
                          ? "bg-[var(--color-primary)]/10 text-[var(--color-primary-dark)] ring-1 ring-[var(--color-primary)]"
                          : "bg-[var(--background)] text-[var(--foreground)]"
                    }`}
                  >
                    <span className="text-xs font-semibold">{day.dayShortKo}</span>
                    <span
                      className={`mt-0.5 text-[11px] font-medium ${
                        !day.open
                          ? "text-rose-500"
                          : day.isNight
                            ? "text-[var(--color-gold-text)]"
                            : day.isToday
                              ? "text-[var(--color-primary-dark)]"
                              : "text-[var(--muted)]"
                      }`}
                    >
                      {day.shortStatus}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {status.upcomingException && (
            <p className="mt-3 flex items-start gap-1.5 rounded-lg bg-[var(--color-gold-bg)]/70 px-3 py-2 text-xs text-[var(--color-gold-text)]">
              <Calendar size={13} aria-hidden="true" className="mt-0.5 shrink-0" />
              <span className="break-keep">예정: {status.upcomingException.label}</span>
            </p>
          )}

          {pathname !== "/contact" && (
            <div className="mt-4">
              <Link
                href="/contact"
                onClick={() => setOpenedPath(null)}
                className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--color-primary)] px-3.5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[var(--color-primary-dark)] motion-reduce:transition-none sm:min-h-10"
              >
                전체 진료시간 · 예약 문의
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>
          )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

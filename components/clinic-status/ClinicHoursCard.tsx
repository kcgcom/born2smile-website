"use client";

import { Calendar, Clock } from "lucide-react";
import type { PublicSiteHours } from "@/lib/site-config-supabase";
import { useClinicStatus } from "./ClinicStatusProvider";
import { ClinicStatusBadge } from "./ClinicStatusBadge";

export function ClinicHoursCard({
  hours,
  showHeading = true,
  id = "clinic-hours",
  surface = "muted",
  className = "",
}: {
  hours: PublicSiteHours;
  showHeading?: boolean;
  id?: string;
  surface?: "muted" | "white";
  className?: string;
}) {
  const { status } = useClinicStatus();
  const visibleStatus = status && !status.hideBadge ? status : null;
  const cardBg = surface === "white" ? "bg-[var(--surface)]" : "bg-[var(--background)]";
  const summaryBg = surface === "white" ? "bg-[var(--background)]" : "bg-[var(--surface)]";

  return (
    <div
      id={id}
      className={`scroll-mt-24 rounded-2xl border border-[var(--border)] ${cardBg} p-5 md:p-6 ${className}`}
    >
      {showHeading && (
        <div className="mb-3 md:mb-4">
          <h3 className="flex items-center gap-2 text-lg font-bold text-[var(--foreground)]">
            <Clock size={18} aria-hidden="true" className="text-[var(--color-gold)]" />
            진료시간
          </h3>
        </div>
      )}

      {visibleStatus && (
        <div
          className={`mb-3.5 rounded-xl border border-[var(--border)]/80 ${summaryBg} px-3.5 py-2.5 text-sm text-[var(--foreground)]`}
          data-testid="contact-clinic-status-summary"
        >
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="inline-flex items-center" data-testid="contact-clinic-status">
              <ClinicStatusBadge detail={visibleStatus} variant="inline" size="md" />
            </span>
            <span
              aria-hidden="true"
              className="hidden h-3 w-px shrink-0 bg-[var(--border)] sm:inline-block"
            />
            <p className="font-medium break-keep text-[var(--foreground)]">
              {visibleStatus.summary}
            </p>
          </div>
          {visibleStatus.upcomingException && (
            <p className="mt-1.5 flex items-center gap-1.5 text-xs text-[var(--color-gold-text)]">
              <Calendar size={13} aria-hidden="true" className="shrink-0" />
              <span className="break-keep">다가오는 변경 일정: {visibleStatus.upcomingException.label}</span>
            </p>
          )}
        </div>
      )}

      <ul className="space-y-1 text-sm md:space-y-1.5">
        {hours.schedule.map((item) => {
          const isToday = Boolean(status && status.todayWeekdayKo === item.day);
          return (
            <li
              key={item.day}
              data-today={isToday ? "true" : undefined}
              className={`flex items-center justify-between rounded-lg px-2 py-1 -mx-2 transition-colors motion-reduce:transition-none ${
                isToday
                  ? "bg-[var(--color-primary)]/8 font-semibold text-[var(--foreground)]"
                  : "text-[var(--foreground)]"
              }`}
            >
              <span className="flex items-center gap-1.5">
                <span>
                  {item.day}
                  {"note" in item && item.note && (
                    <span className="ml-1 text-sm font-normal text-[var(--color-gold-text)]">
                      ({item.note})
                    </span>
                  )}
                </span>
                {isToday && (
                  <span className="rounded-md bg-[var(--color-primary)]/12 px-1.5 py-0.5 text-[11px] font-semibold text-[var(--color-primary-dark)]">
                    오늘
                  </span>
                )}
              </span>
              <span
                className={`tabular-nums ${
                  item.open
                    ? isToday
                      ? "font-semibold text-[var(--color-primary-dark)]"
                      : "font-medium text-[var(--foreground)]"
                    : "text-[var(--muted)]"
                }`}
              >
                {item.time}
              </span>
            </li>
          );
        })}
      </ul>

      <p className="mt-3 text-sm text-[var(--muted)]">
        점심시간: {hours.lunchTime} | {hours.closedDays}
      </p>
      {hours.notice && <p className="mt-1 text-sm text-[var(--muted)]">{hours.notice}</p>}
      {hours.needsVisitConfirmation && (
        <p className="mt-2 text-sm font-medium text-[var(--foreground)]">
          최근 휴진·시간 변경이 반영되지 않았을 수 있습니다. 방문 전 전화로 확인해 주세요.
        </p>
      )}
      {hours.exceptions.length > 0 && (
        <div className="mt-3 border-t border-[var(--border)] pt-3">
          <p className="text-sm font-medium text-[var(--foreground)]">
            임시 휴진 · 진료시간 변경 안내
          </p>
          <ul className="mt-2 space-y-1.5 text-sm text-[var(--muted)]">
            {hours.exceptions.map((exception, index) => (
              <li key={`${exception.date}-${index}`}>
                <span className="font-medium text-[var(--foreground)]">{exception.date}</span>
                <span className="ml-2">
                  {exception.time || (exception.open ? "변경 진료 (전화 문의)" : "휴진")}
                </span>
                {exception.note ? (
                  <span className="ml-2 text-[var(--muted)]">· {exception.note}</span>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

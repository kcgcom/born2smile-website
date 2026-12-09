"use client";

import { Calendar, Clock } from "lucide-react";
import type { PublicSiteHours } from "@/lib/site-config-supabase";
import { useClinicStatus } from "./ClinicStatusProvider";
import { ClinicStatusBadge } from "./ClinicStatusBadge";

export function ClinicHoursCard({ hours }: { hours: PublicSiteHours }) {
  const { status } = useClinicStatus();
  const visibleStatus = status && !status.hideBadge ? status : null;

  return (
    <div
      id="clinic-hours"
      className="scroll-mt-24 rounded-2xl border border-[var(--border)] bg-[var(--background)] p-5 md:p-6"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 md:mb-4">
        <h3 className="flex items-center gap-2 text-lg font-bold text-[var(--foreground)]">
          <Clock size={18} aria-hidden="true" className="text-[var(--color-gold)]" />
          진료시간
        </h3>
        <div className="flex min-h-7 items-center" data-testid="contact-clinic-status">
          {visibleStatus && <ClinicStatusBadge detail={visibleStatus} size="sm" />}
        </div>
      </div>

      {visibleStatus && (
        <div
          className="mb-3 rounded-xl border border-[var(--border)]/80 bg-[var(--surface)] px-3.5 py-2.5 text-sm text-[var(--foreground)]"
          data-testid="contact-clinic-status-summary"
        >
          <p className="font-medium break-keep">{visibleStatus.summary}</p>
          {visibleStatus.upcomingException && (
            <p className="mt-1 flex items-center gap-1.5 text-xs text-[var(--color-gold-text)]">
              <Calendar size={13} aria-hidden="true" className="shrink-0" />
              <span>다가오는 변경 일정: {visibleStatus.upcomingException.label}</span>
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
                  <span className="rounded-full bg-[var(--color-primary)]/12 px-2 py-0.5 text-[11px] font-semibold text-[var(--color-primary-dark)]">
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

"use client";

import { ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import { useState, type Ref } from "react";
import { AdminActionButton, AdminSurface } from "@/components/admin/AdminChrome";
import { getTodayKST } from "@/lib/date";
import {
  getKoreanHoliday,
  HOLIDAY_COVERAGE_END_YEAR,
  isHolidayTableExpiringSoon,
  isNewlyDetectedTemporaryHoliday,
  isPublicHolidayAutoCloseEnabled,
  listUpcomingTemporaryHolidays,
  type DynamicHolidayMap,
} from "@/lib/korean-holidays";
import type { HolidaySyncSource } from "@/lib/korean-holidays-sync";
import type { SiteHours } from "@/lib/site-config-supabase";

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

const SYNC_SOURCE_LABELS: Record<HolidaySyncSource, string> = {
  kasi: "천문연구원 공식 API",
  "google-ics": "Google 공식 공휴일",
  static: "기본 내장(근로자의 날 포함)",
};

interface HoursExceptionCalendarProps {
  schedule: SiteHours["schedule"];
  exceptions: SiteHours["exceptions"];
  closedDays?: string;
  dynamicHolidays?: DynamicHolidayMap;
  holidaySyncSource?: HolidaySyncSource;
  refreshingHolidays?: boolean;
  holidayRefreshMessage?: string | null;
  onRefreshHolidays?: () => void;
  disabled: boolean;
  notice: string | null;
  onSelectDate: (date: string, regularlyClosed: boolean, weekday: string) => void;
  ref?: Ref<HTMLDivElement>;
}

function formatCompactHolidayLabel(name: string): string {
  return name.replace(/ 대체공휴일$/, " 대체").replace(/ 연휴$/, "");
}

export function HoursExceptionCalendar({
  schedule,
  exceptions,
  closedDays = "공휴일 휴진",
  dynamicHolidays,
  holidaySyncSource = "static",
  refreshingHolidays = false,
  holidayRefreshMessage = null,
  onRefreshHolidays,
  disabled,
  notice,
  onSelectDate,
  ref,
}: HoursExceptionCalendarProps) {
  const today = getTodayKST();
  const [month, setMonth] = useState(() => new Date(`${today.slice(0, 7)}-01T00:00:00Z`));
  const year = month.getUTCFullYear();
  const monthIndex = month.getUTCMonth();
  const dayCount = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const firstWeekday = month.getUTCDay();
  const byDate = new Map(exceptions.map((entry) => [entry.date, entry]));
  const closedWeekdays = new Set(schedule.filter((day) => !day.open).map((day) => day.day));
  const autoCloseHolidays = isPublicHolidayAutoCloseEnabled({ closedDays });
  const holidayExpiringSoon = autoCloseHolidays && isHolidayTableExpiringSoon(today);
  const upcomingTempHolidays = autoCloseHolidays
    ? listUpcomingTemporaryHolidays(today, dynamicHolidays, 90)
    : [];

  function changeMonth(offset: number) {
    setMonth((current) => new Date(Date.UTC(current.getUTCFullYear(), current.getUTCMonth() + offset, 1)));
  }

  return (
    <AdminSurface ref={ref} tabIndex={-1} tone="white" role="region" aria-label="휴진일 달력" className="rounded-2xl px-1 pb-3 sm:p-6">
      <div className="flex items-center justify-between gap-2 px-2 py-2 sm:px-0 sm:pt-0">
        <AdminActionButton tone="dark" aria-label="이전 달" onClick={() => changeMonth(-1)} className="size-12 shrink-0 p-0! focus-visible:outline-2 focus-visible:outline-blue-700">
          <ChevronLeft size={24} aria-hidden="true" />
        </AdminActionButton>
        <h2 aria-live="polite" className="text-lg font-bold">{year}년 {monthIndex + 1}월</h2>
        <AdminActionButton tone="dark" aria-label="다음 달" onClick={() => changeMonth(1)} className="size-12 shrink-0 p-0! focus-visible:outline-2 focus-visible:outline-blue-700">
          <ChevronRight size={24} aria-hidden="true" />
        </AdminActionButton>
      </div>

      {upcomingTempHolidays.length > 0 && (
        <div
          role="status"
          data-testid="temporary-holiday-alert"
          className="mx-2 mb-3 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950 sm:mx-0"
        >
          <p className="font-semibold">임시공휴일 자동 휴진 반영</p>
          <p className="mt-0.5 break-keep">
            {upcomingTempHolidays.map((item) => `${item.date} ${item.name}`).join(", ")} · 진료 시 달력에서 날짜를 눌러 변경하세요.
          </p>
        </div>
      )}

      <div className="grid grid-cols-7 gap-0.5 sm:gap-1">
        {WEEKDAYS.map((day) => <span key={day} aria-hidden="true" className="py-1 text-center text-xs text-[var(--muted)]">{day}</span>)}
        {Array.from({ length: firstWeekday }, (_, index) => <span key={index} aria-hidden="true" />)}
        {Array.from({ length: dayCount }, (_, index) => {
          const day = index + 1;
          const date = new Date(Date.UTC(year, monthIndex, day)).toISOString().slice(0, 10);
          const entry = byDate.get(date);
          const weekday = `${WEEKDAYS[(firstWeekday + index) % 7]}요일`;
          const regularlyClosed = closedWeekdays.has(weekday);
          const holidayName = autoCloseHolidays ? getKoreanHoliday(date, dynamicHolidays) : null;
          const isTempHoliday = Boolean(
            autoCloseHolidays && !entry && isNewlyDetectedTemporaryHoliday(date, dynamicHolidays),
          );
          const defaultClosed = regularlyClosed || Boolean(holidayName);
          const status = entry
            ? (entry.open ? (defaultClosed ? "정상진료" : "변경") : "휴진")
            : (holidayName ? formatCompactHolidayLabel(holidayName) : undefined);
          const closed = entry ? !entry.open : defaultClosed;
          const accessibleStatus = entry
            ? (entry.open ? (defaultClosed ? "정상진료" : "변경") : "휴진")
            : (holidayName ? `${holidayName} 휴진` : (regularlyClosed ? "정기 휴진" : ""));

          const cellToneClass = entry
            ? entry.open
              ? "bg-blue-50/90 ring-1 ring-inset ring-blue-200/80"
              : "bg-red-50/85 ring-1 ring-inset ring-red-200/80 text-red-700"
            : isTempHoliday
              ? "bg-amber-50/95 ring-1 ring-inset ring-amber-300 text-red-700"
              : holidayName
                ? "bg-rose-50/80 ring-1 ring-inset ring-rose-200/80 text-red-700"
                : closed
                  ? "text-red-700"
                  : "";

          const badgeToneClass = entry
            ? entry.open
              ? "rounded-full bg-blue-100/90 px-1.5 font-medium text-blue-800"
              : "rounded-full bg-red-100/90 px-1.5 font-medium text-red-700"
            : isTempHoliday
              ? "rounded-full bg-amber-100 px-1.5 font-medium text-amber-950"
              : holidayName
                ? "rounded-full bg-rose-100/90 px-1.5 font-medium text-red-700"
                : "text-red-700";

          return (
            <button
              key={date}
              type="button"
              disabled={disabled}
              aria-label={`${year}년 ${monthIndex + 1}월 ${day}일${accessibleStatus ? ` ${accessibleStatus}` : ""}`}
              aria-current={date === today ? "date" : undefined}
              aria-pressed={!defaultClosed && entry?.open ? undefined : Boolean(entry && entry.open === defaultClosed)}
              onClick={() => onSelectDate(date, defaultClosed, weekday)}
              className={`flex min-h-16 min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg px-0.5 text-base hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-blue-700 disabled:opacity-50 aria-[current=date]:font-bold aria-pressed:bg-blue-100 lg:min-h-14 ${cellToneClass}`}
            >
              <span className="tabular-nums leading-tight">{day}</span>
              <span
                aria-hidden="true"
                className={`h-4 max-w-full truncate whitespace-nowrap text-[10px] leading-4 tracking-tight sm:text-[11px] sm:tracking-normal ${status ? badgeToneClass : ""}`}
              >
                {status}
              </span>
            </button>
          );
        })}
      </div>

      {/* 달력 범례 + 공휴일 자동 동기화 상태 */}
      <div
        data-testid="hours-calendar-legend"
        className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-[var(--border)] px-2 pt-3 text-xs text-[var(--muted)] sm:px-0"
      >
        <ul className="flex flex-wrap items-center gap-x-3 gap-y-1.5" aria-label="달력 표기 안내">
          <li className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-red-600/80" aria-hidden="true" />
            <span>정기 휴진</span>
          </li>
          {autoCloseHolidays && (
            <li className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-sm border border-rose-300 bg-rose-100" aria-hidden="true" />
              <span>공휴일·근로자의 날(자동)</span>
            </li>
          )}
          <li className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-sm border border-red-300 bg-red-100" aria-hidden="true" />
            <span>수동 휴진</span>
          </li>
          <li className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-sm border border-blue-300 bg-blue-100" aria-hidden="true" />
            <span>정상·변경 진료</span>
          </li>
        </ul>

        {autoCloseHolidays && onRefreshHolidays && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] text-[var(--muted)]">
              동기화: {SYNC_SOURCE_LABELS[holidaySyncSource]}
            </span>
            <button
              type="button"
              disabled={disabled || refreshingHolidays}
              onClick={onRefreshHolidays}
              className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--background)] px-2.5 py-1 text-xs font-medium text-[var(--foreground)] transition-colors hover:border-[var(--color-primary)]/40 hover:bg-blue-50/60 disabled:opacity-50 sm:min-h-9"
            >
              <RefreshCw
                size={12}
                aria-hidden="true"
                className={refreshingHolidays ? "motion-safe:animate-spin" : ""}
              />
              {refreshingHolidays ? "동기화 중…" : "공휴일 새로고침"}
            </button>
          </div>
        )}
      </div>

      {holidayRefreshMessage && (
        <p role="status" className="mt-1.5 px-2 text-xs text-[var(--muted)] sm:px-0">
          {holidayRefreshMessage}
        </p>
      )}
      {holidayExpiringSoon && (
        <p role="status" className="mt-2 px-2 text-xs text-amber-900 sm:px-0">
          법정 공휴일 내장 테이블이 {HOLIDAY_COVERAGE_END_YEAR}년까지 등록되어 있습니다. 내년 공휴일 갱신이 필요합니다.
        </p>
      )}
      {notice && <p role="status" className="mt-2 text-sm text-red-700">{notice}</p>}
    </AdminSurface>
  );
}

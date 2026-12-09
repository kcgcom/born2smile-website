"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState, type Ref } from "react";
import { AdminActionButton, AdminSurface } from "@/components/admin/AdminChrome";
import { getTodayKST } from "@/lib/date";
import {
  getKoreanHoliday,
  HOLIDAY_COVERAGE_END_YEAR,
  isHolidayTableExpiringSoon,
  isPublicHolidayAutoCloseEnabled,
} from "@/lib/korean-holidays";
import type { SiteHours } from "@/lib/site-config-supabase";

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

interface HoursExceptionCalendarProps {
  schedule: SiteHours["schedule"];
  exceptions: SiteHours["exceptions"];
  closedDays?: string;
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

  function changeMonth(offset: number) {
    setMonth((current) => new Date(Date.UTC(current.getUTCFullYear(), current.getUTCMonth() + offset, 1)));
  }

  return (
    <AdminSurface ref={ref} tabIndex={-1} tone="white" role="region" aria-label="휴진일 달력" className="rounded-2xl px-1 pb-2 sm:p-6">
      <div className="flex items-center justify-between gap-2 px-2 py-2 sm:px-0 sm:pt-0">
        <AdminActionButton tone="dark" aria-label="이전 달" onClick={() => changeMonth(-1)} className="size-12 shrink-0 p-0! focus-visible:outline-2 focus-visible:outline-blue-700">
          <ChevronLeft size={24} aria-hidden="true" />
        </AdminActionButton>
        <h2 aria-live="polite" className="text-lg font-bold">{year}년 {monthIndex + 1}월</h2>
        <AdminActionButton tone="dark" aria-label="다음 달" onClick={() => changeMonth(1)} className="size-12 shrink-0 p-0! focus-visible:outline-2 focus-visible:outline-blue-700">
          <ChevronRight size={24} aria-hidden="true" />
        </AdminActionButton>
      </div>
      <div className="grid grid-cols-7 sm:gap-1">
        {WEEKDAYS.map((day) => <span key={day} aria-hidden="true" className="py-1 text-center text-xs text-[var(--muted)]">{day}</span>)}
        {Array.from({ length: firstWeekday }, (_, index) => <span key={index} aria-hidden="true" />)}
        {Array.from({ length: dayCount }, (_, index) => {
          const day = index + 1;
          const date = new Date(Date.UTC(year, monthIndex, day)).toISOString().slice(0, 10);
          const entry = byDate.get(date);
          const weekday = `${WEEKDAYS[(firstWeekday + index) % 7]}요일`;
          const regularlyClosed = closedWeekdays.has(weekday);
          const holidayName = autoCloseHolidays ? getKoreanHoliday(date) : null;
          const defaultClosed = regularlyClosed || Boolean(holidayName);
          const status = entry
            ? (entry.open ? (defaultClosed ? "정상진료" : "변경") : "휴진")
            : (holidayName ? formatCompactHolidayLabel(holidayName) : undefined);
          const closed = entry ? !entry.open : defaultClosed;
          const accessibleStatus = entry
            ? (entry.open ? (defaultClosed ? "정상진료" : "변경") : "휴진")
            : (holidayName ? `${holidayName} 휴진` : (regularlyClosed ? "정기 휴진" : ""));

          return (
            <button
              key={date}
              type="button"
              disabled={disabled}
              aria-label={`${year}년 ${monthIndex + 1}월 ${day}일${accessibleStatus ? ` ${accessibleStatus}` : ""}`}
              aria-current={date === today ? "date" : undefined}
              aria-pressed={!defaultClosed && entry?.open ? undefined : Boolean(entry && entry.open === defaultClosed)}
              onClick={() => onSelectDate(date, defaultClosed, weekday)}
              className={`flex min-h-16 min-w-0 flex-col items-center justify-center rounded-lg px-0.5 text-base hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-blue-700 disabled:opacity-50 aria-[current=date]:font-bold aria-pressed:bg-blue-100 lg:min-h-13 ${closed ? "text-red-700" : ""}`}
            >
              <span className="tabular-nums">{day}</span>
              <span aria-hidden="true" className={`h-4 max-w-full truncate whitespace-nowrap text-[11px] leading-4 tracking-tight sm:text-xs sm:tracking-normal ${entry?.open ? "text-blue-800" : "text-red-700"}`}>
                {status}
              </span>
            </button>
          );
        })}
      </div>
      {holidayExpiringSoon && (
        <p role="status" className="mt-2 px-2 text-xs text-amber-900 sm:px-0">
          법정 공휴일 자동 휴진 테이블이 {HOLIDAY_COVERAGE_END_YEAR}년까지 등록되어 있습니다. 내년 공휴일 갱신이 필요합니다.
        </p>
      )}
      {notice && <p role="status" className="mt-2 text-sm text-red-700">{notice}</p>}
    </AdminSurface>
  );
}

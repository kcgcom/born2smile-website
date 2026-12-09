"use client";

import { Clock } from "lucide-react";
import type { PublicSiteHours } from "@/lib/site-config-supabase";
import { useClinicStatus } from "./ClinicStatusProvider";
import { ClinicStatusBadge } from "./ClinicStatusBadge";

export function FooterHoursList({ hours }: { hours: PublicSiteHours }) {
  const { status } = useClinicStatus();
  const visibleStatus = status && !status.hideBadge ? status : null;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 md:max-w-80">
        <h3 className="flex items-center gap-2 text-xl font-bold text-white md:text-lg">
          <Clock size={18} className="text-[var(--color-gold-light)]" aria-hidden="true" />
          진료시간
        </h3>
        <div className="flex min-h-6 items-center" data-testid="footer-clinic-status">
          {visibleStatus && (
            <ClinicStatusBadge detail={visibleStatus} variant="dark" size="sm" showIcon={false} />
          )}
        </div>
      </div>

      <ul className="space-y-1.5 text-lg md:max-w-80 md:text-base">
        {hours.schedule.map((item) => {
          const isToday = Boolean(status && status.todayWeekdayKo === item.day);
          return (
            <li
              key={item.day}
              data-today={isToday ? "true" : undefined}
              className={`flex items-center justify-between rounded-md px-2 py-0.5 -mx-2 ${
                isToday ? "bg-white/10 font-semibold text-white" : ""
              }`}
            >
              <span className="flex items-center gap-1.5">
                <span>
                  {item.day}
                  {"note" in item && item.note && (
                    <span className="ml-1 font-normal text-[var(--color-gold-light)]">
                      ({item.note})
                    </span>
                  )}
                </span>
                {isToday && (
                  <span className="rounded-full bg-[var(--color-gold)]/25 px-1.5 py-0.5 text-[11px] font-semibold text-[var(--color-gold-light)]">
                    오늘
                  </span>
                )}
              </span>
              <span
                className={`tabular-nums ${
                  item.open ? "text-white" : isToday ? "text-gray-200" : "text-gray-400"
                }`}
              >
                {item.time}
              </span>
            </li>
          );
        })}
        <li className="mt-2 border-t border-gray-700 pt-2 tabular-nums text-gray-400">
          점심시간 {hours.lunchTime}
          {hours.closedDays ? ` · ${hours.closedDays}` : ""}
        </li>
        {hours.notice && <li className="text-gray-400">{hours.notice}</li>}
        {hours.needsVisitConfirmation && (
          <li className="text-sm font-medium text-white">
            최근 휴진·시간 변경이 반영되지 않았을 수 있습니다. 방문 전 전화로 확인해 주세요.
          </li>
        )}
        {hours.exceptions.length > 0 && (
          <li className="border-t border-gray-700 pt-2 text-gray-400">
            <div className="mb-1 text-white">임시 휴진 · 변경 진료</div>
            <ul className="space-y-1 text-sm">
              {hours.exceptions.map((exception, index) => (
                <li key={`${exception.date}-${index}`}>
                  <span className="tabular-nums text-white">{exception.date}</span>
                  <span className="ml-2 tabular-nums">
                    {exception.time || (exception.open ? "변경 진료 (전화 문의)" : "휴진")}
                  </span>
                  {exception.note ? (
                    <span className="ml-1 text-[var(--color-gold-light)]">({exception.note})</span>
                  ) : null}
                </li>
              ))}
            </ul>
          </li>
        )}
      </ul>
    </div>
  );
}

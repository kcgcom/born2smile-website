"use client";

import { AdminSurface } from "@/components/admin/AdminChrome";
import type { SiteHours } from "@/lib/site-config-supabase";
import { AdminErrorState } from "../AdminErrorState";
import { LoadingPlaceholder } from "../shared";
import { useAdminApi } from "../useAdminApi";

export function HoursScheduleSummary({ hours }: { hours: SiteHours }) {
  return (
    <div className="space-y-3 text-sm leading-5">
      <dl className="space-y-2">
        {hours.schedule.map((row) => (
          <div key={row.day} className="flex items-baseline justify-between gap-3">
            <dt className="min-w-0 font-normal">
              <span className={row.open ? "text-[var(--foreground)]" : "text-[var(--muted)]"}>{row.day}</span>
              {row.note && <span className="ml-1 text-xs text-[var(--muted)]">({row.note})</span>}
            </dt>
            <dd className={`shrink-0 tabular-nums ${row.open ? "font-medium text-[var(--foreground)]" : "font-normal text-[var(--muted)]"}`}>
              {row.open ? row.time : "휴진"}
            </dd>
          </div>
        ))}
      </dl>
      <div className="border-t border-[var(--border)]/80 pt-3 leading-6 tabular-nums text-[var(--muted)]">
        <p>점심시간 {hours.lunchTime || "미설정"} · {hours.closedDays || "휴진일 미설정"}</p>
        {hours.notice && <p className="mt-0.5">{hours.notice}</p>}
      </div>
    </div>
  );
}

export function HoursSummaryCard() {
  const { data, loading, error, refetch } = useAdminApi<SiteHours>("/api/admin/site-config/hours");

  return (
    <AdminSurface tone="white" role="region" aria-label="진료시간" className="h-full space-y-3 rounded-2xl p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold text-[var(--foreground)]">진료시간 (읽기 전용)</h2>
        <a
          href="https://desk.born2smile.co.kr"
          target="_blank"
          rel="noreferrer"
          className="text-xs font-semibold text-blue-700 underline underline-offset-2 hover:text-blue-800"
        >
          desk.born2smile.co.kr에서 수정
        </a>
      </div>
      {loading && !data && <LoadingPlaceholder />}
      {(error || (!loading && !data)) && (
        <AdminErrorState message={`진료시간 조회 실패: ${error ?? "설정 데이터를 불러올 수 없습니다."}`} onRetry={refetch} />
      )}
      {data && <HoursScheduleSummary hours={data} />}
    </AdminSurface>
  );
}

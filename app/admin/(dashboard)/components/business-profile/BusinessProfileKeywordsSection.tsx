"use client";

import { AdminSurface } from "@/components/admin/AdminChrome";
import type { BusinessProfileKeywordsSection } from "@/lib/admin-business-profile";

const COUNT = new Intl.NumberFormat("ko-KR");

export function BusinessProfileKeywordsSection({
  section,
}: {
  section: BusinessProfileKeywordsSection;
}) {
  const maxImpressions = section.status === "ok"
    ? Math.max(...section.items.map((item) => item.impressions ?? item.threshold ?? 0), 1)
    : 1;

  return (
    <AdminSurface tone="white" className="rounded-2xl p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-[var(--foreground)]">구글 프로필 유입 검색어</h2>
          <p className="mt-1 text-xs text-[var(--muted)]">
            환자가 구글 지도·검색에서 병원 프로필을 찾은 월별 검색어입니다.
          </p>
        </div>
        {section.status === "ok" && (
          <span className="shrink-0 text-xs tabular-nums text-slate-500">{section.periodLabel}</span>
        )}
      </div>

      {section.status === "unavailable" ? (
        <p className="mt-4 rounded-xl bg-slate-50 px-4 py-5 text-sm text-slate-600">
          {section.message}
        </p>
      ) : section.items.length === 0 ? (
        <p className="mt-4 rounded-xl bg-slate-50 px-4 py-5 text-sm text-slate-600">
          선택 기간에 집계된 유입 검색어가 없습니다.
        </p>
      ) : (
        <>
          <ol className="mt-4 space-y-2">
            {section.items.map((item, index) => {
              const valueForBar = item.impressions ?? item.threshold ?? 0;
              const widthPercent = Math.max(6, Math.round((valueForBar / maxImpressions) * 100));
              const countLabel = item.impressions !== null
                ? `${COUNT.format(item.impressions)}회`
                : item.threshold !== null
                  ? `${COUNT.format(item.threshold)}회 미만`
                  : "집계 중";

              return (
                <li key={item.keyword} className="rounded-xl bg-slate-50 px-3 py-2">
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="w-5 shrink-0 text-xs font-semibold tabular-nums text-slate-400">
                        {index + 1}
                      </span>
                      <span className="truncate font-medium text-slate-900">{item.keyword}</span>
                    </div>
                    <span className="shrink-0 text-xs font-semibold tabular-nums text-slate-700">
                      {countLabel}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/70">
                    <div
                      className={`h-full rounded-full ${item.impressions !== null ? "bg-blue-600" : "bg-slate-400"}`}
                      style={{ width: `${widthPercent}%` }}
                    />
                  </div>
                </li>
              );
            })}
          </ol>
          {section.items.some((item) => item.impressions === null && item.threshold !== null) && (
            <p className="mt-3 text-xs text-[var(--muted)]">
              적은 검색량은 &ldquo;N회 미만&rdquo;으로 표시됩니다.
            </p>
          )}
        </>
      )}
    </AdminSurface>
  );
}

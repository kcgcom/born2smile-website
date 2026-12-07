"use client";

import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { AdminActionLink, AdminPill, AdminSurface } from "@/components/admin/AdminChrome";
import type { BusinessProfileConsistencySection } from "@/lib/admin-business-profile";

export function BusinessProfileConsistencySection({
  section,
}: {
  section: BusinessProfileConsistencySection;
}) {
  return (
    <AdminSurface tone="white" className="rounded-2xl p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-bold text-[var(--foreground)]">병원 프로필 정보 일치 점검</h2>
            {section.status === "ok" && (
              <AdminPill tone={section.mismatchCount === 0 ? "success" : "warning"}>
                {section.mismatchCount === 0 ? "전체 일치" : `확인 필요 ${section.mismatchCount}건`}
              </AdminPill>
            )}
          </div>
          <p className="mt-1 text-xs text-[var(--muted)]">
            구글 프로필에 등록된 전화번호·웹사이트·기본 진료시간을 우리 사이트 설정과 대조합니다.
          </p>
        </div>
        <AdminActionLink tone="dark" href="/admin/operations/settings">
          병원 설정 보기
        </AdminActionLink>
      </div>

      {section.status === "unavailable" ? (
        <p className="mt-4 rounded-xl bg-slate-50 px-4 py-5 text-sm text-slate-600">
          {section.message}
        </p>
      ) : (
        <>
          <ul className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-200/80">
            {section.checks.map((item) => (
              <li
                key={item.field}
                className={`flex flex-col gap-2 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between ${
                  item.matched ? "bg-white" : "bg-amber-50/70"
                }`}
              >
                <div className="flex min-w-0 items-start gap-2.5">
                  {item.matched ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">{item.label}</p>
                    <p className="mt-0.5 break-all text-xs text-slate-600">
                      구글: <span className="font-medium text-slate-900">{item.googleValue}</span>
                      {" · "}사이트: <span className="font-medium text-slate-900">{item.siteValue}</span>
                    </p>
                    {item.note && <p className="mt-0.5 text-xs text-slate-500">{item.note}</p>}
                  </div>
                </div>
                <AdminPill tone={item.matched ? "success" : "warning"} className="self-start sm:self-auto">
                  {item.matched ? "일치" : "불일치"}
                </AdminPill>
              </li>
            ))}
          </ul>

          <details
            open={section.hoursDiffs.some((day) => !day.matched)}
            className="mt-3 rounded-xl border border-slate-200 px-3 py-1"
          >
            <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium text-slate-700 lg:min-h-8">
              요일별 정기 진료시간 상세 비교
            </summary>
            <div className="overflow-x-auto pb-2">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-600">
                    <th scope="col" className="py-2 pr-3">요일</th>
                    <th scope="col" className="p-2">구글 프로필</th>
                    <th scope="col" className="p-2">우리 사이트</th>
                    <th scope="col" className="p-2 text-right">상태</th>
                  </tr>
                </thead>
                <tbody>
                  {section.hoursDiffs.map((row) => (
                    <tr
                      key={row.day}
                      className={`border-t border-slate-100 ${row.matched ? "" : "bg-amber-50/70"}`}
                    >
                      <td className="whitespace-nowrap py-2 pr-3 font-medium text-slate-900">{row.day}</td>
                      <td className="p-2 text-slate-700">{row.googleTime}</td>
                      <td className="p-2 text-slate-700">{row.siteTime}</td>
                      <td className="whitespace-nowrap p-2 text-right">
                        <span className={`font-semibold ${row.matched ? "text-emerald-700" : "text-amber-800"}`}>
                          {row.matched ? (row.note ? "일치(점심 분리)" : "일치") : "불일치"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </AdminSurface>
  );
}

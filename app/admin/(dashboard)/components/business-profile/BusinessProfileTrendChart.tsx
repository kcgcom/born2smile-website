"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { AdminSurface } from "@/components/admin/AdminChrome";
import type { BusinessProfileDailyPoint } from "@/lib/admin-business-profile";
import { formatDateLabel } from "../traffic/charts/chart-constants";

type TrendMode = "impressions" | "actions";

const COUNT = new Intl.NumberFormat("ko-KR");

const TrendAreaChart = dynamic(
  () =>
    import("recharts").then(
      ({
        ResponsiveContainer,
        AreaChart,
        Area,
        XAxis,
        YAxis,
        Tooltip,
        CartesianGrid,
      }) => {
        function TrendAreaChartInner({
          data,
          mode,
        }: {
          data: BusinessProfileDailyPoint[];
          mode: TrendMode;
        }) {
          const formatted = data.map((point) => ({
            ...point,
            dateLabel: formatDateLabel(point.date),
          }));

          return (
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart
                data={formatted}
                margin={{ top: 6, right: 6, bottom: 0, left: -12 }}
              >
                <defs>
                  <linearGradient id="gbpPrimaryGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563EB" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#2563EB" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="gbpSecondaryGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0D9488" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#0D9488" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#F3F4F6" vertical={false} />
                <XAxis
                  dataKey="dateLabel"
                  tick={{ fontSize: 11, fill: "#6B7280" }}
                  tickLine={false}
                  axisLine={false}
                  interval="preserveStartEnd"
                />
                <YAxis
                  tick={{ fontSize: 11, fill: "#6B7280" }}
                  tickLine={false}
                  axisLine={false}
                  allowDecimals={false}
                  tickFormatter={(v: number) =>
                    v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(v)
                  }
                />
                <Tooltip
                  formatter={(value, name) => {
                    const labels: Record<string, string> = {
                      mapsImpressions: "지도 노출",
                      searchImpressions: "검색 노출",
                      directionRequests: "길찾기 요청",
                      callClicks: "전화 버튼 클릭",
                      websiteClicks: "웹사이트 클릭",
                    };
                    return [COUNT.format(Number(value ?? 0)), labels[String(name)] ?? String(name)];
                  }}
                  labelStyle={{ fontSize: 12, color: "#111827", fontWeight: 600 }}
                  contentStyle={{
                    borderRadius: 8,
                    border: "1px solid #E5E7EB",
                    fontSize: 12,
                  }}
                />
                {mode === "impressions" ? (
                  <>
                    <Area
                      type="monotone"
                      dataKey="mapsImpressions"
                      stroke="#2563EB"
                      strokeWidth={2}
                      fill="url(#gbpPrimaryGrad)"
                      dot={false}
                    />
                    <Area
                      type="monotone"
                      dataKey="searchImpressions"
                      stroke="#0D9488"
                      strokeWidth={2}
                      fill="url(#gbpSecondaryGrad)"
                      dot={false}
                    />
                  </>
                ) : (
                  <>
                    <Area
                      type="monotone"
                      dataKey="directionRequests"
                      stroke="#2563EB"
                      strokeWidth={2}
                      fill="url(#gbpPrimaryGrad)"
                      dot={false}
                    />
                    <Area
                      type="monotone"
                      dataKey="callClicks"
                      stroke="#D97706"
                      strokeWidth={2}
                      fill="none"
                      dot={false}
                    />
                    <Area
                      type="monotone"
                      dataKey="websiteClicks"
                      stroke="#0D9488"
                      strokeWidth={2}
                      fill="url(#gbpSecondaryGrad)"
                      dot={false}
                    />
                  </>
                )}
              </AreaChart>
            </ResponsiveContainer>
          );
        }
        return TrendAreaChartInner;
      },
    ),
  { ssr: false, loading: () => <div className="h-[220px]" role="status">차트 불러오는 중…</div> },
);

export function BusinessProfileTrendChart({
  data,
}: {
  data: BusinessProfileDailyPoint[];
}) {
  const [mode, setMode] = useState<TrendMode>("impressions");

  return (
    <AdminSurface tone="white" className="rounded-2xl p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[var(--foreground)]">일별 추이</h2>
          <p className="mt-1 text-xs text-[var(--muted)]">
            {mode === "impressions"
              ? "구글 지도·검색에서의 일별 노출 추이입니다."
              : "길찾기·전화·웹사이트 클릭의 일별 추이입니다."}
          </p>
        </div>
        <div role="group" aria-label="추이 지표 전환" className="inline-flex rounded-xl bg-slate-100 p-1">
          {([
            ["impressions", "노출 추이"],
            ["actions", "고객 행동"],
          ] as const).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={mode === value}
              onClick={() => setMode(value)}
              className={`min-h-11 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-blue-700 lg:min-h-8 ${
                mode === value ? "bg-white text-slate-900 shadow-2xs" : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {data.length === 0 ? (
        <p className="mt-4 py-8 text-center text-sm text-[var(--muted)]">
          선택 기간의 일별 데이터가 없습니다.
        </p>
      ) : (
        <>
          <div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-600">
            {mode === "impressions" ? (
              <>
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-blue-600" aria-hidden="true" />지도 노출</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-teal-600" aria-hidden="true" />검색 노출</span>
              </>
            ) : (
              <>
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-blue-600" aria-hidden="true" />길찾기 요청</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-amber-600" aria-hidden="true" />전화 버튼 클릭</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-teal-600" aria-hidden="true" />웹사이트 클릭</span>
              </>
            )}
          </div>

          <div
            role="img"
            aria-label={mode === "impressions" ? "구글 프로필 일별 노출 추이 차트" : "구글 프로필 일별 고객 행동 추이 차트"}
            className="mt-3"
          >
            <TrendAreaChart data={data} mode={mode} />
          </div>

          <details className="mt-3 rounded-xl border border-slate-200 px-3 py-1">
            <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium text-blue-800 lg:min-h-8">
              일별 수치 표 보기 ({data.length}일)
            </summary>
            <div className="max-h-72 overflow-auto pb-2">
              <table className="w-full text-left text-xs tabular-nums">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-600">
                    <th scope="col" className="py-2 pr-3">날짜</th>
                    <th scope="col" className="p-2 text-right">지도 노출</th>
                    <th scope="col" className="p-2 text-right">검색 노출</th>
                    <th scope="col" className="p-2 text-right">길찾기</th>
                    <th scope="col" className="p-2 text-right">전화</th>
                    <th scope="col" className="p-2 text-right">웹사이트</th>
                  </tr>
                </thead>
                <tbody>
                  {data.toReversed().map((row) => (
                    <tr key={row.date} className="border-t border-slate-100">
                      <td className="whitespace-nowrap py-1.5 pr-3 font-medium text-slate-900">{row.date}</td>
                      <td className="p-1.5 text-right">{COUNT.format(row.mapsImpressions)}</td>
                      <td className="p-1.5 text-right">{COUNT.format(row.searchImpressions)}</td>
                      <td className="p-1.5 text-right">{COUNT.format(row.directionRequests)}</td>
                      <td className="p-1.5 text-right">{COUNT.format(row.callClicks)}</td>
                      <td className="p-1.5 text-right">{COUNT.format(row.websiteClicks)}</td>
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

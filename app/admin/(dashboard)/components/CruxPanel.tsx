"use client";

import dynamic from "next/dynamic";
import type { CruxData } from "@/app/api/dev/crux/route";
import { AdminSurface } from "@/components/admin/AdminChrome";
import { AdminErrorState } from "./AdminErrorState";
import { useAdminApi } from "./useAdminApi";

const METRICS = [
  { id: "lcp", label: "LCP", unit: "ms", description: "첫 화면 표시 · 2.5초 이하면 양호" },
  { id: "inp", label: "INP", unit: "ms", description: "입력 반응 · 200ms 이하면 양호" },
  { id: "cls", label: "CLS", unit: "", description: "화면 밀림 · 0.10 이하면 양호" },
  { id: "ttfb", label: "TTFB", unit: "ms", description: "서버 첫 응답 · 800ms 이하면 양호" },
] as const;

function formatMetric(value: number | null | undefined, unit: string) {
  if (value == null) return "데이터 없음";
  return unit ? `${value.toLocaleString("ko-KR")} ${unit}` : value.toFixed(2);
}

const TrendChart = dynamic(
  () => import("recharts").then(({ ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip }) => {
    return function Chart({ history, metric }: { history: CruxData["history"]; metric: typeof METRICS[number] }) {
      return (
        <ResponsiveContainer width="100%" height={160}>
          <LineChart data={history} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
            <XAxis dataKey="end" tickFormatter={(date: string) => date.slice(5)} tick={{ fontSize: 11 }} minTickGap={18} />
            <YAxis width={48} tick={{ fontSize: 11 }} domain={[0, "auto"]} />
            <Tooltip formatter={value => [typeof value === "number" ? formatMetric(value, metric.unit) : "", metric.label]} />
            <Line dataKey={metric.id} stroke="#1d4ed8" strokeWidth={2} dot={{ r: 2 }} connectNulls={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      );
    };
  }),
  { ssr: false, loading: () => <div className="h-40" role="status">차트 불러오는 중…</div> },
);

export function CruxPanel() {
  const { data, loading, error, refetch } = useAdminApi<CruxData>("/api/dev/crux");
  const history = data?.history ?? [];
  const historyMetrics = METRICS.filter(metric => history.some(point => point[metric.id] != null));

  return (
    <AdminSurface tone="white" className="space-y-4 rounded-2xl p-4 sm:p-6">
      <div>
        <h2 className="text-lg font-bold break-keep text-slate-900">실사용 성능 추세</h2>
        <p className="mt-1 text-xs text-slate-600">전체 사이트 · 모든 기기 통합 · Chrome 실사용 데이터(CrUX)</p>
      </div>
      {loading && !data && <p role="status" className="text-sm text-slate-600">CrUX 데이터 불러오는 중…</p>}
      {error && <AdminErrorState compact message={error} onRetry={refetch} />}
      {data && (
        <>
          <div>
            <h3 className="text-sm font-medium text-slate-900">최신 28일 p75</h3>
            {data.latest && (
              <p className="mt-1 text-xs text-slate-600">{data.latest.start} ~ {data.latest.end}</p>
            )}
            {data.latestError ? (
              <p role="status" className="mt-1 text-sm text-slate-600">{data.latestError}</p>
            ) : data.latest ? (
              <dl className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {METRICS.map(metric => (
                  <div key={metric.id} className="rounded-lg bg-slate-50 p-2 sm:p-3">
                    <dt className="text-xs text-slate-600">{metric.label}</dt>
                    <dd className="mt-1 text-sm font-semibold tabular-nums text-slate-900">{formatMetric(data.latest?.[metric.id], metric.unit)}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p role="status" className="mt-1 text-sm text-slate-600">실사용 데이터가 없습니다.</p>
            )}
          </div>
          {historyMetrics.length ? (
            <>
              <p className="text-xs text-slate-500">
                28일 이동 집계 추이입니다.
              </p>
              <div className="grid gap-4 lg:grid-cols-2">
                {historyMetrics.map(metric => (
                  <div key={metric.id} className="min-w-0">
                    <h3 className="text-sm font-medium text-slate-900">{metric.label} 추세{metric.unit && ` (${metric.unit})`}</h3>
                    {metric.description && <p className="mt-1 text-xs leading-5 text-slate-600">{metric.description}</p>}
                    <TrendChart history={history} metric={metric} />
                  </div>
                ))}
              </div>
              <details className="text-sm text-slate-700">
                <summary className="inline-flex min-h-11 cursor-pointer items-center rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 md:min-h-8">기간별 수치 보기</summary>
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full text-left text-xs tabular-nums">
                    <thead><tr><th scope="col" className="whitespace-nowrap py-2 pr-3">수집 기간</th>{METRICS.map(metric => <th key={metric.id} scope="col" className="whitespace-nowrap p-2">{metric.label}</th>)}</tr></thead>
                    <tbody>
                      {history.toReversed().map(point => (
                        <tr key={point.end} className="border-t border-slate-200">
                          <th scope="row" className="whitespace-nowrap py-2 pr-3 font-normal">{point.start} ~ {point.end}</th>
                          {METRICS.map(metric => <td key={metric.id} className="whitespace-nowrap p-2">{formatMetric(point[metric.id], metric.unit)}</td>)}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            </>
          ) : <p role="status" className="text-sm text-slate-600">{data.historyError ? `주간 추세 · ${data.historyError}` : "표시할 주간 추세 데이터가 없습니다."}</p>}
        </>
      )}
    </AdminSurface>
  );
}

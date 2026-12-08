import { useId } from "react";
import dynamic from "next/dynamic";
import { formatDateLabel } from "./chart-constants";
import type { DailyTrendPoint } from "../types";

export const DailyTrendChart = dynamic(
  () =>
    import("recharts").then(
      ({
        ResponsiveContainer,
        ComposedChart,
        Area,
        Line,
        XAxis,
        YAxis,
        Tooltip,
        CartesianGrid,
      }) => {
        function DailyTrendChartInner({ data }: { data: DailyTrendPoint[] }) {
          const rawId = useId();
          const gradientId = `sessions-gradient-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;

          if (data.length === 0) {
            return (
              <p className="py-8 text-center text-sm text-[var(--muted)]">
                데이터가 없습니다
              </p>
            );
          }

          let rollingSum = 0;
          const formatted = data.map((d, index) => {
            rollingSum += d.sessions;
            if (index >= 7) rollingSum -= data[index - 7].sessions;
            const fallbackAvg = index >= 6 ? Math.round((rollingSum / 7) * 10) / 10 : null;
            const movingAvg7 = typeof d.movingAvg7 === "number" && Number.isFinite(d.movingAvg7)
              ? d.movingAvg7
              : fallbackAvg;
            return {
              ...d,
              movingAvg7,
              dateLabel: formatDateLabel(d.date),
            };
          });

          const hasMovingAvg = formatted.some((item) => item.movingAvg7 !== null);

          return (
            <div>
              {hasMovingAvg && (
                <div className="mb-1.5 flex items-center justify-end gap-3 text-[11px] text-[var(--muted)]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-blue-300" aria-hidden="true" />
                    일별 세션
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                    <span className="h-0.5 w-3 rounded-full bg-blue-700" aria-hidden="true" />
                    7일 이동평균
                  </span>
                </div>
              )}
              <ResponsiveContainer width="100%" height={200}>
                <ComposedChart
                  data={formatted}
                  margin={{ top: 4, right: 4, bottom: 0, left: -16 }}
                >
                  <defs>
                    <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.2} />
                      <stop offset="95%" stopColor="#3B82F6" stopOpacity={0.02} />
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
                    tickFormatter={(v: number) =>
                      v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(v)
                    }
                  />
                  <Tooltip
                    formatter={(value, name) => {
                      const num = Number(value ?? 0);
                      if (name === "movingAvg7") {
                        return [
                          num.toLocaleString("ko-KR", {
                            minimumFractionDigits: 1,
                            maximumFractionDigits: 1,
                          }),
                          "7일 이동평균",
                        ];
                      }
                      return [num.toLocaleString("ko-KR"), name === "sessions" ? "일별 세션" : "페이지뷰"];
                    }}
                    labelStyle={{ fontSize: 12, color: "#111827", fontWeight: 600 }}
                    contentStyle={{
                      borderRadius: 8,
                      border: "1px solid #E5E7EB",
                      fontSize: 12,
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="sessions"
                    stroke="#93C5FD"
                    strokeWidth={1.5}
                    fill={`url(#${gradientId})`}
                    dot={false}
                    activeDot={{ r: 3.5, fill: "#60A5FA" }}
                  />
                  {hasMovingAvg && (
                    <Line
                      type="monotone"
                      dataKey="movingAvg7"
                      stroke="#1D4ED8"
                      strokeWidth={2.25}
                      dot={false}
                      activeDot={{ r: 4, fill: "#1D4ED8" }}
                      connectNulls={false}
                    />
                  )}
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          );
        }
        return DailyTrendChartInner;
      },
    ),
  { ssr: false },
);

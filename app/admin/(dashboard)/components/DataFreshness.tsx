"use client";

import { useEffect, useState } from "react";
import { dataAgeDays } from "./analytics-display";

interface DataFreshnessProps {
  dataAsOf?: string;
  period?: { start: string; end: string };
  comparePeriod?: { start: string; end: string };
  updatedAt?: number | null;
  isValidating?: boolean;
  expectedDelayDays?: number;
  onRefresh?: () => void;
  metricHelp?: string;
}

export function DataFreshness({ dataAsOf, period, comparePeriod, updatedAt, isValidating, expectedDelayDays = 2, onRefresh, metricHelp }: DataFreshnessProps) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const update = () => setNow(new Date());
    update();
    const timer = window.setInterval(update, 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const age = dataAsOf && now ? dataAgeDays(dataAsOf, now) : null;
  const stale = age !== null && age > expectedDelayDays;
  const ageLabel = age === null ? "" : age === 0 ? "오늘" : age === 1 ? "1일 전" : `${age}일 전`;

  return (
    <div className={`relative w-full rounded-xl border px-3 py-2 text-xs lg:flex lg:w-auto lg:min-w-0 lg:flex-1 lg:items-center lg:justify-between lg:gap-3 lg:px-3.5 lg:py-2 ${stale ? "border-amber-300 bg-amber-50 text-amber-950" : "border-slate-200 bg-slate-50 text-slate-700"}`}>
      <div className="min-w-0 flex-1">
        <div className="space-y-0.5 lg:flex lg:flex-wrap lg:items-center lg:gap-x-3 lg:gap-y-0.5 lg:space-y-0">
          {period && <p className="tabular-nums">집계 기간: {period.start} ~ {period.end}</p>}
          {comparePeriod && <p className={`tabular-nums ${stale ? "text-amber-900/80" : "text-slate-500"}`}>직전 기간: {comparePeriod.start} ~ {comparePeriod.end}</p>}
          {dataAsOf && <p className="tabular-nums">데이터 기준: {dataAsOf}{ageLabel && ` (${ageLabel} 데이터)`}</p>}
        </div>
        {stale && <p role="status" className="mt-1.5 text-xs font-medium lg:mt-1">데이터 반영 지연 · 기준일 확인 필요</p>}
      </div>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-2 lg:mt-0 lg:shrink-0">
        <details className="min-w-0 flex-1 text-xs open:basis-full lg:flex-none lg:open:basis-auto">
          <summary className="flex min-h-11 cursor-pointer items-center rounded-md py-2.5 font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 lg:min-h-9 lg:py-2">집계·해석 기준</summary>
          <div className="space-y-2 pb-2 lg:absolute lg:right-0 lg:top-full lg:z-20 lg:mt-1 lg:w-96 lg:max-w-[calc(100vw-3rem)] lg:rounded-xl lg:border lg:border-slate-200 lg:bg-white lg:p-4 lg:text-slate-700 lg:shadow-lg">
            {updatedAt && <p>응답 확인: {new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", dateStyle: "short", timeStyle: "short" }).format(updatedAt)} KST (원천 서비스 반영 지연 가능)</p>}
            {!updatedAt && <p>원천 서비스 반영 지연이 있을 수 있습니다.</p>}
            {comparePeriod && <p>증감률은 직전 기간 대비 상대 변화(%)입니다.</p>}
            {metricHelp && <p>{metricHelp}</p>}
          </div>
        </details>
        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            disabled={isValidating}
            className="min-h-11 shrink-0 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:opacity-60 lg:min-h-9"
          >
            {isValidating ? "갱신 중…" : "데이터 다시 확인"}
          </button>
        )}
      </div>
    </div>
  );
}

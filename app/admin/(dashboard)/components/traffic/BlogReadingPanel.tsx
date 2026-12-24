"use client";

import { useState } from "react";
import useSWR from "swr";
import { readAdminUpdates } from "../readAdminUpdates";
import { AdminErrorState } from "../AdminErrorState";
import { DataTable } from "../DataTable";
import { MetricCard } from "../MetricCard";
import { SectionCard } from "./SectionCard";
import { readingRate, type ReadingReportUpdate, type ReadingPeriod } from "@/lib/blog/reading-report";

function dateKST(value: string) {
  return new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(value));
}

export function BlogReadingPanel({ period, titles }: { period: ReadingPeriod; titles: Map<string, string> }) {
  const [cursors, setCursors] = useState<Array<string | null>>([null]);
  const cursor = cursors.at(-1) ?? null;
  const page = cursors.length;
  const endpoint = `/api/admin/posthog/reading?period=${period}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`;
  const [progress, setProgress] = useState<Record<string, ReadingReportUpdate>>({});
  const { data: cached, isValidating, error, mutate } = useSWR<ReadingReportUpdate>(endpoint, async key => {
    let report: ReadingReportUpdate = {};
    await readAdminUpdates<ReadingReportUpdate>(key, update => {
      report = { ...report, ...update, meta: { ...report.meta, ...update.meta } };
      const snapshot = report;
      setProgress(previous => ({ ...previous, [key]: snapshot }));
    });
    return report;
  }, { shouldRetryOnError: false });
  const response = progress[endpoint] ?? cached;
  const data = response?.period === period && response.cursor === cursor ? response : undefined;
  const summary = data?.summary;
  const meta = data?.meta;
  const retry = () => { void mutate().catch(() => {}); };
  return (
    <SectionCard title="본문 읽기와 독자 반응 · PostHog">

      {!data && !error && isValidating && <p role="status">읽기 데이터를 불러오는 중…</p>}
      {error && <AdminErrorState compact message={error instanceof Error ? error.message : "읽기 분석 데이터를 불러오지 못했습니다."} onRetry={retry} />}
      {data?.configured === false && <p>연결 필요 · PostHog 조회 설정을 확인하세요.</p>}
      {data?.configured && <>
        {meta?.periodStart && meta.periodEndExclusive && <p className="mb-3 text-xs text-[var(--muted)]">
          집계: {dateKST(meta.periodStart)} ~ {dateKST(new Date(Date.parse(meta.periodEndExclusive) - 1).toISOString())} KST · 전일까지 완료된 기간 · {meta.measurementVersion}
          {meta.fetchedAt && <><br />요약 조회: {new Date(meta.fetchedAt).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })} KST</>}
          {meta.firstObservedAt && <> · 최초 관찰: {dateKST(meta.firstObservedAt)}</>}
        </p>}
        {data.warnings?.map(warning => <p key={warning} role="status" className="my-2 text-sm text-amber-700">{warning}</p>)}
        {Boolean(data.warnings?.length) && !isValidating && !error && (
          <button type="button" onClick={retry} className="mb-3 min-h-11 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700">읽기 데이터 다시 조회</button>
        )}
        {!summary && isValidating && <p role="status">읽기 요약을 불러오는 중…</p>}
        {summary && <>
          {summary.visits === 0 && <p className="mb-4 rounded-xl bg-slate-50 p-3 text-sm text-slate-700">선택 기간에 조회된 본문 읽기 데이터가 없습니다.</p>}
          <div className="mb-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <MetricCard label="측정 가능 세션·글" value={summary.visits ? summary.eligibleVisits.toLocaleString("ko-KR") : "—"} />
            <MetricCard label="유효 읽기율 (추정)" value={readingRate(summary.qualified, summary.eligibleVisits)} />
            <MetricCard label="30초 이상 읽기" value={readingRate(summary.time30, summary.eligibleVisits)} />
            <MetricCard label="본문 75% 도달" value={readingRate(summary.depth75, summary.eligibleVisits)} />
          </div>

        </>}
        {data.quality ? <p className="mb-4 text-xs text-[var(--muted)]">수집 점검: 속성 오류 {data.quality.invalidEvents}건 · 시작 없는 view {data.quality.orphanViews}건 · 중복 시작 {data.quality.duplicateStarts}건</p>
          : data.quality === undefined && isValidating ? <p role="status" className="mb-4 text-xs text-[var(--muted)]">수집 품질을 확인하는 중…</p>
          : <p className="mb-4 text-xs text-slate-500">수집 품질 확인 불가</p>}
        {!data.rows && isValidating && <p role="status">글별 목록을 불러오는 중…</p>}
        {data.rows && <DataTable mobileCards
          columns={[
            { key: "slug", label: "글", align: "left", render: row => <a href={row.path} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-blue-800 underline focus-visible:outline-2 focus-visible:outline-blue-700 md:min-h-0">{titles.get(row.slug) ?? row.slug}<span className="sr-only"> (새 창)</span></a> },
            { key: "eligibleVisits", label: "상세 / 읽기 표본", align: "right", render: row => <>{row.visits} / {row.eligibleVisits}{row.eligibleVisits < 30 && <span className="block text-xs text-slate-500">표본 부족</span>}</> },
            { key: "qualified", label: "유효 읽기", align: "right", render: row => readingRate(row.qualified, row.eligibleVisits) },
            { key: "solved", label: "해결 / 미해결", align: "right", render: row => <>{row.solved} / {row.unresolved}건</> },
            { key: "shares", label: "공유", align: "right", render: row => readingRate(row.shares, row.visits) },
            { key: "inquiries", label: "문의 연관", align: "right", render: row => <>{row.inquiries}건</> },
          ]}
          rows={data.rows} keyField="slug" emptyMessage="선택 기간에 표시할 글별 읽기 데이터가 없습니다."
        />}

        <details className="mt-3 text-xs text-[var(--muted)]"><summary className="inline-flex min-h-11 cursor-pointer items-center rounded py-2 font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 md:min-h-8">독자 반응 해석 기준</summary><p className="pb-3 leading-5">글 길이별 활성 시간·도달 깊이로 읽기를 추정하며(세션·글당 1회), 표본 30건 미만은 참고용입니다. 질문 해결은 마지막 선택 기준(미응답 제외), 문의 연관은 같은 세션의 네이버 예약·전화 클릭 기준(실제 예약·통화 완료와 다름)입니다.</p></details>
        <div className="mt-4 flex items-center gap-3 text-sm">
          <button type="button" disabled={page <= 1} onClick={() => setCursors(value => value.slice(0, -1))} className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 py-2 font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:opacity-40 lg:min-h-9 lg:py-1.5">이전 글 목록</button>
          <span>{page}{data.totalPosts !== undefined && data.pageSize ? ` / ${Math.max(1, Math.ceil(data.totalPosts / data.pageSize))}` : ""}</span>
          <button type="button" disabled={!data.nextCursor} onClick={() => setCursors(value => [...value, data.nextCursor ?? null])} className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 py-2 font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:opacity-40 lg:min-h-9 lg:py-1.5">다음 글 목록</button>
        </div>
      </>}
    </SectionCard>
  );
}

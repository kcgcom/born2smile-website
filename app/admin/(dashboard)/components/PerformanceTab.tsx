"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import { Smartphone, Monitor, RefreshCw, ChevronDown } from "lucide-react";
import { AdminActionButton, AdminPill, AdminSurface } from "@/components/admin/AdminChrome";
import { forceRefetchAdminApi, useAdminApi } from "@/app/admin/(dashboard)/components/useAdminApi";
import { AdminErrorState } from "@/app/admin/(dashboard)/components/AdminErrorState";
import { AdminLoadingSkeleton } from "@/app/admin/(dashboard)/components/AdminLoadingSkeleton";
import { ApiSourceBadge } from "@/app/admin/(dashboard)/components/insight/ApiSourceBadge";
import { CruxPanel } from "./CruxPanel";
import { PAGESPEED_TARGETS, type PageSpeedTarget } from "@/lib/pagespeed-targets";

// --- Types ---

interface PSICategory {
  id: string;
  title: string;
  score: number | null;
}

interface PSIAuditItem {
  url: string;
  wastedMs?: number;
  wastedBytes?: number;
  totalBytes?: number;
}

interface PSIAudit {
  id: string;
  title: string;
  score: number | null;
  displayValue?: string;
  description?: string;
  savingsMs?: number;
  savingsBytes?: number;
  items?: PSIAuditItem[];
}

interface PSIMetric {
  id: "lcp" | "fcp" | "tbt" | "cls";
  label: string;
  displayValue: string;
  score: number | null;
}

interface PSIResult {
  strategy: "mobile" | "desktop";
  fetchedAt: string;
  url: string;
  categories: PSICategory[];
  metrics?: PSIMetric[];
  audits: PSIAudit[];
}

interface SinglePSIData {
  result: PSIResult | null;
  stale?: boolean;
}

type Strategy = "mobile" | "desktop";

type ActiveRefresh = {
  key: string;
  promise: Promise<{ error?: string }>;
};

let activeRefresh: ActiveRefresh | null = null;

// --- Helpers ---

function scoreColor(score: number | null): string {
  if (score == null) return "#9CA3AF";
  if (score >= 90) return "#0CCE6B";
  if (score >= 50) return "#FFA400";
  return "#FF4E42";
}

function scoreBg(score: number | null): string {
  if (score == null) return "bg-[var(--background)] text-[var(--muted)]";
  if (score >= 90) return "bg-green-50 text-green-700";
  if (score >= 50) return "bg-orange-50 text-orange-700";
  return "bg-red-50 text-red-700";
}

function scoreDot(score: number | null): string {
  if (score == null) return "bg-slate-300";
  if (score >= 90) return "bg-emerald-500";
  if (score >= 50) return "bg-amber-500";
  return "bg-red-500";
}

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

const CATEGORY_LABELS: Record<string, string> = {
  performance: "성능", accessibility: "접근성", seo: "검색 최적화", "best-practices": "권장사항",
};

// --- Inline Components ---

function ScoreGauge({
  score,
  label,
}: {
  score: number | null;
  label: string;
}) {
  const size = 80;
  const stroke = 6;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const progress = score != null ? (score / 100) * circumference : 0;
  const color = scoreColor(score);

  return (
    <div className="flex flex-col items-center gap-1">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        aria-hidden="true"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#E5E7EB"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeDasharray={circumference}
          strokeDashoffset={circumference - progress}
          strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          className="transition-all duration-700 motion-reduce:transition-none"
        />
        <text
          x={size / 2}
          y={size / 2}
          textAnchor="middle"
          dominantBaseline="central"
          className="text-lg font-bold tabular-nums"
          fill="#0f172a"
        >
          {score ?? "—"}
        </text>
      </svg>
      <span className="sr-only">점수: {score ?? "없음"}</span>
      <span className="text-xs text-[var(--muted)]">{label}</span>
    </div>
  );
}

// --- Main Component ---

export function PerformanceTab() {
  const [page, setPage] = useState<PageSpeedTarget>(PAGESPEED_TARGETS[0]);
  const [strategy, setStrategy] = useState<Strategy>("mobile");

  return (
    <div className="space-y-4 sm:space-y-5">
      <ApiSourceBadge sources={["pagespeedInsights"]} />
      <header>
        <h1 className="text-xl font-bold break-keep text-slate-900">사이트 성능</h1>
      </header>
      <PageSpeedResults page={page} onPageChange={setPage} strategy={strategy} setStrategy={setStrategy} />
      <CruxPanel />
    </div>
  );
}

function PageSpeedResults({ page, onPageChange, strategy, setStrategy }: {
  page: PageSpeedTarget;
  onPageChange: (page: PageSpeedTarget) => void;
  strategy: Strategy;
  setStrategy: (strategy: Strategy) => void;
}) {
  const [initialRefresh] = useState(() => activeRefresh);
  const [refreshingKey, setRefreshingKey] = useState<string | null>(() => initialRefresh?.key ?? null);
  const [refreshErrors, setRefreshErrors] = useState<Record<string, string | undefined>>({});
  const [expandedAudit, setExpandedAudit] = useState<string | null>(null);
  const mountedRef = useRef(true);
  const attachedRefreshRef = useRef<ActiveRefresh | null>(null);
  const handledInitialRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      attachedRefreshRef.current = null;
    };
  }, []);

  const attachRefresh = useCallback((entry: ActiveRefresh) => {
    if (attachedRefreshRef.current === entry) return;
    attachedRefreshRef.current = entry;
    setRefreshingKey(entry.key);
    setRefreshErrors(previous => ({ ...previous, [entry.key]: undefined }));
    void entry.promise.then(({ error }) => {
      if (!mountedRef.current || attachedRefreshRef.current !== entry) return;
      attachedRefreshRef.current = null;
      setRefreshingKey(null);
      if (error) {
        setRefreshErrors(previous => ({ ...previous, [entry.key]: error }));
      }
    });
  }, []);

  useEffect(() => {
    const initialEntry = handledInitialRef.current ? null : initialRefresh;
    handledInitialRef.current = true;
    const running = activeRefresh ?? initialEntry;
    if (running) {
      attachRefresh(running);
    }
  }, [attachRefresh, initialRefresh]);

  const home = page.id === "home";
  const currentKey = `${page.id}:${strategy}`;
  const targetQuery = home ? "" : `&target=${page.id}`;
  const mobileEndpoint = `/api/dev/pagespeed?strategy=mobile${targetQuery}`;
  const desktopEndpoint = `/api/dev/pagespeed?strategy=desktop${targetQuery}`;
  const { data: mobileData, loading: mobileLoading, isValidating: mobileValidating, error: mobileError } =
    useAdminApi<SinglePSIData>(mobileEndpoint, home || strategy === "mobile");
  const desktopEnabled = strategy === "desktop" || (home && (Boolean(mobileData) || Boolean(mobileError)));
  const { data: desktopData, loading: desktopLoading, isValidating: desktopValidating, error: desktopError } =
    useAdminApi<SinglePSIData>(desktopEndpoint, desktopEnabled);

  const currentData = strategy === "mobile" ? mobileData : desktopData;
  const currentLoading = strategy === "mobile" ? (mobileLoading || mobileValidating) : (desktopLoading || desktopValidating);
  const currentError = strategy === "mobile" ? mobileError : desktopError;

  const result = currentData?.result ?? null;
  const isStaleResponse = currentData?.stale === true;

  const refreshing = refreshingKey === currentKey;
  const refreshError = refreshErrors[currentKey];
  const handleRefresh = useCallback(() => {
    if (activeRefresh) {
      attachRefresh(activeRefresh);
      return;
    }
    const requestKey = `${page.id}:${strategy}`;
    const endpoint = strategy === "mobile" ? mobileEndpoint : desktopEndpoint;
    const entry: ActiveRefresh = {
      key: requestKey,
      promise: forceRefetchAdminApi<SinglePSIData>(endpoint)
        .then(() => ({}))
        .catch((error: unknown) => ({
          error: error instanceof Error ? error.message : "분석을 완료하지 못했습니다. 다시 시도해 주세요.",
        }))
        .finally(() => {
          if (activeRefresh === entry) {
            activeRefresh = null;
          }
        }),
    };
    activeRefresh = entry;
    attachRefresh(entry);
  }, [attachRefresh, page.id, strategy, mobileEndpoint, desktopEndpoint]);

  const fetchedTime = result ? new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
  }).format(new Date(result.fetchedAt)) : null;
  return (
    <>
      <AdminSurface tone="white" className="space-y-3 rounded-2xl p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0 flex-1 lg:max-w-sm">
            <label htmlFor="pagespeed-target" className="block text-sm font-semibold text-slate-900">Lighthouse 검사 페이지</label>
            <select
              id="pagespeed-target"
              value={page.id}
              onChange={event => {
                const selected = PAGESPEED_TARGETS.find(target => target.id === event.target.value);
                if (selected) {
                  setExpandedAudit(null);
                  onPageChange(selected);
                }
              }}
              className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-700"
            >
              {PAGESPEED_TARGETS.map(target => <option key={target.id} value={target.id}>{target.label}</option>)}
            </select>
          </div>
          <div role="group" aria-label="측정 환경" className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 sm:max-w-sm lg:w-64 lg:shrink-0">
            {(["mobile", "desktop"] as const).map(value => {
              const Icon = value === "mobile" ? Smartphone : Monitor;
              return <button key={value} type="button" aria-pressed={strategy === value}
                onClick={() => { setStrategy(value); setExpandedAudit(null); }}
                className={`flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${strategy === value ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"}`}>
                <Icon size={16} className="shrink-0" aria-hidden="true" />{value === "mobile" ? "모바일" : "데스크톱"}
              </button>;
            })}
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <div className="flex flex-wrap items-center gap-2 text-xs leading-5 text-slate-600">
            {fetchedTime && <p>측정 {fetchedTime} · 한국시간</p>}
            {isStaleResponse && <AdminPill tone="white">이전 측정 결과</AdminPill>}
          </div>
          <AdminActionButton onClick={handleRefresh} disabled={refreshingKey !== null} tone="dark" className="shrink-0 whitespace-nowrap text-sm">
            <RefreshCw size={14} aria-hidden="true" className={refreshing ? "animate-spin motion-reduce:animate-none" : ""} />
            {refreshing ? "분석 중…" : "새로 분석"}
          </AdminActionButton>
        </div>
        {isStaleResponse && !refreshing && <p className="text-xs leading-5 text-slate-500">최신 결과를 갱신하는 중입니다.</p>}
      </AdminSurface>
      {(refreshError || currentError) && <AdminErrorState compact={Boolean(result)} message={refreshError ?? currentError!} onRetry={refreshingKey === null ? handleRefresh : undefined} />}
      {result && (refreshError || currentError) && <p className="text-sm text-slate-600">분석에 실패해 이전 측정 결과를 표시합니다.</p>}
      {!result && (currentLoading || refreshing) && <AdminLoadingSkeleton variant="full" />}
      {!result && !currentLoading && !refreshing && !currentError && !refreshError && <p role="status" className="text-sm text-slate-600">측정 결과가 없습니다. 새로 분석을 눌러 주세요.</p>}
      {result && <>
        {/* Lighthouse 카테고리 점수 */}
        <AdminSurface tone="white" className="rounded-2xl p-4 sm:p-6">
          <h2 className="mb-4 text-lg font-bold break-keep text-[var(--foreground)]">
            Lighthouse 점수
          </h2>
          <p className="mb-4 text-xs leading-5 text-slate-600">기준: 90+ 양호 · 50~89 개선 필요 · 49 이하 낮음</p>
          <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
            {result.categories.map((cat) => (
              <ScoreGauge key={cat.id} score={cat.score} label={CATEGORY_LABELS[cat.id] ?? cat.title} />
            ))}
          </div>
          {result.metrics && result.metrics.length > 0 && (
            <div className="mt-5 border-t border-slate-100 pt-4">
              <h3 className="text-sm font-medium break-keep text-slate-900">핵심 실험실 지표</h3>
              <dl className="mt-2 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {result.metrics.map((metric) => (
                  <div key={metric.id} className="rounded-lg bg-slate-50 p-2 sm:p-3">
                    <dt className="flex items-center gap-1.5 text-xs text-slate-600">
                      <span className={`inline-block h-2 w-2 rounded-full ${scoreDot(metric.score)}`} aria-hidden="true" />
                      {metric.label}
                    </dt>
                    <dd className="mt-1 text-sm font-semibold tabular-nums text-slate-900">{metric.displayValue}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
        </AdminSurface>

        {/* 개선 기회 */}
        {result.audits.length > 0 && (
          <AdminSurface tone="white" className="rounded-2xl px-4 py-3 sm:px-6">
            <details key={currentKey} className="group">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-lg text-[var(--foreground)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 [&::-webkit-details-marker]:hidden">
                <h2 className="text-lg font-bold break-keep">개선 항목 ({result.audits.length}개)</h2>
                <ChevronDown size={16} aria-hidden="true" className="shrink-0 group-open:rotate-180" />
              </summary>
              <div className="space-y-2 pb-4 pt-2">
                {result.audits.map((audit) => {
                  const isExpanded = expandedAudit === audit.id;
                  const hasDetails = Boolean(
                    audit.description || audit.savingsMs || audit.savingsBytes || audit.items?.length
                  );
                  const rowContent = (
                    <>
                      <div className="flex min-w-0 items-center gap-2">
                        {hasDetails && (
                          <ChevronDown
                            size={14}
                            className={`shrink-0 text-[var(--muted)] transition-transform ${
                              isExpanded ? "rotate-180" : ""
                            }`}
                          />
                        )}
                        <span className="min-w-0 break-words text-sm font-medium leading-6 text-[var(--foreground)]">
                          {audit.title}
                        </span>
                      </div>
                      <div className="flex min-w-0 flex-wrap items-center gap-1.5 tabular-nums sm:shrink-0 sm:justify-end sm:gap-2">
                        {audit.savingsMs != null && audit.savingsMs > 0 && (
                          <span className="rounded-full bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700">
                            -{audit.savingsMs >= 1000
                              ? `${(audit.savingsMs / 1000).toFixed(1)}s`
                              : `${audit.savingsMs}ms`}
                          </span>
                        )}
                        {audit.savingsBytes != null && audit.savingsBytes > 0 && (
                          <span className="rounded-full bg-purple-50 px-2 py-0.5 text-xs font-medium text-purple-700">
                            -{formatBytes(audit.savingsBytes)}
                          </span>
                        )}
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs font-medium ${scoreBg(audit.score)}`}
                        >
                          점수 {audit.score ?? "—"}
                        </span>
                        {audit.displayValue && (
                          <span className="basis-full break-words text-xs text-[var(--muted)] sm:basis-auto">
                            {audit.displayValue}
                          </span>
                        )}
                      </div>
                    </>
                  );

                  return (
                    <div key={audit.id} className="overflow-hidden rounded-xl bg-[var(--background)]">
                      {hasDetails ? (
                        <button
                          type="button"
                          onClick={() => setExpandedAudit(isExpanded ? null : audit.id)}
                          aria-expanded={isExpanded}
                          className="flex w-full cursor-pointer flex-col items-stretch gap-2 px-4 py-3 text-left hover:bg-[var(--background)]/50 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-blue-700 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                        >
                          {rowContent}
                        </button>
                      ) : (
                        <div className="flex w-full flex-col items-stretch gap-2 px-4 py-3 text-left sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                          {rowContent}
                        </div>
                      )}

                      {/* 확장 상세 */}
                      {isExpanded && hasDetails && (
                        <div className="border-t border-[var(--border)] px-4 py-3 space-y-3">
                          {audit.description && (
                            <p className="text-xs leading-relaxed text-[var(--muted)]">
                              {audit.description}
                            </p>
                          )}
                          {audit.items && audit.items.length > 0 && (
                            <div className="space-y-1">
                              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
                                관련 리소스
                              </p>
                              <div className="rounded-md border border-[var(--border)] divide-y divide-[var(--border)] text-xs">
                                {audit.items.map((item, i) => (
                                  <div
                                    key={i}
                                    className="min-w-0 space-y-2 px-3 py-2"
                                  >
                                    <span
                                      className="block select-text break-all font-mono text-xs leading-5 text-[var(--foreground)]"
                                    >
                                      {item.url}
                                    </span>
                                    <div className="flex shrink-0 items-center gap-2 text-[var(--muted)]">
                                      {item.wastedMs != null && item.wastedMs > 0 && (
                                        <span>{item.wastedMs >= 1000 ? `${(item.wastedMs / 1000).toFixed(1)}s` : `${item.wastedMs}ms`}</span>
                                      )}
                                      {item.wastedBytes != null && item.wastedBytes > 0 && (
                                        <span>{formatBytes(item.wastedBytes)}</span>
                                      )}
                                      {item.totalBytes != null && !item.wastedBytes && (
                                        <span>{formatBytes(item.totalBytes)}</span>
                                      )}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </details>
          </AdminSurface>
        )}

        {/* 테스트 URL */}
        <p className="break-all text-center text-xs text-[var(--muted)]">
          테스트 URL: {result.url}
        </p>
      </>}
    </>
  );
}

import type { searchconsole_v1 } from "googleapis";
import { BASE_URL } from "./constants";
import { createSearchConsoleContext } from "./admin-search-console";
import { getSupabaseAdmin } from "./supabase-admin";
import { getBlogPostUrl, normalizeBlogCategory } from "./blog/category-slugs";
import { getTodayKST } from "./date";
import { compareSitemapUrls, decideSitemapSync, parseSitemapUrls, type SitemapHoldReason } from "./gsc-index-sitemap";
import { getAllResearchSlugsFresh } from "./research/papers";
import { getResearchSitemapUrls, getStaticSitemapUrls } from "./sitemap-urls";

export const INDEXING_BATCH_SIZE = 50;
export const INDEXING_MAX_BATCH_SIZE = 200;
const INDEXING_FULL_CYCLE_DAYS = 30;
const INDEXING_CONCURRENCY = 5;
const TABLE = "gsc_index_status";
const RUNS_TABLE = "gsc_index_monitor_runs";

export type IndexMonitorStatus =
  | "unchecked"
  | "indexed"
  | "discovered"
  | "crawled-not-indexed"
  | "unknown"
  | "excluded"
  | "failed";

export type RichResultsSeverity = "ERROR" | "WARNING";

export interface RichResultsIssue {
  type: string;
  severity: RichResultsSeverity;
  message: string;
}

export interface RichResultsObservation {
  verdict: string | null;
  errorCount: number;
  issues: RichResultsIssue[];
}

export interface IndexStatusItem {
  url: string;
  path: string;
  status: IndexMonitorStatus;
  inspectionResultLink?: string | null;
  verdict: string | null;
  coverageState: string | null;
  robotsTxtState: string | null;
  indexingState: string | null;
  pageFetchState: string | null;
  lastCrawlTime: string | null;
  userCanonical: string | null;
  googleCanonical: string | null;
  canonicalMismatch: boolean;
  richResultsVerdict?: string | null;
  richResultsErrorCount?: number;
  richResultsIssues?: RichResultsIssue[];
  inspectedAt: string | null;
  lastChangedAt: string | null;
  error: string | null;
}

interface IndexStatusRow {
  url: string;
  path: string;
  status: IndexMonitorStatus;
  verdict: string | null;
  coverage_state: string | null;
  inspection_result_link?: string | null;
  robots_txt_state: string | null;
  indexing_state: string | null;
  page_fetch_state: string | null;
  last_crawl_time: string | null;
  user_canonical: string | null;
  google_canonical: string | null;
  canonical_mismatch: boolean;
  rich_results_verdict?: string | null;
  rich_results_error_count?: number | null;
  rich_results_issues?: RichResultsIssue[] | null;
  confirmed_signature: string | null;
  confirmed_status: IndexMonitorStatus | null;
  pending_count: number;
  inspected_at: string | null;
  last_changed_at: string | null;
  next_inspect_at: string;
  error_message: string | null;
}

interface IndexObservation {
  status: Exclude<IndexMonitorStatus, "unchecked" | "failed">;
  verdict: string | null;
  coverageState: string | null;
  robotsTxtState: string | null;
  indexingState: string | null;
  pageFetchState: string | null;
  lastCrawlTime: string | null;
  userCanonical: string | null;
  googleCanonical: string | null;
  canonicalMismatch: boolean;
  signature: string;
}

interface ActiveSitemap {
  urls: string[];
  last_verified_at: string | null;
  hold_reason: SitemapHoldReason | null;
  hold_since: string | null;
  hold_differences: number | null;
  items: IndexStatusRow[];
}

export interface IndexingMonitorData {
  summary: Record<IndexMonitorStatus, number> & {
    total: number;
    needsAttention: number;
    richResultsErrors: number;
    richResultsWarnings: number;
  };
  items: IndexStatusItem[];
  sitemapHold: {
    reason: SitemapHoldReason;
    since: string | null;
    differences: number | null;
    currentDifferences?: ReturnType<typeof compareSitemapUrls> | null;
  } | null;
  lastRun: {
    status: string;
    processed: number;
    succeeded: number;
    failed: number;
    completedAt: string | null;
    error: string | null;
  } | null;
};

export type IndexMonitorRunStatus = "completed" | "completed_with_errors" | "failed";

export interface IndexMonitorRunResult {
  skipped: boolean;
  processed: number;
  succeeded: number;
  failed: number;
  status: IndexMonitorRunStatus | "skipped";
  confirmedRegressions: number;
  confirmedCanonicalMismatches: number;
  confirmedRichResultsErrors: number;
}

function normalizeCanonical(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    url.hash = "";
    url.search = "";
    return url.toString().replace(/\/$/, "");
  } catch {
    return value.replace(/\/$/, "");
  }
}

export function classifyIndexStatus(result: searchconsole_v1.Schema$IndexStatusInspectionResult): IndexObservation {
  const coverageState = result.coverageState ?? null;
  let status: IndexObservation["status"];
  if (result.verdict === "PASS") {
    status = "indexed";
  } else if (coverageState?.toLowerCase().includes("discovered")) {
    status = "discovered";
  } else if (coverageState?.toLowerCase().includes("crawled")) {
    status = "crawled-not-indexed";
  } else if (coverageState?.toLowerCase().includes("unknown")) {
    status = "unknown";
  } else {
    status = "excluded";
  }

  const userCanonical = result.userCanonical ?? null;
  const googleCanonical = result.googleCanonical ?? null;
  const canonicalMismatch = Boolean(
    userCanonical &&
    googleCanonical &&
    normalizeCanonical(userCanonical) !== normalizeCanonical(googleCanonical),
  );
  const signature = [
    status,
    result.verdict ?? "",
    coverageState ?? "",
    result.robotsTxtState ?? "",
    result.indexingState ?? "",
    result.pageFetchState ?? "",
    normalizeCanonical(userCanonical) ?? "",
    normalizeCanonical(googleCanonical) ?? "",
  ].join("|");

  return {
    status,
    verdict: result.verdict ?? null,
    coverageState,
    robotsTxtState: result.robotsTxtState ?? null,
    indexingState: result.indexingState ?? null,
    pageFetchState: result.pageFetchState ?? null,
    lastCrawlTime: result.lastCrawlTime ?? null,
    userCanonical,
    googleCanonical,
    canonicalMismatch,
    signature,
  };
}

/**
 * Search Console Rich Results 검사 결과에서 오류(ERROR)·경고(WARNING)만 중복 제거해 요약한다.
 */
export function classifyRichResults(
  result?: searchconsole_v1.Schema$RichResultsInspectionResult | null,
): RichResultsObservation {
  if (!result) {
    return { verdict: null, errorCount: 0, issues: [] };
  }
  const issues: RichResultsIssue[] = [];
  const seen = new Set<string>();
  for (const detected of result.detectedItems ?? []) {
    const type = detected.richResultType?.trim() || "Rich Result";
    for (const item of detected.items ?? []) {
      for (const issue of item.issues ?? []) {
        if (issue.severity !== "ERROR" && issue.severity !== "WARNING") continue;
        const message = issue.issueMessage?.trim() || "알 수 없는 구조화 데이터 문제";
        const dedupKey = `${type}|${issue.severity}|${message}`;
        if (seen.has(dedupKey)) continue;
        seen.add(dedupKey);
        issues.push({ type, severity: issue.severity, message });
      }
    }
  }
  const errorCount = issues.filter((issue) => issue.severity === "ERROR").length;
  return {
    verdict: result.verdict ?? null,
    errorCount,
    issues,
  };
}

export function selectInspectionBatch<T extends {
  url: string;
  inspectedAt: string | null;
  nextInspectionAt?: string | null;
  pendingCount?: number;
  error?: string | null;
}>(
  items: T[],
  limit = INDEXING_BATCH_SIZE,
  now = new Date().toISOString(),
): T[] {
  return items
    .filter((item) => item.nextInspectionAt == null || item.nextInspectionAt <= now)
    .sort((a, b) => {
      const aPriority = a.error ? 0 : (a.pendingCount ?? 0) > 0 ? 1 : a.inspectedAt == null ? 2 : 3;
      const bPriority = b.error ? 0 : (b.pendingCount ?? 0) > 0 ? 1 : b.inspectedAt == null ? 2 : 3;
      if (aPriority !== bPriority) return aPriority - bPriority;
      const nextCompare = (a.nextInspectionAt ?? "").localeCompare(b.nextInspectionAt ?? "");
      if (nextCompare !== 0) return nextCompare;
      if (a.inspectedAt == null && b.inspectedAt != null) return -1;
      if (a.inspectedAt != null && b.inspectedAt == null) return 1;
      return (a.inspectedAt ?? "").localeCompare(b.inspectedAt ?? "") || a.url.localeCompare(b.url);
    })
    .slice(0, limit);
}

export function getDailyInspectionLimit(totalUrls: number): number {
  return Math.min(
    INDEXING_MAX_BATCH_SIZE,
    Math.max(INDEXING_BATCH_SIZE, Math.ceil(totalUrls / INDEXING_FULL_CYCLE_DAYS)),
  );
}

export function getInspectionErrorStatus(error: unknown): number | null {
  if (!error || typeof error !== "object") return null;
  const candidate = error as { code?: unknown; response?: { status?: unknown } };
  const rawStatus = candidate.response?.status ?? candidate.code;
  const status = typeof rawStatus === "string" ? Number.parseInt(rawStatus, 10) : rawStatus;
  return typeof status === "number" && Number.isFinite(status) ? status : null;
}

export function getRunCompletionStatus(succeeded: number, failed: number): IndexMonitorRunStatus {
  if (failed === 0) return "completed";
  if (succeeded === 0) return "failed";
  return "completed_with_errors";
}

export function shouldAlertRunFailures(succeeded: number, failed: number): boolean {
  const total = succeeded + failed;
  return total > 0 && failed / total >= 0.5;
}

/**
 * 검사 실패는 1일, 주의 상태는 7일, 안정적인 색인은 30일 뒤에 재검사한다.
 * 일일 검사량은 사이트맵 크기에 맞춰 조정해 30일 순환 주기를 목표로 한다.
 */
export function getNextInspectionAt(
  status: IndexMonitorStatus,
  options: { canonicalMismatch?: boolean; richResultsError?: boolean; failed?: boolean } = {},
  now = new Date(),
): string {
  const intervalDays = options.failed
    ? 1
    : status === "indexed" && !options.canonicalMismatch && !options.richResultsError
      ? 30
      : 7;
  return new Date(now.getTime() + intervalDays * 24 * 60 * 60 * 1000).toISOString();
}

export function hasObservationChanged(
  confirmedSignature: string | null,
  observedSignature: string,
): boolean {
  return confirmedSignature !== null && confirmedSignature !== observedSignature;
}

async function fetchSitemapUrls(): Promise<string[]> {
  const response = await fetch(`${BASE_URL}/sitemap.xml`, {
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`Sitemap 조회 실패 (HTTP ${response.status})`);
  return parseSitemapUrls(await response.text());
}

async function fetchExpectedSitemapUrls(today: string): Promise<string[]> {
  const [{ data, error }, researchSlugs] = await Promise.all([
    getSupabaseAdmin()
      .rpc("read_gsc_sitemap_blog_posts", { p_today: today })
      .abortSignal(AbortSignal.timeout(15_000)),
    getAllResearchSlugsFresh(),
  ]);
  if (error) throw error;
  const posts = data as Array<{ slug: string; category: string }>;
  return [
    ...getStaticSitemapUrls(),
    ...posts.map(({ slug, category }) => {
      const categorySlug = normalizeBlogCategory(category);
      if (!categorySlug) throw new Error("공개 글의 카테고리가 올바르지 않습니다.");
      return `${BASE_URL}${getBlogPostUrl(slug, categorySlug)}`;
    }),
    ...getResearchSitemapUrls(researchSlugs),
  ];
}

async function readActiveSitemap(): Promise<ActiveSitemap> {
  const { data, error } = await getSupabaseAdmin().rpc("read_gsc_active_sitemap", undefined, { get: true });
  if (error) throw error;
  if (!data) throw new Error("저장된 사이트맵 목록을 가져올 수 없습니다.");
  return data as ActiveSitemap;
}

async function syncActiveSitemap(runId: string): Promise<ActiveSitemap> {
  const state = await readActiveSitemap();
  const now = new Date();
  const decision = await decideSitemapSync({
    urls: state.urls,
    lastVerifiedAt: state.last_verified_at,
    holdReason: state.hold_reason,
  }, fetchSitemapUrls, () => fetchExpectedSitemapUrls(getTodayKST(now)), now);
  if (decision.kind === "unchanged") return state;

  const { error } = await getSupabaseAdmin().rpc("save_gsc_sitemap_check", {
    p_run_id: runId,
    p_check_at: now.toISOString(),
    ...(decision.kind === "verified" ? {
      p_urls: decision.urls.map((url) => ({ url, path: new URL(url).pathname })),
    } : {
      p_hold_reason: decision.reason,
      p_hold_differences: decision.differences,
    }),
  });
  if (error) throw error;
  if (decision.kind === "verified") return readActiveSitemap();
  if (!state.urls.length) throw new Error("확인된 사이트맵 목록이 없어 색인 검사를 시작할 수 없습니다.");
  return state;
}

function normalizeRichResultsIssues(raw: unknown): RichResultsIssue[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (entry): entry is RichResultsIssue =>
      Boolean(entry)
      && typeof entry === "object"
      && typeof (entry as RichResultsIssue).type === "string"
      && ((entry as RichResultsIssue).severity === "ERROR" || (entry as RichResultsIssue).severity === "WARNING")
      && typeof (entry as RichResultsIssue).message === "string",
  );
}

function mapStatusRow(row: IndexStatusRow): IndexStatusItem {
  const richResultsIssues = normalizeRichResultsIssues(row.rich_results_issues);
  const richResultsErrorCount = typeof row.rich_results_error_count === "number"
    ? row.rich_results_error_count
    : richResultsIssues.filter((issue) => issue.severity === "ERROR").length;
  return {
    url: row.url,
    inspectionResultLink: normalizeInspectionResultLink(row.inspection_result_link),
    path: row.path,
    status: row.status,
    verdict: row.verdict,
    coverageState: row.coverage_state,
    robotsTxtState: row.robots_txt_state,
    indexingState: row.indexing_state,
    pageFetchState: row.page_fetch_state,
    lastCrawlTime: row.last_crawl_time,
    userCanonical: row.user_canonical,
    googleCanonical: row.google_canonical,
    canonicalMismatch: row.canonical_mismatch,
    richResultsVerdict: row.rich_results_verdict ?? null,
    richResultsErrorCount,
    richResultsIssues,
    inspectedAt: row.inspected_at,
    lastChangedAt: row.last_changed_at,
    error: row.error_message,
  };
}

async function persistObservation(
  row: IndexStatusRow,
  observation: IndexObservation,
  richResults: RichResultsObservation,
  inspectedAt: string,
  inspectionResultLink: string | null,
) {
  const admin = getSupabaseAdmin();
  const changed = hasObservationChanged(row.confirmed_signature, observation.signature);
  const previousStatus = row.confirmed_status;
  const previousRichResultsErrorCount = row.rich_results_error_count ?? 0;
  const { error } = await admin.from(TABLE).update({
    status: observation.status,
    verdict: observation.verdict,
    coverage_state: observation.coverageState,
    ...("inspection_result_link" in row && inspectionResultLink && { inspection_result_link: inspectionResultLink }),
    ...("rich_results_verdict" in row && {
      rich_results_verdict: richResults.verdict,
      rich_results_error_count: richResults.errorCount,
      rich_results_issues: richResults.issues,
    }),
    robots_txt_state: observation.robotsTxtState,
    indexing_state: observation.indexingState,
    page_fetch_state: observation.pageFetchState,
    last_crawl_time: observation.lastCrawlTime,
    user_canonical: observation.userCanonical,
    google_canonical: observation.googleCanonical,
    canonical_mismatch: observation.canonicalMismatch,
    confirmed_signature: observation.signature,
    confirmed_status: observation.status,
    pending_signature: null,
    pending_count: 0,
    inspected_at: inspectedAt,
    last_changed_at: changed ? inspectedAt : row.last_changed_at,
    next_inspect_at: getNextInspectionAt(observation.status, {
      canonicalMismatch: observation.canonicalMismatch,
      richResultsError: richResults.errorCount > 0,
    }, new Date(inspectedAt)),
    error_message: null,
  }).eq("url", row.url);
  if (error) throw error;

  return {
    confirmedRegression: changed
      && previousStatus === "indexed"
      && observation.status !== "indexed",
    confirmedCanonicalMismatch: changed && observation.canonicalMismatch,
    confirmedRichResultsError: richResults.errorCount > 0 && previousRichResultsErrorCount === 0,
  };
}

async function persistInspectionFailure(url: string, inspectedAt: string, error: unknown) {
  const message = error instanceof Error ? error.message : "알 수 없는 오류";
  const { error: updateError } = await getSupabaseAdmin().from(TABLE).update({
    inspected_at: inspectedAt,
    next_inspect_at: getNextInspectionAt("failed", { failed: true }, new Date(inspectedAt)),
    error_message: message.slice(0, 500),
  }).eq("url", url);
  if (updateError) throw updateError;
}

async function createMonitorRun(batchSize: number): Promise<string | null> {
  const admin = getSupabaseAdmin();
  const staleBefore = new Date(Date.now() - 30 * 60 * 1000).toISOString();
  const { error: staleRunError } = await admin.from(RUNS_TABLE).update({
    status: "failed",
    error_message: "작업 제한 시간을 초과했습니다.",
    completed_at: new Date().toISOString(),
  }).eq("status", "running").lt("started_at", staleBefore);
  if (staleRunError) throw staleRunError;

  const { data, error } = await admin.from(RUNS_TABLE).insert({ batch_size: batchSize }).select("id").maybeSingle();
  if (error?.code === "23505") return null;
  if (error) throw error;
  return data?.id ?? null;
}

export async function runIndexingMonitor(requestedBatchSize?: number): Promise<IndexMonitorRunResult> {
  const runId = await createMonitorRun(requestedBatchSize ?? INDEXING_BATCH_SIZE);
  if (!runId) {
    return {
      skipped: true,
      processed: 0,
      succeeded: 0,
      failed: 0,
      status: "skipped",
      confirmedRegressions: 0,
      confirmedCanonicalMismatches: 0,
      confirmedRichResultsErrors: 0,
    };
  }
  const admin = getSupabaseAdmin();
  let processed = 0;
  let succeeded = 0;
  let failed = 0;
  let confirmedRegressions = 0;
  let confirmedCanonicalMismatches = 0;
  let confirmedRichResultsErrors = 0;

  try {
    const activeSitemap = await syncActiveSitemap(runId);
    const batchSize = requestedBatchSize ?? getDailyInspectionLimit(activeSitemap.urls.length);
    const { error: batchSizeError } = await admin.from(RUNS_TABLE).update({
      batch_size: batchSize,
    }).eq("id", runId);
    if (batchSizeError) throw batchSizeError;

    const batch = selectInspectionBatch(
      activeSitemap.items.map((row) => ({
        ...row,
        inspectedAt: row.inspected_at,
        // 이전 검사에서 재확인을 기다리던 URL은 다음 성공한 검사까지 우선한다.
        pendingCount: row.pending_count,
        nextInspectionAt: row.next_inspect_at,
        error: row.error_message,
      })),
      batchSize,
    );
    const rowByUrl = new Map(activeSitemap.items.map((row) => [row.url, row]));
    const { searchconsole, siteUrl } = await createSearchConsoleContext();
    let cursor = 0;
    let fatalError: unknown = null;

    async function inspectUrl(url: string) {
      const retryDelays = [500, 1_500];
      for (let attempt = 0; ; attempt += 1) {
        try {
          return await searchconsole.urlInspection.index.inspect({
            requestBody: { inspectionUrl: url, siteUrl, languageCode: "en-US" },
          });
        } catch (error) {
          const status = getInspectionErrorStatus(error);
          if (status == null || status < 500 || attempt >= retryDelays.length) throw error;
          await new Promise((resolve) => setTimeout(resolve, retryDelays[attempt]));
        }
      }
    }

    async function worker() {
      while (cursor < batch.length) {
        if (fatalError) return;
        const item = batch[cursor++];
        const inspectedAt = new Date().toISOString();
        try {
          const response = await inspectUrl(item.url);
          const result = response.data.inspectionResult?.indexStatusResult;
          if (!result) throw new Error("URL 검사 결과가 없습니다.");
          const observation = await persistObservation(
            rowByUrl.get(item.url)!,
            classifyIndexStatus(result),
            classifyRichResults(response.data.inspectionResult?.richResultsResult),
            inspectedAt,
            normalizeInspectionResultLink(response.data.inspectionResult?.inspectionResultLink),
          );
          succeeded += 1;
          if (observation.confirmedRegression) confirmedRegressions += 1;
          if (observation.confirmedCanonicalMismatch) confirmedCanonicalMismatches += 1;
          if (observation.confirmedRichResultsError) confirmedRichResultsErrors += 1;
        } catch (error) {
          failed += 1;
          await persistInspectionFailure(item.url, inspectedAt, error);
          const status = getInspectionErrorStatus(error);
          if (status === 401 || status === 403 || status === 429) fatalError ??= error;
        } finally {
          processed += 1;
        }
      }
    }

    await Promise.all(Array.from({ length: Math.min(INDEXING_CONCURRENCY, batch.length) }, worker));
    if (fatalError) throw fatalError;

    const status = getRunCompletionStatus(succeeded, failed);
    if (status === "failed") {
      throw new Error(`URL 검사 ${failed}건이 모두 실패했습니다.`);
    }
    const { error: completeError } = await admin.from(RUNS_TABLE).update({
      status,
      processed_count: processed,
      success_count: succeeded,
      failure_count: failed,
      error_message: failed > 0 ? `${failed}개 URL 검사 실패` : null,
      completed_at: new Date().toISOString(),
    }).eq("id", runId);
    if (completeError) throw completeError;
    return {
      skipped: false,
      processed,
      succeeded,
      failed,
      status,
      confirmedRegressions,
      confirmedCanonicalMismatches,
      confirmedRichResultsErrors,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "알 수 없는 오류";
    await admin.from(RUNS_TABLE).update({
      status: "failed",
      processed_count: processed,
      success_count: succeeded,
      failure_count: failed,
      error_message: message.slice(0, 500),
      completed_at: new Date().toISOString(),
    }).eq("id", runId);
    throw error;
  }
}

async function readCurrentSitemapDifferences() {
  try {
    const [sitemap, expected] = await Promise.all([
      fetchSitemapUrls(),
      fetchExpectedSitemapUrls(getTodayKST()),
    ]);
    return compareSitemapUrls(sitemap, expected);
  } catch {
    return null;
  }
}

function normalizeInspectionResultLink(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const link = new URL(value);
    if (link.origin === "https://search.google.com" && link.pathname === "/search-console/inspect"
      && !link.username && !link.password && link.searchParams.get("id") && link.searchParams.get("resource_id")) {
      return link.href;
    }
  } catch {
    return null;
  }
  return null;
}

export async function getSearchConsoleInspectionLink(url: string): Promise<string | null> {
  const sitemap = await readActiveSitemap();
  if (!sitemap.urls.includes(url)) return null;
  const row = sitemap.items.find((item) => item.url === url);
  const savedLink = normalizeInspectionResultLink(row?.inspection_result_link);
  if (savedLink) return savedLink;

  const { searchconsole, siteUrl } = await createSearchConsoleContext();
  const { data } = await searchconsole.urlInspection.index.inspect({
    requestBody: { inspectionUrl: url, siteUrl, languageCode: "ko-KR" },
  }, { timeout: 10_000 });
  const link = normalizeInspectionResultLink(data.inspectionResult?.inspectionResultLink);
  if (!link) {
    throw new Error("Search Console 검사 링크를 확인할 수 없습니다.");
  }
  return link;
}

export type IndexingMonitorSummaryData = Pick<IndexingMonitorData, "summary" | "lastRun">;

async function readIndexingMonitorSummary() {
  const admin = getSupabaseAdmin();
  const [activeSitemap, runResult] = await Promise.all([
    readActiveSitemap(),
    admin.from(RUNS_TABLE).select("status,processed_count,success_count,failure_count,completed_at,error_message").order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (runResult.error) throw runResult.error;
  const items = activeSitemap.items.map(mapStatusRow);
  const baseSummary = {
    unchecked: 0,
    indexed: 0,
    discovered: 0,
    "crawled-not-indexed": 0,
    unknown: 0,
    excluded: 0,
    failed: 0,
  } satisfies Record<IndexMonitorStatus, number>;
  for (const item of items) {
    baseSummary[item.error ? "failed" : item.status] += 1;
  }

  return {
    summary: {
      ...baseSummary,
      total: items.length,
      needsAttention: items.filter((item) =>
        item.error || item.canonicalMismatch || (item.richResultsErrorCount ?? 0) > 0 || (item.status !== "indexed" && item.status !== "unchecked"),
      ).length,
      richResultsErrors: items.filter((item) => (item.richResultsErrorCount ?? 0) > 0).length,
      richResultsWarnings: items.filter((item) => (item.richResultsErrorCount ?? 0) === 0 && (item.richResultsIssues?.length ?? 0) > 0).length,
    },
    activeSitemap,
    items,
    lastRun: runResult.data ? {
      status: runResult.data.status,
      processed: runResult.data.processed_count,
      succeeded: runResult.data.success_count,
      failed: runResult.data.failure_count,
      completedAt: runResult.data.completed_at,
      error: runResult.data.error_message,
    } : null,
  };
}

export async function getIndexingMonitorSummary(): Promise<IndexingMonitorSummaryData> {
  const { summary, lastRun } = await readIndexingMonitorSummary();
  return { summary, lastRun };
}

export async function getStoredIndexingStatusMap(): Promise<{
  available: boolean;
  byUrl: Map<string, IndexStatusItem>;
}> {
  try {
    const activeSitemap = await readActiveSitemap();
    const byUrl = new Map<string, IndexStatusItem>();
    for (const row of activeSitemap.items) {
      const mapped = mapStatusRow(row);
      byUrl.set(mapped.url, mapped);
    }
    return { available: true, byUrl };
  } catch {
    return { available: false, byUrl: new Map() };
  }
}

export async function getIndexingMonitorData(): Promise<IndexingMonitorData> {
  const { activeSitemap, items, summary, lastRun } = await readIndexingMonitorSummary();
  const currentDifferences = activeSitemap.hold_reason === "url_mismatch"
    ? await readCurrentSitemapDifferences()
    : undefined;
  return {
    summary,
    lastRun,
    items,
    sitemapHold: activeSitemap.hold_reason ? {
      reason: activeSitemap.hold_reason,
      since: activeSitemap.hold_since,
      differences: activeSitemap.hold_differences,
      ...(currentDifferences !== undefined && { currentDifferences }),
    } : null,
  };
}

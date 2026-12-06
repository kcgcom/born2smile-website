import robots from "@/app/robots";
import { BASE_URL, TREATMENTS } from "./constants";
import {
  ALL_CATEGORY_SLUGS,
  getBlogPostUrl,
  getCategoryLabel,
  normalizeBlogCategory,
} from "./blog/category-slugs";
import { getTodayKST } from "./date";
import { getSupabaseAdmin } from "./supabase-admin";
import {
  compareSitemapUrls,
  normalizeSitemapPath,
  parseSitemapEntries,
  type SitemapXmlEntry,
} from "./gsc-index-sitemap";
import { getResearchSitemapUrls, getStaticSitemapUrls } from "./sitemap-urls";
import {
  readCachedSitemapSyncHealth,
  writeCachedSitemapSyncHealth,
  type SitemapSyncHealth,
} from "./sitemap-sync-cache";
import {
  fetchSearchConsoleSitemapStatus,
  type SearchConsoleSitemapStatus,
} from "./admin-search-console";
import {
  getStoredIndexingStatusMap,
  type IndexMonitorStatus,
  type IndexStatusItem,
} from "./admin-indexing-monitor";
import {
  getIndexNowStateMap,
  resolveUrlIndexNowState,
  type IndexNowRun,
  type IndexNowSource,
  type IndexNowStateMap,
} from "./indexnow";

export type SitemapUrlType =
  | "core"
  | "treatment"
  | "blog-hub"
  | "blog-post"
  | "research"
  | "other";

export type SitemapUrlSyncState = "matched" | "missing" | "extra";

export type SitemapIndexNowState =
  | "accepted"
  | "needs_submission"
  | "unrecorded"
  | "unavailable";

export interface SitemapStatusItem {
  url: string;
  path: string;
  title?: string | null;
  type: SitemapUrlType;
  syncState: SitemapUrlSyncState;
  lastModified: string | null;
  changeFrequency: string | null;
  priority: number | null;
  slug: string | null;
  updatedAt: string | null;
  indexing: {
    status: IndexMonitorStatus | null;
    canonicalMismatch: boolean;
    lastCrawlTime: string | null;
    inspectedAt: string | null;
    inspectionResultLink: string | null;
    coverageState: string | null;
    error: string | null;
  } | null;
  indexNow: {
    state: SitemapIndexNowState;
    lastAcceptedAt: string | null;
    source: IndexNowSource | null;
  };
}

export interface SitemapStatusData {
  checkedAt: string;
  isDevelopment?: boolean;
  sitemapUrl: string;
  liveFetch: {
    ok: boolean;
    httpStatus: number | null;
    fetchedAt: string;
    responseDate: string | null;
    cacheState: string | null;
    error: string | null;
  };
  sync: {
    status: "healthy" | "mismatch" | "sitemap_unavailable" | "expected_unavailable";
    liveCount: number;
    expectedCount: number;
    missingCount: number;
    extraCount: number;
    latestLastModified: string | null;
  };
  typeCounts: Record<SitemapUrlType, number>;
  gscSitemap: SearchConsoleSitemapStatus;
  indexingSummary: {
    available: boolean;
    indexed: number;
    attention: number;
    unchecked: number;
    failed: number;
  };
  indexNowSummary: {
    storageReady: boolean;
    latest: IndexNowRun | null;
    latestAccepted: IndexNowRun | null;
    needsSubmissionCount: number;
    unrecordedCount: number;
    submittableUrls: string[];
  };
  robots: {
    sitemapUrl: string;
    disallow: string[];
  };
  items: SitemapStatusItem[];
}

export interface ExpectedSitemapRecord {
  url: string;
  path: string;
  title?: string | null;
  slug: string | null;
  updatedAt: string | null;
  tracksFreshness: boolean;
}

const CORE_PATHS = new Set(["/", "/about", "/treatments"]);
const CATEGORY_SLUG_SET = new Set<string>(ALL_CATEGORY_SLUGS);
const STATIC_TITLES = new Map<string, string>([
  ["/", "홈"],
  ["/about", "병원 소개"],
  ["/treatments", "진료 안내"],
  ["/blog", "블로그"],
  ["/research", "임상 연구"],
  ["/faq", "자주 묻는 질문"],
  ["/contact", "오시는 길 · 진료시간"],
  ["/privacy", "개인정보처리방침"],
  ...TREATMENTS.map((treatment) => [normalizeSitemapPath(treatment.href), treatment.name] as const),
  ...ALL_CATEGORY_SLUGS.map((slug) => [`/blog/${slug}`, getCategoryLabel(slug)] as const),
]);

export function resolveStaticSitemapTitle(pathname: string): string | null {
  return STATIC_TITLES.get(normalizeSitemapPath(pathname)) ?? null;
}

export function classifySitemapUrlType(pathname: string): SitemapUrlType {
  const path = normalizeSitemapPath(pathname);
  if (CORE_PATHS.has(path)) return "core";
  if (path.startsWith("/treatments/")) return "treatment";
  if (path === "/blog") return "blog-hub";
  if (path.startsWith("/blog/")) {
    const segments = path.split("/").filter(Boolean);
    if (segments.length === 2 && CATEGORY_SLUG_SET.has(segments[1])) return "blog-hub";
    return "blog-post";
  }
  if (path === "/research" || path.startsWith("/research/")) return "research";
  return "other";
}

function extractPostSlugFromPath(pathname: string): string | null {
  const segments = normalizeSitemapPath(pathname).split("/").filter(Boolean);
  if (segments.length === 3 && segments[0] === "blog" && CATEGORY_SLUG_SET.has(segments[1])) {
    return segments[2];
  }
  return null;
}

function extractResearchSlugFromPath(pathname: string): string | null {
  const segments = normalizeSitemapPath(pathname).split("/").filter(Boolean);
  if (segments.length === 2 && segments[0] === "research") {
    return segments[1];
  }
  return null;
}

function normalizeUrlToPath(url: string): string {
  try {
    return normalizeSitemapPath(new URL(url).pathname);
  } catch {
    return normalizeSitemapPath(url);
  }
}

export function buildSitemapStatusData(params: {
  checkedAt: string;
  liveFetch: SitemapStatusData["liveFetch"];
  liveEntries: SitemapXmlEntry[] | null;
  expectedRecords: ExpectedSitemapRecord[] | null;
  gscSitemap: SearchConsoleSitemapStatus;
  indexingAvailable: boolean;
  indexingByUrl: ReadonlyMap<string, IndexStatusItem>;
  indexNowState: IndexNowStateMap;
  robotsSummary: SitemapStatusData["robots"];
}): SitemapStatusData {
  const liveEntries = params.liveEntries ?? [];
  const expectedRecords = params.expectedRecords ?? [];
  const liveByUrl = new Map(liveEntries.map((entry) => [entry.url, entry]));
  const expectedByUrl = new Map(expectedRecords.map((record) => [record.url, record]));

  const diff = params.liveEntries && params.expectedRecords
    ? compareSitemapUrls(
        liveEntries.map((entry) => entry.url),
        expectedRecords.map((record) => record.url),
      )
    : null;

  const missingSet = new Set(diff?.missing ?? []);
  const extraSet = new Set(diff?.extra ?? []);

  const syncStatus: SitemapStatusData["sync"]["status"] = !params.liveEntries
    ? "sitemap_unavailable"
    : !params.expectedRecords
      ? "expected_unavailable"
      : missingSet.size > 0 || extraSet.size > 0
        ? "mismatch"
        : "healthy";

  const allUrls = new Set<string>([
    ...liveEntries.map((entry) => entry.url),
    ...expectedRecords.map((record) => record.url),
  ]);

  const typeCounts: Record<SitemapUrlType, number> = {
    core: 0,
    treatment: 0,
    "blog-hub": 0,
    "blog-post": 0,
    research: 0,
    other: 0,
  };

  let latestLastModified: string | null = null;
  for (const entry of liveEntries) {
    if (entry.lastModified && (!latestLastModified || entry.lastModified > latestLastModified)) {
      latestLastModified = entry.lastModified;
    }
  }

  let indexed = 0;
  let attention = 0;
  let unchecked = 0;
  let failed = 0;
  let needsSubmissionCount = 0;
  let unrecordedCount = 0;
  const submittableUrls: string[] = [];

  const items: SitemapStatusItem[] = [...allUrls]
    .sort((a, b) => a.localeCompare(b))
    .map((url) => {
      const liveEntry = liveByUrl.get(url);
      const expectedRecord = expectedByUrl.get(url);
      const path = liveEntry?.path ?? expectedRecord?.path ?? normalizeUrlToPath(url);
      const type = classifySitemapUrlType(path);
      const syncState: SitemapUrlSyncState = missingSet.has(url)
        ? "missing"
        : extraSet.has(url)
          ? "extra"
          : "matched";

      if (liveEntry || !params.liveEntries) {
        typeCounts[type] += 1;
      }

      const postSlug = type === "blog-post" ? (expectedRecord?.slug ?? extractPostSlugFromPath(path)) : null;
      const slug = postSlug ?? (type === "research" ? (expectedRecord?.slug ?? extractResearchSlugFromPath(path)) : null);
      const tracksFreshness = expectedRecord?.tracksFreshness ?? (type === "blog-post" || (type === "research" && slug !== null));

      const indexingRow = params.indexingByUrl.get(url);
      const indexing = indexingRow
        ? {
            status: indexingRow.status,
            canonicalMismatch: indexingRow.canonicalMismatch,
            lastCrawlTime: indexingRow.lastCrawlTime,
            inspectedAt: indexingRow.inspectedAt,
            inspectionResultLink: indexingRow.inspectionResultLink ?? null,
            coverageState: indexingRow.coverageState,
            error: indexingRow.error,
          }
        : null;

      if (indexing) {
        const effective = indexing.error ? "failed" : indexing.status;
        if (effective === "failed") failed += 1;
        else if (indexing.canonicalMismatch) attention += 1;
        else if (effective === "indexed") indexed += 1;
        else if (effective === "unchecked") unchecked += 1;
        else attention += 1;
      }

      const indexNow = resolveUrlIndexNowState({
        storageReady: params.indexNowState.storageReady,
        path,
        postSlug,
        updatedAt: expectedRecord?.updatedAt ?? null,
        tracksFreshness,
        byPath: params.indexNowState.byPath,
        byPostSlug: params.indexNowState.byPostSlug,
      });

      const isExpectedPublic = expectedRecord !== undefined || !params.expectedRecords;
      if (isExpectedPublic && syncState !== "extra") {
        if (indexNow.state === "needs_submission") {
          needsSubmissionCount += 1;
          submittableUrls.push(url);
        } else if (indexNow.state === "unrecorded") {
          unrecordedCount += 1;
          submittableUrls.push(url);
        }
      }

      return {
        url,
        path,
        title: expectedRecord?.title ?? resolveStaticSitemapTitle(path),
        type,
        syncState,
        lastModified: liveEntry?.lastModified ?? null,
        changeFrequency: liveEntry?.changeFrequency ?? null,
        priority: liveEntry?.priority ?? null,
        slug,
        updatedAt: expectedRecord?.updatedAt ?? null,
        indexing,
        indexNow,
      };
    });

  return {
    checkedAt: params.checkedAt,
    sitemapUrl: `${BASE_URL}/sitemap.xml`,
    liveFetch: params.liveFetch,
    sync: {
      status: syncStatus,
      liveCount: liveEntries.length,
      expectedCount: expectedRecords.length,
      missingCount: missingSet.size,
      extraCount: extraSet.size,
      latestLastModified,
    },
    typeCounts,
    gscSitemap: params.gscSitemap,
    indexingSummary: {
      available: params.indexingAvailable,
      indexed,
      attention,
      unchecked,
      failed,
    },
    indexNowSummary: {
      storageReady: params.indexNowState.storageReady,
      latest: params.indexNowState.siteLatest,
      latestAccepted: params.indexNowState.siteLatestAccepted,
      needsSubmissionCount,
      unrecordedCount,
      submittableUrls,
    },
    robots: params.robotsSummary,
    items,
  };
}

async function fetchLiveSitemap(): Promise<{
  liveFetch: SitemapStatusData["liveFetch"];
  entries: SitemapXmlEntry[] | null;
}> {
  const fetchedAt = new Date().toISOString();
  try {
    const response = await fetch(`${BASE_URL}/sitemap.xml`, {
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    const responseDate = response.headers.get("date");
    const cacheState = response.headers.get("x-vercel-cache");
    if (!response.ok) {
      return {
        liveFetch: {
          ok: false,
          httpStatus: response.status,
          fetchedAt,
          responseDate,
          cacheState,
          error: `공개 사이트맵 조회 실패 (HTTP ${response.status})`,
        },
        entries: null,
      };
    }

    const entries = parseSitemapEntries(await response.text());
    return {
      liveFetch: {
        ok: true,
        httpStatus: response.status,
        fetchedAt,
        responseDate,
        cacheState,
        error: null,
      },
      entries,
    };
  } catch (error) {
    return {
      liveFetch: {
        ok: false,
        httpStatus: null,
        fetchedAt,
        responseDate: null,
        cacheState: null,
        error: error instanceof Error ? error.message : "공개 사이트맵을 읽지 못했습니다.",
      },
      entries: null,
    };
  }
}

export async function fetchExpectedSitemapRecords(today = getTodayKST()): Promise<ExpectedSitemapRecord[]> {
  const admin = getSupabaseAdmin();
  const blogPosts: Array<{ slug: string; category: string; title: string | null; updated_at: string | null }> = [];
  const pageSize = 500;

  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await admin
      .from("blog_posts")
      .select("slug, category, title, updated_at")
      .eq("published", true)
      .lte("date", today)
      .order("slug", { ascending: true })
      .range(offset, offset + pageSize - 1);
    if (error) throw error;
    const rows = (data ?? []) as Array<{ slug: string; category: string; title: string | null; updated_at: string | null }>;
    blogPosts.push(...rows);
    if (rows.length < pageSize) break;
  }

  const { data: researchRows, error: researchError } = await admin
    .from("research_pages")
    .select("slug, title:data->>title, updated_at")
    .eq("verified", true)
    .order("slug", { ascending: true });
  if (researchError) throw researchError;

  const verifiedResearch = (researchRows ?? []) as Array<{ slug: string; title: string | null; updated_at: string | null }>;
  const researchMetaBySlug = new Map(verifiedResearch.map((row) => [row.slug, row]));

  const records = new Map<string, ExpectedSitemapRecord>();

  for (const url of getStaticSitemapUrls()) {
    const path = normalizeUrlToPath(url);
    records.set(url, {
      url,
      path,
      title: resolveStaticSitemapTitle(path),
      slug: null,
      updatedAt: null,
      tracksFreshness: false,
    });
  }

  for (const post of blogPosts) {
    const categorySlug = normalizeBlogCategory(post.category);
    if (!categorySlug) throw new Error("공개 글의 카테고리가 올바르지 않습니다.");
    const path = getBlogPostUrl(post.slug, categorySlug);
    const url = `${BASE_URL}${path}`;
    records.set(url, {
      url,
      path: normalizeSitemapPath(path),
      title: post.title?.trim() || null,
      slug: post.slug,
      updatedAt: post.updated_at,
      tracksFreshness: true,
    });
  }

  for (const url of getResearchSitemapUrls(verifiedResearch.map((row) => row.slug))) {
    const path = normalizeUrlToPath(url);
    const slug = extractResearchSlugFromPath(path);
    const meta = slug ? researchMetaBySlug.get(slug) : undefined;
    records.set(url, {
      url,
      path,
      title: slug ? (meta?.title?.trim() || null) : resolveStaticSitemapTitle(path),
      slug,
      updatedAt: meta?.updated_at ?? null,
      tracksFreshness: slug !== null,
    });
  }

  return [...records.values()].sort((a, b) => a.url.localeCompare(b.url));
}

function getRobotsSummary(): SitemapStatusData["robots"] {
  const config = robots();
  const firstRule = Array.isArray(config.rules) ? config.rules[0] : config.rules;
  const disallowRaw = firstRule?.disallow;
  const disallow = Array.isArray(disallowRaw)
    ? disallowRaw
    : typeof disallowRaw === "string"
      ? [disallowRaw]
      : [];
  const sitemapUrl = Array.isArray(config.sitemap)
    ? (config.sitemap[0] ?? `${BASE_URL}/sitemap.xml`)
    : (config.sitemap ?? `${BASE_URL}/sitemap.xml`);
  return { sitemapUrl, disallow };
}

export type { SitemapSyncHealth } from "./sitemap-sync-cache";

export function evaluateSitemapSyncHealth(params: {
  liveEntries: SitemapXmlEntry[] | null;
  expectedRecords: ExpectedSitemapRecord[] | null;
  checkedAt?: string;
}): SitemapSyncHealth {
  const checkedAt = params.checkedAt ?? new Date().toISOString();
  if (!params.liveEntries) {
    return {
      alert: true,
      status: "sitemap_unavailable",
      missingCount: 0,
      extraCount: 0,
      checkedAt,
    };
  }
  if (!params.expectedRecords) {
    return {
      alert: false,
      status: "expected_unavailable",
      missingCount: 0,
      extraCount: 0,
      checkedAt,
    };
  }

  const diff = compareSitemapUrls(
    params.liveEntries.map((entry) => entry.url),
    params.expectedRecords.map((record) => record.url),
  );
  if (diff.missing.length > 0 || diff.extra.length > 0) {
    return {
      alert: true,
      status: "mismatch",
      missingCount: diff.missing.length,
      extraCount: diff.extra.length,
      checkedAt,
    };
  }

  return {
    alert: false,
    status: "healthy",
    missingCount: 0,
    extraCount: 0,
    checkedAt,
  };
}

export async function getSitemapSyncHealth(options?: {
  forceRefresh?: boolean;
  fetchLive?: () => Promise<{ entries: SitemapXmlEntry[] | null }>;
  fetchExpected?: () => Promise<ExpectedSitemapRecord[] | null>;
  now?: () => number;
}): Promise<SitemapSyncHealth> {
  const nowFn = options?.now ?? Date.now;
  const now = nowFn();
  if (!options?.forceRefresh) {
    const cached = readCachedSitemapSyncHealth(now);
    if (cached) return cached;
  }

  const checkedAt = new Date(now).toISOString();
  const fetchLive = options?.fetchLive ?? fetchLiveSitemap;
  const fetchExpected = options?.fetchExpected ?? (() => fetchExpectedSitemapRecords());

  const [liveResult, expectedResult] = await Promise.all([
    fetchLive().catch(() => ({ entries: null })),
    fetchExpected().catch(() => null),
  ]);

  const health = evaluateSitemapSyncHealth({
    liveEntries: liveResult.entries,
    expectedRecords: expectedResult,
    checkedAt,
  });

  return writeCachedSitemapSyncHealth(health, nowFn());
}

export async function getSitemapStatusData(): Promise<SitemapStatusData> {
  const checkedAt = new Date().toISOString();
  const [liveResult, expectedResult, indexingResult, indexNowResult, gscSitemap] = await Promise.all([
    fetchLiveSitemap(),
    fetchExpectedSitemapRecords().then((records) => records).catch(() => null),
    getStoredIndexingStatusMap(),
    getIndexNowStateMap().catch(() => ({
      storageReady: false,
      siteLatest: null,
      siteLatestAccepted: null,
      byPath: new Map<string, IndexNowRun>(),
      byPostSlug: new Map<string, IndexNowRun>(),
    })),
    fetchSearchConsoleSitemapStatus(),
  ]);

  return {
    ...buildSitemapStatusData({
      checkedAt,
      liveFetch: liveResult.liveFetch,
      liveEntries: liveResult.entries,
      expectedRecords: expectedResult,
      gscSitemap,
      indexingAvailable: indexingResult.available,
      indexingByUrl: indexingResult.byUrl,
      indexNowState: indexNowResult,
      robotsSummary: getRobotsSummary(),
    }),
    isDevelopment: process.env.NODE_ENV !== "production",
  };
}

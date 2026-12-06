import { getSearchPageIdentity, getSearchPagePath } from "./search-page";
import type { searchconsole_v1 } from "googleapis";
import { calcChange } from "./admin-utils";
import { BASE_URL } from "./constants";
import { performanceRange } from "./post-performance";
import { searchReviewCandidates, type SearchAttention } from "./admin-overview";
import { resolveGoogleCredentials } from "./google-workload-identity";

const SEARCH_CONSOLE_SCOPE = "https://www.googleapis.com/auth/webmasters.readonly";
const CANONICAL_SITEMAP_URL = `${BASE_URL}/sitemap.xml`;
const SITE_URL_CACHE_TTL_MS = 10 * 60 * 1000;
const SEARCH_CONSOLE_READABLE_PERMISSION_LEVELS = new Set([
  "siteOwner",
  "siteFullUser",
  "siteRestrictedUser",
]);

let cachedSiteResolution: {
  cacheKey: string;
  siteUrl: string;
  expiresAt: number;
} | null = null;

let inFlightSiteResolution: {
  cacheKey: string;
  promise: Promise<string>;
} | null = null;

type SearchConsoleSiteEntry = Pick<searchconsole_v1.Schema$WmxSite, "permissionLevel" | "siteUrl">;

type SearchConsoleMetricRow = {
  impressions: number;
  clicks: number;
  ctr: number;
  position: number;
};

type SearchConsolePageQuery = SearchConsoleMetricRow & {
  query: string;
};

type SearchConsoleQueryPage = SearchConsoleMetricRow & {
  page: string;
};

export type SearchConsoleSitemapStatus = {
  status: "healthy" | "pending" | "warning" | "error" | "unavailable";
  path: string;
  isPending: boolean;
  lastSubmitted: string | null;
  lastDownloaded: string | null;
  warnings: number;
  errors: number;
  submittedUrlCount: number | null;
  checkedAt: string;
  canonicalMismatch?: boolean;
  notSubmitted?: boolean;
};

function parseCount(value: string | null | undefined): number {
  const parsed = Number.parseInt(value ?? "", 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function selectFallbackSitemap(
  sitemaps: readonly searchconsole_v1.Schema$WmxSitemap[],
  canonicalUrl = CANONICAL_SITEMAP_URL,
): searchconsole_v1.Schema$WmxSitemap | null {
  const exact = sitemaps.find((entry) => entry.path === canonicalUrl);
  if (exact) return exact;

  const canonicalHost = getSiteHost(canonicalUrl);
  const comparableHost = canonicalHost ? stripLeadingWww(canonicalHost) : null;

  const candidates = sitemaps.filter((entry) => {
    if (!entry.path) return false;
    try {
      const parsed = new URL(entry.path);
      if (parsed.pathname !== "/sitemap.xml") return false;
      if (!comparableHost) return true;
      return stripLeadingWww(parsed.hostname.toLowerCase()) === comparableHost;
    } catch {
      return false;
    }
  });

  if (candidates.length === 0) return null;
  return candidates.sort((a, b) => {
    const aHttps = a.path?.startsWith("https://") ? 1 : 0;
    const bHttps = b.path?.startsWith("https://") ? 1 : 0;
    if (aHttps !== bHttps) return bHttps - aHttps;
    return (b.lastDownloaded ?? b.lastSubmitted ?? "").localeCompare(
      a.lastDownloaded ?? a.lastSubmitted ?? "",
    );
  })[0] ?? null;
}

export function toSitemapStatus(
  sitemap: searchconsole_v1.Schema$WmxSitemap,
  checkedAt = new Date().toISOString(),
): SearchConsoleSitemapStatus {
  const path = sitemap.path ?? CANONICAL_SITEMAP_URL;
  const canonicalMismatch = path !== CANONICAL_SITEMAP_URL;
  const warnings = parseCount(sitemap.warnings);
  const errors = parseCount(sitemap.errors);
  const submitted = sitemap.contents?.find((content) => content.type === "web")?.submitted;
  const submittedUrlCount = submitted == null ? null : parseCount(submitted);
  const status = errors > 0
    ? "error"
    : warnings > 0 || canonicalMismatch
      ? "warning"
      : sitemap.isPending
        ? "pending"
        : "healthy";

  return {
    status,
    path,
    isPending: sitemap.isPending ?? false,
    lastSubmitted: sitemap.lastSubmitted ?? null,
    lastDownloaded: sitemap.lastDownloaded ?? null,
    warnings,
    errors,
    submittedUrlCount,
    checkedAt,
    ...(canonicalMismatch ? { canonicalMismatch: true } : {}),
  };
}

export async function createSearchConsoleContext() {
  const configuredSiteUrl = process.env.SEARCH_CONSOLE_SITE_URL?.trim();
  if (!configuredSiteUrl) throw new Error("SEARCH_CONSOLE_SITE_URL 환경변수가 설정되지 않았습니다");

  const { google } = await import("googleapis");
  const resolved = resolveGoogleCredentials([SEARCH_CONSOLE_SCOPE]);
  let auth;
  let actorLabel = "현재 인증 계정이";

  if (resolved.kind === "wif") {
    auth = new google.auth.GoogleAuth(resolved.config);
    actorLabel = `서비스 계정(${resolved.serviceAccountEmail})이`;
  } else if (resolved.kind === "service-account-key") {
    auth = new google.auth.JWT({
      email: resolved.key.client_email,
      key: resolved.key.private_key,
      scopes: [SEARCH_CONSOLE_SCOPE],
    });
    actorLabel = resolved.key.client_email ? `서비스 계정(${resolved.key.client_email})이` : actorLabel;
  } else {
    auth = new google.auth.GoogleAuth({ scopes: [SEARCH_CONSOLE_SCOPE] });
  }

  const searchconsole = google.searchconsole({ version: "v1", auth });
  const cacheKey = `${resolved.kind}:${actorLabel}:${configuredSiteUrl}`;
  if (
    cachedSiteResolution
    && cachedSiteResolution.cacheKey === cacheKey
    && Date.now() < cachedSiteResolution.expiresAt
  ) {
    return { searchconsole, siteUrl: cachedSiteResolution.siteUrl, configuredSiteUrl };
  }

  if (inFlightSiteResolution?.cacheKey === cacheKey) {
    const siteUrl = await inFlightSiteResolution.promise;
    return { searchconsole, siteUrl, configuredSiteUrl };
  }

  const lookupPromise = (async () => {
    const sitesRes = await searchconsole.sites.list();
    const siteEntries = sitesRes.data.siteEntry ?? [];
    const resolvedSiteUrl = resolveAccessibleSiteUrl(configuredSiteUrl, siteEntries);

    if (!resolvedSiteUrl) {
      throw new Error(buildPermissionErrorMessage(configuredSiteUrl, actorLabel, siteEntries));
    }

    cachedSiteResolution = {
      cacheKey,
      siteUrl: resolvedSiteUrl,
      expiresAt: Date.now() + SITE_URL_CACHE_TTL_MS,
    };
    return resolvedSiteUrl;
  })();

  const entry = { cacheKey, promise: lookupPromise };
  inFlightSiteResolution = entry;
  try {
    const siteUrl = await lookupPromise;
    return { searchconsole, siteUrl, configuredSiteUrl };
  } finally {
    if (inFlightSiteResolution === entry) inFlightSiteResolution = null;
  }
}

export async function fetchLatestFinalSearchDate(today: string): Promise<string> {
  const { searchconsole, siteUrl } = await createSearchConsoleContext();
  const start = new Date(`${today}T00:00:00Z`);
  start.setUTCDate(start.getUTCDate() - 30);
  const { data } = await searchconsole.searchanalytics.query({
    siteUrl,
    requestBody: {
      startDate: start.toISOString().slice(0, 10),
      endDate: today,
      dimensions: ["date"],
      dataState: "final",
      rowLimit: 31,
    },
  }, { timeout: 15000 });
  const latest = (data.rows ?? []).map(row => row.keys?.[0] ?? "")
    .filter(date => /^\d{4}-\d{2}-\d{2}$/.test(date) && date < today).sort().at(-1);
  if (!latest) throw new Error("최근 30일 내 확정된 검색 실적 날짜를 확인할 수 없습니다.");
  return latest;
}

export async function fetchPostSearch(url: string, start: string, end: string, includeQueries = true) {
  const { searchconsole, siteUrl } = await createSearchConsoleContext();
  const requestBody = {
    startDate: start, endDate: end, dataState: "final",
    dimensionFilterGroups: [{ filters: [{ dimension: "page", operator: "equals", expression: url }] }],
  };
  const [summary, queries] = await Promise.allSettled([
    searchconsole.searchanalytics.query({ siteUrl, requestBody: { ...requestBody, dimensions: [], rowLimit: 1 } }, { timeout: 15000 }),
    includeQueries ? searchconsole.searchanalytics.query({ siteUrl, requestBody: { ...requestBody, dimensions: ["query"], rowLimit: 10 } }, { timeout: 15000 }) : null,
  ]);
  if (summary.status === "rejected") throw summary.reason;
  const row = summary.value.data.rows?.[0];
  return {
    clicks: row?.clicks ?? 0, impressions: row?.impressions ?? 0, ctr: (row?.ctr ?? 0) * 100,
    position: row?.position ?? null, queriesAvailable: queries.status === "fulfilled",
    queries: queries.status === "fulfilled" ? (queries.value?.data.rows ?? []).map(item => ({
      query: item.keys?.[0] ?? "", clicks: item.clicks ?? 0, impressions: item.impressions ?? 0,
    })) : [],
  };
}

export async function fetchSearchAttention(now: Date, end?: string): Promise<SearchAttention> {
  const range = performanceRange("30d", now, end);
  const previousEnd = new Date(Date.parse(`${range.start}T00:00:00Z`) - 86400_000).toISOString().slice(0, 10);
  const previous = performanceRange("30d", now, previousEnd);
  const result: SearchAttention = {
    configured: Boolean(process.env.SEARCH_CONSOLE_SITE_URL?.trim()), start: range.start, end: range.end,
    previousStart: previous.start, previousEnd: previous.end, fetchedAt: now.toISOString(), truncated: false, items: [],
  };
  if (!result.configured) return result;
  const { searchconsole, siteUrl } = await createSearchConsoleContext();
  const prefix = `${BASE_URL}/blog/`.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const fetchPages = async (start: string, end: string) => {
    const response = await searchconsole.searchanalytics.query({ siteUrl, requestBody: {
      startDate: start, endDate: end, dimensions: ["page"], dataState: "final", rowLimit: 25000,
      dimensionFilterGroups: [{ filters: [{ dimension: "page", operator: "includingRegex", expression: `^${prefix}[^/]+/[^/]+$` }] }],
    } }, { timeout: 15000 });
    return (response.data.rows ?? []).map(row => ({ page: row.keys?.[0] ?? "", clicks: row.clicks ?? 0, impressions: row.impressions ?? 0 }));
  };
  const [currentRows, previousRows] = await Promise.all([fetchPages(range.start, range.end), fetchPages(previous.start, previous.end)]);
  result.truncated = currentRows.length >= 25000 || previousRows.length >= 25000;
  if (!result.truncated) result.items = searchReviewCandidates(currentRows, previousRows);
  return result;
}

function unavailableSitemapStatus(checkedAt = new Date().toISOString()): SearchConsoleSitemapStatus {
  return {
    status: "unavailable",
    path: `${BASE_URL}/sitemap.xml`,
    isPending: false,
    lastSubmitted: null,
    lastDownloaded: null,
    warnings: 0,
    errors: 0,
    submittedUrlCount: null,
    checkedAt,
  };
}

async function resolveSearchConsoleSitemapStatus(
  searchconsole: searchconsole_v1.Searchconsole,
  siteUrl: string,
): Promise<SearchConsoleSitemapStatus> {
  try {
    const response = await searchconsole.sitemaps.get({
      siteUrl,
      feedpath: CANONICAL_SITEMAP_URL,
    });
    return toSitemapStatus(response.data);
  } catch (getError: unknown) {
    try {
      const listResponse = await searchconsole.sitemaps.list({ siteUrl });
      const fallback = selectFallbackSitemap(listResponse.data.sitemap ?? []);
      if (fallback) {
        return toSitemapStatus(fallback);
      }
      return {
        ...unavailableSitemapStatus(),
        notSubmitted: true,
      };
    } catch {
      const message = getError instanceof Error ? getError.message : "알 수 없는 오류";
      console.error(`[search-console] Sitemap 상태 조회 실패: ${message}`);
      return unavailableSitemapStatus();
    }
  }
}

export async function fetchSearchConsoleSitemapStatus(): Promise<SearchConsoleSitemapStatus> {
  try {
    const { searchconsole, siteUrl } = await createSearchConsoleContext();
    return await resolveSearchConsoleSitemapStatus(searchconsole, siteUrl);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "알 수 없는 오류";
    console.error(`[search-console] Sitemap 상태 조회 실패: ${message}`);
    return unavailableSitemapStatus();
  }
}

function getPeriodDates(period: string, end: string) {
  const days = period === "30d" ? 30 : period === "7d" ? 7 : period === "28d" ? 28 : period === "90d" ? 90 : 180;
  const endDate = new Date(`${end}T00:00:00Z`);
  const startDate = new Date(endDate);
  startDate.setUTCDate(startDate.getUTCDate() - days + 1);

  const compareEnd = new Date(startDate);
  compareEnd.setUTCDate(compareEnd.getUTCDate() - 1);
  const compareStart = new Date(compareEnd);
  compareStart.setUTCDate(compareStart.getUTCDate() - days + 1);

  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  return {
    start: fmt(startDate),
    end: fmt(endDate),
    compareStart: fmt(compareStart),
    compareEnd: fmt(compareEnd),
    dataAsOf: fmt(endDate),
  };
}

function normalizeSiteUrl(siteUrl: string) {
  const trimmed = siteUrl.trim();
  if (trimmed.startsWith("sc-domain:")) {
    return trimmed.toLowerCase();
  }

  try {
    const url = new URL(trimmed);
    url.hash = "";
    url.search = "";
    if (!url.pathname) {
      url.pathname = "/";
    }
    return url.toString();
  } catch {
    return trimmed;
  }
}

function getSiteHost(siteUrl: string) {
  const normalized = normalizeSiteUrl(siteUrl);
  if (normalized.startsWith("sc-domain:")) {
    return normalized.slice("sc-domain:".length);
  }

  try {
    return new URL(normalized).hostname.toLowerCase();
  } catch {
    return null;
  }
}

function stripLeadingWww(host: string) {
  return host.replace(/^www\./, "");
}

function addSiteCandidate(candidates: string[], seen: Set<string>, siteUrl: string | null | undefined) {
  if (!siteUrl) return;
  const normalized = normalizeSiteUrl(siteUrl);
  if (!normalized || seen.has(normalized)) return;
  seen.add(normalized);
  candidates.push(normalized);
}

function buildSiteUrlCandidates(configuredSiteUrl: string) {
  const candidates: string[] = [];
  const seen = new Set<string>();

  addSiteCandidate(candidates, seen, configuredSiteUrl);
  addSiteCandidate(candidates, seen, BASE_URL);

  const hosts = new Set<string>();
  for (const siteUrl of [configuredSiteUrl, BASE_URL]) {
    const host = getSiteHost(siteUrl);
    if (!host) continue;

    const baseHost = stripLeadingWww(host);
    hosts.add(host);
    hosts.add(baseHost);
    hosts.add(`www.${baseHost}`);
  }

  for (const host of hosts) {
    addSiteCandidate(candidates, seen, `sc-domain:${stripLeadingWww(host)}`);
    addSiteCandidate(candidates, seen, `https://${host}/`);
    addSiteCandidate(candidates, seen, `http://${host}/`);
  }

  return candidates;
}

function getReadableSites(siteEntries: SearchConsoleSiteEntry[]) {
  return siteEntries.filter((site) =>
    Boolean(site.siteUrl) &&
    Boolean(site.permissionLevel) &&
    SEARCH_CONSOLE_READABLE_PERMISSION_LEVELS.has(site.permissionLevel!),
  );
}

function resolveAccessibleSiteUrl(configuredSiteUrl: string, siteEntries: SearchConsoleSiteEntry[]) {
  const readableSites = getReadableSites(siteEntries);
  if (readableSites.length === 0) {
    return null;
  }

  const readableByNormalizedUrl = new Map(
    readableSites
      .map((site) => site.siteUrl)
      .filter((siteUrl): siteUrl is string => Boolean(siteUrl))
      .map((siteUrl) => [normalizeSiteUrl(siteUrl), siteUrl]),
  );

  for (const candidate of buildSiteUrlCandidates(configuredSiteUrl)) {
    const exactMatch = readableByNormalizedUrl.get(candidate);
    if (exactMatch) {
      return exactMatch;
    }
  }

  const configuredHost = getSiteHost(configuredSiteUrl);
  if (!configuredHost) {
    return readableSites[0]?.siteUrl ?? null;
  }

  const comparableHost = stripLeadingWww(configuredHost);
  const hostMatch = readableSites.find((site) => {
    if (!site.siteUrl) return false;
    const siteHost = getSiteHost(site.siteUrl);
    if (!siteHost) return false;
    return stripLeadingWww(siteHost) === comparableHost;
  });

  return hostMatch?.siteUrl ?? null;
}

function buildPermissionErrorMessage(
  configuredSiteUrl: string,
  actorLabel: string,
  siteEntries: SearchConsoleSiteEntry[],
) {
  const readableSites = getReadableSites(siteEntries)
    .map((site) => site.siteUrl)
    .filter((siteUrl): siteUrl is string => Boolean(siteUrl));

  const accessibleSiteText = readableSites.length > 0
    ? `접근 가능한 속성: ${readableSites.slice(0, 3).join(", ")}`
    : "현재 인증 계정에 Search Console 속성이 연결되어 있지 않습니다.";

  return [
    `Search Console 속성 '${configuredSiteUrl}'에 ${actorLabel} 접근할 수 없습니다.`,
    "Search Console > 설정 > 사용자 및 권한에서 현재 인증 계정에 권한을 추가하거나,",
    "SEARCH_CONSOLE_SITE_URL을 실제로 권한이 있는 도메인 속성 또는 URL-prefix 속성으로 맞춰 주세요.",
    accessibleSiteText,
  ].join(" ");
}


function toMetricRow(row: searchconsole_v1.Schema$ApiDataRow): SearchConsoleMetricRow {
  return {
    impressions: Math.round(row.impressions ?? 0),
    clicks: Math.round(row.clicks ?? 0),
    ctr: Math.round((row.ctr ?? 0) * 1000) / 10,
    position: Math.round((row.position ?? 0) * 10) / 10,
  };
}

export async function fetchSearchConsoleData(period: string, latestFinalDate: string) {
  const { searchconsole, siteUrl, configuredSiteUrl } = await createSearchConsoleContext();

  const { start, end, compareStart, compareEnd, dataAsOf } = getPeriodDates(period, latestFinalDate);

  const sitemapStatusPromise = resolveSearchConsoleSitemapStatus(searchconsole, siteUrl);

  // Parallel API calls: search performance queries + sitemap health
  const [currentRes, compareRes, queriesRes, pagesRes, pageQueryRes, blogPageQueryRes, blogSummaryRes, sitemapStatus] = await Promise.all([
    // Summary - current
    searchconsole.searchanalytics.query({
      siteUrl,
      requestBody: { startDate: start, endDate: end, dimensions: [], rowLimit: 1 },
    }),
    // Summary - compare
    searchconsole.searchanalytics.query({
      siteUrl,
      requestBody: { startDate: compareStart, endDate: compareEnd, dimensions: [], rowLimit: 1 },
    }),
    // Top queries
    searchconsole.searchanalytics.query({
      siteUrl,
      requestBody: {
        startDate: start,
        endDate: end,
        dimensions: ["query"],
        rowLimit: 50,
        dataState: "final",
      },
    }),
    // Top pages
    searchconsole.searchanalytics.query({
      siteUrl,
      requestBody: {
        startDate: start,
        endDate: end,
        dimensions: ["page"],
        rowLimit: 25, // extra to filter blog pages
        dataState: "final",
      },
    }),
    // Representative queries by page (site-wide, for pageTopQueries / queryTopPages)
    searchconsole.searchanalytics.query({
      siteUrl,
      requestBody: {
        startDate: start,
        endDate: end,
        dimensions: ["page", "query"],
        rowLimit: 250,
        dataState: "final",
      },
    }),
    // Blog-specific page+query (filtered to /blog/ pages only — avoids site-wide top-query bias)
    searchconsole.searchanalytics.query({
      siteUrl,
      requestBody: {
        startDate: start,
        endDate: end,
        dimensions: ["page", "query"],
        rowLimit: 500,
        dataState: "final",
        dimensionFilterGroups: [
          {
            filters: [
              { dimension: "page", operator: "contains", expression: "/blog/" },
            ],
          },
        ],
      },
    }),
    // Exact blog summary without relying on the truncated top-pages response
    searchconsole.searchanalytics.query({
      siteUrl,
      requestBody: {
        startDate: start,
        endDate: end,
        dimensions: [],
        rowLimit: 1,
        dataState: "final",
        dimensionFilterGroups: [
          {
            filters: [
              { dimension: "page", operator: "contains", expression: "/blog/" },
            ],
          },
        ],
      },
    }),
    sitemapStatusPromise,
  ]);

  const curRow = currentRes.data.rows?.[0];
  const prevRow = compareRes.data.rows?.[0];
  const blogSummary = toMetricRow(blogSummaryRes.data.rows?.[0] ?? {});

  const summary = {
    impressions: {
      value: Math.round(curRow?.impressions ?? 0),
      change: calcChange(curRow?.impressions ?? 0, prevRow?.impressions ?? 0),
    },
    clicks: {
      value: Math.round(curRow?.clicks ?? 0),
      change: calcChange(curRow?.clicks ?? 0, prevRow?.clicks ?? 0),
    },
    ctr: {
      value: Math.round((curRow?.ctr ?? 0) * 1000) / 10,
      change: calcChange(curRow?.ctr ?? 0, prevRow?.ctr ?? 0),
    },
    position: {
      value: Math.round((curRow?.position ?? 0) * 10) / 10,
      change: calcChange(curRow?.position ?? 0, prevRow?.position ?? 0),
    },
  };

  const topQueries = (queriesRes.data.rows ?? [])
    .map((row) => ({
      query: row.keys?.[0] ?? "",
      ...toMetricRow(row),
    }));

  const allPages = (pagesRes.data.rows ?? []).map((row) => {
    const page = getSearchPageIdentity(row.keys?.[0] ?? "");
    return {
      page,
      ...toMetricRow(row),
    };
  });

  const nonBlogPages = allPages.filter((p) => !getSearchPagePath(p.page).startsWith("/blog/"));
  const topPages = nonBlogPages.slice(0, 15);
  const blogPages = allPages.filter((p) => getSearchPagePath(p.page).startsWith("/blog/")).slice(0, 20);
  const trackedPages = new Set([...topPages, ...blogPages].map((page) => page.page));
  const trackedQueries = new Set(topQueries.map((query) => query.query));

  const pageQueryRows = (pageQueryRes.data.rows ?? []).flatMap((row) => {
    const [fullUrl, query = ""] = row.keys ?? [];
    const page = getSearchPageIdentity(fullUrl ?? "");
    if (!page || !query) {
      return [];
    }

    return [{
      page,
      query,
      ...toMetricRow(row),
    }];
  });

  const pageTopQueries = Object.fromEntries(
    Array.from(
      pageQueryRows.reduce((acc, row) => {
        if (!trackedPages.has(row.page)) {
          return acc;
        }

        const list = acc.get(row.page) ?? [];
        list.push({
          query: row.query,
          impressions: row.impressions,
          clicks: row.clicks,
          ctr: row.ctr,
          position: row.position,
        });
        acc.set(row.page, list);
        return acc;
      }, new Map<string, SearchConsolePageQuery[]>()),
    ).map(([page, rows]) => [
      page,
      rows
        .sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions)
        .slice(0, 5),
    ]),
  );

  // Blog-specific query → pages map (not filtered by site-wide top queries)
  const blogPageQueryRows = (blogPageQueryRes.data.rows ?? []).flatMap((row) => {
    const [fullUrl, query = ""] = row.keys ?? [];
    const page = getSearchPageIdentity(fullUrl ?? "");
    if (!page || !query) return [];
    return [{ page, query, ...toMetricRow(row) }];
  });

  const blogQueryTopPages = Object.fromEntries(
    Array.from(
      blogPageQueryRows.reduce((acc, row) => {
        const list = acc.get(row.query) ?? [];
        list.push({
          page: row.page,
          impressions: row.impressions,
          clicks: row.clicks,
          ctr: row.ctr,
          position: row.position,
        });
        acc.set(row.query, list);
        return acc;
      }, new Map<string, SearchConsoleQueryPage[]>()),
    ).map(([query, rows]) => [
      query,
      rows.sort((a, b) => b.impressions - a.impressions || b.clicks - a.clicks).slice(0, 5),
    ]),
  );

  const blogQueryMetrics = Object.fromEntries(
    Array.from(
      blogPageQueryRows.reduce((acc, row) => {
        const current = acc.get(row.query) ?? {
          impressions: 0,
          clicks: 0,
          weightedPosition: 0,
        };
        current.impressions += row.impressions;
        current.clicks += row.clicks;
        current.weightedPosition += row.position * row.impressions;
        acc.set(row.query, current);
        return acc;
      }, new Map<string, { impressions: number; clicks: number; weightedPosition: number }>()),
    ).map(([query, metrics]) => [
      query,
      {
        impressions: metrics.impressions,
        clicks: metrics.clicks,
        ctr: metrics.impressions > 0
          ? Math.round((metrics.clicks / metrics.impressions) * 1000) / 10
          : 0,
        position: metrics.impressions > 0
          ? Math.round((metrics.weightedPosition / metrics.impressions) * 10) / 10
          : 0,
      },
    ]),
  );

  const queryTopPages = Object.fromEntries(
    Array.from(
      pageQueryRows.reduce((acc, row) => {
        if (!trackedQueries.has(row.query)) {
          return acc;
        }

        const list = acc.get(row.query) ?? [];
        const pageItem: SearchConsoleQueryPage = {
          page: row.page,
          impressions: row.impressions,
          clicks: row.clicks,
          ctr: row.ctr,
          position: row.position,
        };
        list.push(pageItem);
        acc.set(row.query, list);
        return acc;
      }, new Map<string, SearchConsoleQueryPage[]>()),
    ).map(([query, rows]) => [
      query,
      rows
        .sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions)
        .slice(0, 5),
    ]),
  );

  return {
    siteUrl,
    configuredSiteUrl,
    dataAsOf,
    period: { start, end },
    comparePeriod: { start: compareStart, end: compareEnd },
    summary,
    topQueries,
    topPages,
    blogPages,
    blogSummary,
    pageTopQueries,
    queryTopPages,
    blogQueryTopPages,
    blogQueryMetrics,
    sitemap: sitemapStatus,
  };
}

import { BASE_URL } from "./constants";
import { getCategorySlug } from "./blog";
import type { BlogCategoryValue } from "./blog";
import { ALL_CATEGORY_SLUGS } from "./blog/category-slugs";
import { normalizeSitemapPath } from "./gsc-index-sitemap";
import { getSupabaseAdmin } from "./supabase-admin";
import { isMissingTableError } from "./supabase-errors";
import { getTodayKST } from "./date";

const INDEXNOW_ENDPOINT = "https://api.indexnow.org/indexnow";

export type IndexNowSource =
  | "scheduled"
  | "post_publish"
  | "post_update"
  | "revision_apply"
  | "research_update"
  | "site_config_update"
  | "manual";
type IndexNowStatus = "accepted" | "pending_validation" | "no_urls" | "missing_key" | "failed" | "skipped_dev";
type IndexNowResult = { status: IndexNowStatus; url_count: number; http_status: number | null };
export type IndexNowRun = IndexNowResult & { source: IndexNowSource; started_at: string; ran_at: string };
export type IndexNowHistory = {
  storageReady: boolean;
  latest: IndexNowRun | null;
  latestAccepted: IndexNowRun | null;
  post?: { updatedAt: string; needsSubmission: boolean } | null;
};

export interface IndexNowStateMap {
  storageReady: boolean;
  siteLatest: IndexNowRun | null;
  siteLatestAccepted: IndexNowRun | null;
  byPath: Map<string, IndexNowRun>;
  byPostSlug: Map<string, IndexNowRun>;
}

const TABLE = "indexnow_submission_state";
type StoredIndexNowState = { latest: IndexNowRun; latest_accepted: IndexNowRun | null };
type StoredIndexNowScopeRow = StoredIndexNowState & { scope: string };

export const INDEXNOW_CATCHUP_DAYS = 2;

const CATEGORY_SLUG_SET = new Set<string>(ALL_CATEGORY_SLUGS);

export function extractIndexNowPaths(urls: readonly string[]): string[] {
  const origin = new URL(BASE_URL).origin;
  const paths = new Set<string>();
  for (const raw of urls) {
    try {
      const parsed = new URL(raw);
      if (parsed.origin !== origin || parsed.search || parsed.hash) continue;
      const path = normalizeSitemapPath(parsed.pathname);
      if (path === "/sitemap.xml") continue;
      paths.add(path);
    } catch {
      // 잘못된 URL은 무시
    }
  }
  return [...paths].sort();
}

export function extractBlogPostSlugsFromUrls(urls: readonly string[]): string[] {
  const origin = new URL(BASE_URL).origin;
  const slugs = new Set<string>();
  for (const raw of urls) {
    try {
      const parsed = new URL(raw);
      if (parsed.origin !== origin) continue;
      const segments = normalizeSitemapPath(parsed.pathname).split("/").filter(Boolean);
      if (segments.length === 3 && segments[0] === "blog" && CATEGORY_SLUG_SET.has(segments[1])) {
        slugs.add(segments[2]);
      }
    } catch {
      // 잘못된 URL은 무시
    }
  }
  return [...slugs].sort();
}

function isMissingFunctionError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return error.code === "PGRST202" || error.code === "42883" || Boolean(error.message?.includes("record_indexnow_submission_with_paths"));
}

function pickNewerAcceptedRun(a: IndexNowRun | null | undefined, b: IndexNowRun | null | undefined): IndexNowRun | null {
  if (!a) return b ?? null;
  if (!b) return a;
  return Date.parse(a.started_at) >= Date.parse(b.started_at) ? a : b;
}

export type UrlIndexNowResolution = {
  state: "accepted" | "needs_submission" | "unrecorded" | "unavailable";
  lastAcceptedAt: string | null;
  source: IndexNowSource | null;
};

export function resolveUrlIndexNowState(params: {
  storageReady: boolean;
  path: string;
  postSlug: string | null;
  updatedAt: string | null;
  tracksFreshness: boolean;
  byPath: ReadonlyMap<string, IndexNowRun>;
  byPostSlug: ReadonlyMap<string, IndexNowRun>;
}): UrlIndexNowResolution {
  if (!params.storageReady) {
    return { state: "unavailable", lastAcceptedAt: null, source: null };
  }
  const normalizedPath = normalizeSitemapPath(params.path);
  const pathRun = params.byPath.get(normalizedPath) ?? null;
  const postRun = params.postSlug ? (params.byPostSlug.get(params.postSlug) ?? null) : null;
  const latestAccepted = pickNewerAcceptedRun(pathRun, postRun);

  if (!latestAccepted) {
    return {
      state: params.tracksFreshness ? "needs_submission" : "unrecorded",
      lastAcceptedAt: null,
      source: null,
    };
  }

  if (
    params.tracksFreshness
    && params.updatedAt
    && Number.isFinite(Date.parse(params.updatedAt))
    && Number.isFinite(Date.parse(latestAccepted.started_at))
    && Date.parse(params.updatedAt) > Date.parse(latestAccepted.started_at)
  ) {
    return {
      state: "needs_submission",
      lastAcceptedAt: latestAccepted.ran_at,
      source: latestAccepted.source,
    };
  }

  return {
    state: "accepted",
    lastAcceptedAt: latestAccepted.ran_at,
    source: latestAccepted.source,
  };
}

export interface ScheduledIndexNowPost {
  slug: string;
  category: BlogCategoryValue;
  date: string;
}

export function selectScheduledIndexNowPosts<T extends ScheduledIndexNowPost>(
  posts: T[],
  today: string,
  acceptedScopes: ReadonlySet<string>,
): { todayPosts: T[]; catchupPosts: T[] } {
  const todayPosts: T[] = [];
  const catchupPosts: T[] = [];

  for (const post of posts) {
    if (post.date === today) {
      todayPosts.push(post);
    } else if (post.date < today && !acceptedScopes.has(`post:${post.slug}`)) {
      catchupPosts.push(post);
    }
  }

  return { todayPosts, catchupPosts };
}

async function submitIndexNowUrls(urls: string[]): Promise<IndexNowResult> {
  const key = process.env.INDEXNOW_KEY?.trim();
  const url_count = urls.length;
  if (!url_count) return { status: "no_urls", url_count, http_status: null };
  if (!key) return { status: "missing_key", url_count, http_status: null };

  try {
    const response = await fetch(INDEXNOW_ENDPOINT, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({
        host: new URL(BASE_URL).host,
        key,
        keyLocation: `${BASE_URL}/${key}.txt`,
        urlList: urls,
      }),
    });
    const status = response.status === 200 ? "accepted"
      : response.status === 202 ? "pending_validation" : "failed";
    return { status, url_count, http_status: response.status };
  } catch {
    return { status: "failed", url_count, http_status: null };
  }
}

export function shouldSkipAutomaticIndexNow(
  source: IndexNowSource,
  nodeEnv: string | undefined = process.env.NODE_ENV,
): boolean {
  return nodeEnv !== "production" && source !== "manual";
}

export async function runIndexNowSubmission(
  source: IndexNowSource,
  urls: string[],
  postSlugs: string[] = [],
): Promise<IndexNowRun> {
  const started_at = new Date().toISOString();
  if (shouldSkipAutomaticIndexNow(source)) {
    return {
      source,
      started_at,
      ran_at: started_at,
      status: "skipped_dev",
      url_count: 0,
      http_status: null,
    };
  }
  const uniqueUrls = [...new Set(urls)];
  const uniqueSlugs = [...new Set([...postSlugs, ...extractBlogPostSlugsFromUrls(uniqueUrls)])];
  const paths = extractIndexNowPaths(uniqueUrls);
  const submission = await submitIndexNowUrls(uniqueUrls);
  const result = { source, started_at, ran_at: new Date().toISOString(), ...submission };
  if (result.status === "failed" || result.status === "missing_key") {
    console.warn("[indexnow] submission unsuccessful", result);
  }
  try {
    const admin = getSupabaseAdmin();
    const { error } = await admin.rpc("record_indexnow_submission_with_paths", {
      p_slugs: uniqueSlugs,
      p_paths: paths,
      p_run: result,
    });
    if (error && isMissingFunctionError(error)) {
      const { error: fallbackError } = await admin.rpc("record_indexnow_submission", {
        p_slugs: uniqueSlugs,
        p_run: result,
      });
      if (fallbackError) {
        console.error("[indexnow] could not record submission", { code: fallbackError.code, ...result });
      }
    } else if (error) {
      console.error("[indexnow] could not record submission", { code: error.code, ...result });
    }
  } catch {
    console.error("[indexnow] could not record submission", result);
  }
  return result;
}

export async function getIndexNowStateMap(): Promise<IndexNowStateMap> {
  const admin = getSupabaseAdmin();
  const byPath = new Map<string, IndexNowRun>();
  const byPostSlug = new Map<string, IndexNowRun>();
  let siteLatest: IndexNowRun | null = null;
  let siteLatestAccepted: IndexNowRun | null = null;
  const pageSize = 500;

  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await admin
      .from(TABLE)
      .select("scope, latest, latest_accepted")
      .order("scope", { ascending: true })
      .range(offset, offset + pageSize - 1);

    if (isMissingTableError(error)) {
      return { storageReady: false, siteLatest: null, siteLatestAccepted: null, byPath, byPostSlug };
    }
    if (error) throw error;

    const rows = (data ?? []) as StoredIndexNowScopeRow[];
    for (const row of rows) {
      if (row.scope === "site") {
        siteLatest = row.latest ?? null;
        siteLatestAccepted = row.latest_accepted ?? null;
      } else if (row.scope.startsWith("post:") && row.latest_accepted) {
        byPostSlug.set(row.scope.slice(5), row.latest_accepted);
      } else if (row.scope.startsWith("url:") && row.latest_accepted) {
        byPath.set(normalizeSitemapPath(row.scope.slice(4)), row.latest_accepted);
      }
    }

    if (rows.length < pageSize) break;
  }

  return { storageReady: true, siteLatest, siteLatestAccepted, byPath, byPostSlug };
}

export async function getIndexNowHistory(slug?: string): Promise<IndexNowHistory> {
  const { data, error } = await getSupabaseAdmin().from(TABLE)
    .select("latest, latest_accepted")
    .eq("scope", slug ? `post:${slug}` : "site")
    .maybeSingle<StoredIndexNowState>();
  if (isMissingTableError(error)) {
    return { storageReady: false, latest: null, latestAccepted: null };
  }
  if (error) throw error;
  const latestAccepted = data?.latest_accepted ?? null;
  if (!slug) return { storageReady: true, latest: data?.latest ?? null, latestAccepted };

  const { data: post, error: postError } = await getSupabaseAdmin().from("blog_posts")
    .select("updated_at")
    .eq("slug", slug)
    .eq("published", true)
    .lte("date", getTodayKST())
    .maybeSingle<{ updated_at: string }>();
  if (postError) throw postError;
  return {
    storageReady: true,
    latest: null,
    latestAccepted,
    post: post ? {
      updatedAt: post.updated_at,
      needsSubmission: !latestAccepted || Date.parse(post.updated_at) > Date.parse(latestAccepted.started_at),
    } : null,
  };
}

export async function submitBlogPostToIndexNow(
  slug: string,
  category: BlogCategoryValue,
  source: Exclude<IndexNowSource, "scheduled">,
): Promise<IndexNowRun> {
  const categorySlug = getCategorySlug(category);
  return runIndexNowSubmission(source, [
    `${BASE_URL}/blog/${categorySlug}/${slug}`,
    `${BASE_URL}/blog`,
    `${BASE_URL}/sitemap.xml`,
  ], [slug]);
}

export async function submitResearchPageToIndexNow(slug: string): Promise<IndexNowRun> {
  return runIndexNowSubmission("research_update", [
    `${BASE_URL}/research/${slug}`,
    `${BASE_URL}/research`,
    `${BASE_URL}/sitemap.xml`,
  ]);
}

export async function submitSiteConfigPagesToIndexNow(): Promise<IndexNowRun> {
  return runIndexNowSubmission("site_config_update", [
    BASE_URL,
    `${BASE_URL}/about`,
    `${BASE_URL}/contact`,
  ]);
}

export async function submitManualUrlsToIndexNow(
  urls: string[],
  postSlugs: string[] = [],
): Promise<IndexNowRun> {
  return runIndexNowSubmission("manual", urls, postSlugs);
}

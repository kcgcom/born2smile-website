import { SaxesParser } from "saxes";
import { BASE_URL } from "./constants";
import { getTodayKST } from "./date";

const SITEMAP_NS = "http://www.sitemaps.org/schemas/sitemap/0.9";
const VERIFICATION_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000;

export type SitemapHoldReason = "sitemap_unavailable" | "verification_unavailable" | "url_mismatch";

interface SitemapSyncState {
  urls: string[];
  lastVerifiedAt: string | null;
  holdReason: SitemapHoldReason | null;
}

type SitemapSyncDecision =
  | { kind: "unchanged" }
  | { kind: "verified"; urls: string[] }
  | { kind: "deferred"; reason: SitemapHoldReason; differences: number | null };

function sortedUnique(urls: string[]): string[] {
  return [...new Set(urls)].sort();
}

export function compareSitemapUrls(sitemapUrls: string[], expectedUrls: string[]) {
  const sitemap = new Set(sitemapUrls);
  const expected = new Set(expectedUrls);
  return {
    missing: [...expected].filter((url) => !sitemap.has(url)).sort(),
    extra: [...sitemap].filter((url) => !expected.has(url)).sort(),
  };
}

export interface SitemapXmlEntry {
  url: string;
  path: string;
  lastModified: string | null;
  changeFrequency: string | null;
  priority: number | null;
}

export function normalizeSitemapPath(pathname: string): string {
  if (!pathname || pathname === "/") return "/";
  return pathname.replace(/\/+$/, "") || "/";
}

export function parseSitemapEntries(xml: string): SitemapXmlEntry[] {
  const origin = new URL(BASE_URL).origin;
  const parser = new SaxesParser({ xmlns: true });
  const entriesByUrl = new Map<string, SitemapXmlEntry>();
  let depth = 0;
  let inUrl = false;
  let activeField: "loc" | "lastmod" | "changefreq" | "priority" | null = null;
  let location: string | null = null;
  let lastModified: string | null = null;
  let changeFrequency: string | null = null;
  let priorityText: string | null = null;

  parser.on("doctype", () => { throw new Error("사이트맵 DOCTYPE은 지원되지 않습니다."); });
  parser.on("opentag", (tag) => {
    depth += 1;
    if (depth === 1 && (tag.local !== "urlset" || tag.uri !== SITEMAP_NS)) {
      throw new Error("사이트맵 루트가 올바르지 않습니다.");
    }
    if (activeField !== null) throw new Error("사이트맵 URL 형식이 올바르지 않습니다.");
    if (depth === 2 && tag.local === "url" && tag.uri === SITEMAP_NS) {
      inUrl = true;
      location = null;
      lastModified = null;
      changeFrequency = null;
      priorityText = null;
    }
    if (depth === 3 && inUrl && tag.uri === SITEMAP_NS) {
      if (tag.local === "loc") {
        if (location !== null) throw new Error("사이트맵 URL 위치가 중복되었습니다.");
        activeField = "loc";
        location = "";
      } else if (tag.local === "lastmod") {
        activeField = "lastmod";
        lastModified = "";
      } else if (tag.local === "changefreq") {
        activeField = "changefreq";
        changeFrequency = "";
      } else if (tag.local === "priority") {
        activeField = "priority";
        priorityText = "";
      }
    }
  });
  const appendText = (value: string) => {
    if (activeField === "loc") location = (location ?? "") + value;
    else if (activeField === "lastmod") lastModified = (lastModified ?? "") + value;
    else if (activeField === "changefreq") changeFrequency = (changeFrequency ?? "") + value;
    else if (activeField === "priority") priorityText = (priorityText ?? "") + value;
  };
  parser.on("text", appendText);
  parser.on("cdata", appendText);
  parser.on("closetag", () => {
    if (depth === 3) activeField = null;
    if (depth === 2 && inUrl) {
      inUrl = false;
      const value = location?.trim();
      if (!value || /\s/.test(value)) throw new Error("사이트맵 URL이 없거나 잘못되었습니다.");
      const url = new URL(value);
      if (url.origin !== origin || url.username || url.password || url.hash) {
        throw new Error("사이트맵 URL이 공개 사이트 범위를 벗어났습니다.");
      }
      const parsedPriority = priorityText?.trim() ? Number.parseFloat(priorityText.trim()) : null;
      if (!entriesByUrl.has(value)) {
        entriesByUrl.set(value, {
          url: value,
          path: normalizeSitemapPath(url.pathname),
          lastModified: lastModified?.trim() || null,
          changeFrequency: changeFrequency?.trim() || null,
          priority: parsedPriority !== null && Number.isFinite(parsedPriority) ? parsedPriority : null,
        });
      }
    }
    depth -= 1;
  });
  parser.write(xml).close();
  if (!entriesByUrl.size) throw new Error("사이트맵 URL 목록이 비어 있습니다.");
  return [...entriesByUrl.values()].sort((a, b) => a.url.localeCompare(b.url));
}

export function parseSitemapUrls(xml: string): string[] {
  return parseSitemapEntries(xml).map((entry) => entry.url);
}

export async function decideSitemapSync(
  state: SitemapSyncState,
  readSitemap: () => Promise<string[]>,
  readExpectedUrls: () => Promise<string[]>,
  now: Date,
): Promise<SitemapSyncDecision> {
  let urls: string[];
  try {
    urls = sortedUnique(await readSitemap());
    if (!urls.length) throw new Error("사이트맵 URL 목록이 비어 있습니다.");
  } catch {
    return { kind: "deferred", reason: "sitemap_unavailable", differences: null };
  }

  const verificationDue = !state.lastVerifiedAt
    || Date.parse(getTodayKST(now)) - Date.parse(getTodayKST(new Date(state.lastVerifiedAt))) >= VERIFICATION_INTERVAL_MS;
  if (!state.holdReason && !verificationDue) {
    const { missing, extra } = compareSitemapUrls(urls, state.urls);
    if (!missing.length && !extra.length) return { kind: "unchanged" };
  }

  let expectedUrls: string[];
  try {
    expectedUrls = await readExpectedUrls();
  } catch {
    return { kind: "deferred", reason: "verification_unavailable", differences: null };
  }

  const { missing, extra } = compareSitemapUrls(urls, expectedUrls);
  const differences = missing.length + extra.length;
  return differences
    ? { kind: "deferred", reason: "url_mismatch", differences }
    : { kind: "verified", urls };
}

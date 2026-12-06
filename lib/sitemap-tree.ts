import { TREATMENTS } from "./constants";
import { ALL_CATEGORY_SLUGS, getCategoryLabel } from "./blog/category-slugs";
import { normalizeSitemapPath } from "./gsc-index-sitemap";
import type { SitemapStatusItem } from "./admin-sitemap-status";

export type SitemapQuickFilter = "all" | "mismatch" | "unindexed" | "indexnow_pending";

export interface SitemapTreeStats {
  descendantCount: number;
  totalCount: number;
  mismatchCount: number;
  unindexedCount: number;
  indexNowPendingCount: number;
}

export interface SitemapTreeNode {
  id: string;
  label: string;
  path: string | null;
  item: SitemapStatusItem | null;
  children: SitemapTreeNode[];
  stats: SitemapTreeStats;
}

const TREATMENT_ORDER = new Map<string, number>(
  TREATMENTS.map((treatment, index) => [normalizeSitemapPath(treatment.href), index]),
);
const CATEGORY_ORDER = new Map<string, number>(
  ALL_CATEGORY_SLUGS.map((slug, index) => [slug, index]),
);
const OTHER_ORDER = new Map<string, number>([
  ["/faq", 0],
  ["/contact", 1],
  ["/privacy", 2],
]);

export function isSitemapItemUnindexed(item: SitemapStatusItem): boolean {
  if (!item.indexing) return false;
  if (item.indexing.error || item.indexing.canonicalMismatch) return true;
  return item.indexing.status !== "indexed";
}

export function isSitemapItemIndexNowPending(item: SitemapStatusItem): boolean {
  if (item.syncState === "extra") return false;
  return item.indexNow.state === "needs_submission" || item.indexNow.state === "unrecorded";
}

export function matchesSitemapFilter(
  item: SitemapStatusItem,
  quickFilter: SitemapQuickFilter,
  query: string,
): boolean {
  if (quickFilter === "mismatch" && item.syncState === "matched") return false;
  if (quickFilter === "unindexed" && !isSitemapItemUnindexed(item)) return false;
  if (quickFilter === "indexnow_pending" && !isSitemapItemIndexNowPending(item)) return false;

  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return (
    item.path.toLowerCase().includes(needle)
    || item.url.toLowerCase().includes(needle)
    || (item.title?.toLowerCase().includes(needle) ?? false)
  );
}

function emptyStats(): SitemapTreeStats {
  return {
    descendantCount: 0,
    totalCount: 0,
    mismatchCount: 0,
    unindexedCount: 0,
    indexNowPendingCount: 0,
  };
}

function computeNodeStats(item: SitemapStatusItem | null, children: SitemapTreeNode[]): SitemapTreeStats {
  const stats = emptyStats();

  for (const child of children) {
    stats.descendantCount += child.stats.totalCount;
    stats.mismatchCount += child.stats.mismatchCount;
    stats.unindexedCount += child.stats.unindexedCount;
    stats.indexNowPendingCount += child.stats.indexNowPendingCount;
  }

  const selfCount = item ? 1 : 0;
  stats.totalCount = stats.descendantCount + selfCount;

  if (item) {
    if (item.syncState !== "matched") stats.mismatchCount += 1;
    if (isSitemapItemUnindexed(item)) stats.unindexedCount += 1;
    if (isSitemapItemIndexNowPending(item)) stats.indexNowPendingCount += 1;
  }

  return stats;
}

function makeNode(
  id: string,
  label: string,
  path: string | null,
  item: SitemapStatusItem | null,
  children: SitemapTreeNode[] = [],
): SitemapTreeNode {
  return {
    id,
    label,
    path,
    item,
    children,
    stats: computeNodeStats(item, children),
  };
}

function defaultLabelForItem(item: SitemapStatusItem): string {
  if (item.title?.trim()) return item.title.trim();
  const segments = item.path.split("/").filter(Boolean);
  return segments[segments.length - 1] ?? item.path;
}

export function buildSitemapTree(items: readonly SitemapStatusItem[]): SitemapTreeNode[] {
  const byPath = new Map<string, SitemapStatusItem>();
  for (const item of items) {
    byPath.set(normalizeSitemapPath(item.path), item);
  }

  const consumed = new Set<string>();
  const take = (path: string): SitemapStatusItem | null => {
    const normalized = normalizeSitemapPath(path);
    const found = byPath.get(normalized) ?? null;
    if (found) consumed.add(normalized);
    return found;
  };

  const roots: SitemapTreeNode[] = [];

  // 1. 홈 & 병원 소개 (최상위 단독 페이지)
  const home = take("/");
  if (home) roots.push(makeNode("node:/", home.title ?? "홈", "/", home));

  const about = take("/about");
  if (about) roots.push(makeNode("node:/about", about.title ?? "병원 소개", "/about", about));

  // 2. 진료 안내 트리 (/treatments -> /treatments/*)
  const treatmentsHub = take("/treatments");
  const treatmentChildren = items
    .filter((item) => item.path.startsWith("/treatments/"))
    .sort((a, b) => {
      const aOrder = TREATMENT_ORDER.get(a.path) ?? 999;
      const bOrder = TREATMENT_ORDER.get(b.path) ?? 999;
      return aOrder !== bOrder ? aOrder - bOrder : a.path.localeCompare(b.path);
    })
    .map((item) => {
      consumed.add(normalizeSitemapPath(item.path));
      return makeNode(`node:${item.path}`, defaultLabelForItem(item), item.path, item);
    });

  if (treatmentsHub || treatmentChildren.length > 0) {
    roots.push(
      makeNode(
        "node:/treatments",
        treatmentsHub?.title ?? "진료 안내",
        treatmentsHub ? "/treatments" : null,
        treatmentsHub,
        treatmentChildren,
      ),
    );
  }

  // 3. 블로그 트리 (/blog -> /blog/<category> -> /blog/<category>/<slug>)
  const blogHub = take("/blog");
  const blogCategoryHubs = new Map<string, SitemapStatusItem>();
  const blogPostsByCategory = new Map<string, SitemapStatusItem[]>();

  for (const item of items) {
    if (!item.path.startsWith("/blog/")) continue;
    const segments = item.path.split("/").filter(Boolean);
    if (segments.length === 2) {
      blogCategoryHubs.set(segments[1], item);
      consumed.add(normalizeSitemapPath(item.path));
    } else if (segments.length >= 3) {
      const cat = segments[1];
      const bucket = blogPostsByCategory.get(cat) ?? [];
      bucket.push(item);
      blogPostsByCategory.set(cat, bucket);
      consumed.add(normalizeSitemapPath(item.path));
    }
  }

  const categoryKeys = [...new Set([...blogCategoryHubs.keys(), ...blogPostsByCategory.keys()])].sort((a, b) => {
    const aOrder = CATEGORY_ORDER.get(a) ?? 999;
    const bOrder = CATEGORY_ORDER.get(b) ?? 999;
    return aOrder !== bOrder ? aOrder - bOrder : a.localeCompare(b);
  });

  const blogCategoryNodes: SitemapTreeNode[] = categoryKeys.map((cat) => {
    const hubItem = blogCategoryHubs.get(cat) ?? null;
    const postItems = (blogPostsByCategory.get(cat) ?? []).sort((a, b) => {
      const aMod = a.lastModified ?? "";
      const bMod = b.lastModified ?? "";
      if (aMod !== bMod) return bMod.localeCompare(aMod);
      return a.path.localeCompare(b.path);
    });
    const postNodes = postItems.map((post) =>
      makeNode(`node:${post.path}`, defaultLabelForItem(post), post.path, post),
    );
    const label = hubItem?.title ?? (CATEGORY_ORDER.has(cat) ? getCategoryLabel(cat as (typeof ALL_CATEGORY_SLUGS)[number]) : cat);
    return makeNode(
      `node:/blog/${cat}`,
      label,
      hubItem ? hubItem.path : `/blog/${cat}`,
      hubItem,
      postNodes,
    );
  });

  if (blogHub || blogCategoryNodes.length > 0) {
    roots.push(
      makeNode(
        "node:/blog",
        blogHub?.title ?? "블로그",
        blogHub ? "/blog" : null,
        blogHub,
        blogCategoryNodes,
      ),
    );
  }

  // 4. 임상 연구 트리 (/research -> /research/*)
  const researchHub = take("/research");
  const researchChildren = items
    .filter((item) => item.path.startsWith("/research/"))
    .sort((a, b) => a.path.localeCompare(b.path))
    .map((item) => {
      consumed.add(normalizeSitemapPath(item.path));
      return makeNode(`node:${item.path}`, defaultLabelForItem(item), item.path, item);
    });

  if (researchHub || researchChildren.length > 0) {
    roots.push(
      makeNode(
        "node:/research",
        researchHub?.title ?? "임상 연구",
        researchHub ? "/research" : null,
        researchHub,
        researchChildren,
      ),
    );
  }

  // 5. 기타 페이지 (/faq, /contact, /privacy 및 그 외 미분류/초과 경로)
  const remainingItems = items
    .filter((item) => !consumed.has(normalizeSitemapPath(item.path)))
    .sort((a, b) => {
      const aOrder = OTHER_ORDER.get(a.path) ?? 999;
      const bOrder = OTHER_ORDER.get(b.path) ?? 999;
      return aOrder !== bOrder ? aOrder - bOrder : a.path.localeCompare(b.path);
    });

  if (remainingItems.length > 0) {
    const otherNodes = remainingItems.map((item) =>
      makeNode(`node:${item.path}`, defaultLabelForItem(item), item.path, item),
    );
    roots.push(makeNode("group:other", "기타 페이지", null, null, otherNodes));
  }

  return roots;
}

export function filterSitemapTree(
  nodes: readonly SitemapTreeNode[],
  quickFilter: SitemapQuickFilter,
  query: string,
): { nodes: SitemapTreeNode[]; matchedCount: number } {
  const isFiltering = quickFilter !== "all" || query.trim().length > 0;
  if (!isFiltering) {
    const total = nodes.reduce((sum, node) => sum + node.stats.totalCount, 0);
    return { nodes: [...nodes], matchedCount: total };
  }

  let matchedCount = 0;

  function prune(list: readonly SitemapTreeNode[]): SitemapTreeNode[] {
    const kept: SitemapTreeNode[] = [];
    for (const node of list) {
      const keptChildren = prune(node.children);
      const selfMatches = node.item ? matchesSitemapFilter(node.item, quickFilter, query) : false;
      if (selfMatches) matchedCount += 1;
      if (selfMatches || keptChildren.length > 0) {
        kept.push({
          ...node,
          children: keptChildren,
          stats: computeNodeStats(selfMatches ? node.item : null, keptChildren),
        });
      }
    }
    return kept;
  }

  return { nodes: prune(nodes), matchedCount };
}

export function collectExpandableNodeIds(nodes: readonly SitemapTreeNode[]): string[] {
  const ids: string[] = [];
  function walk(list: readonly SitemapTreeNode[]) {
    for (const node of list) {
      if (node.children.length > 0) {
        ids.push(node.id);
        walk(node.children);
      }
    }
  }
  walk(nodes);
  return ids;
}

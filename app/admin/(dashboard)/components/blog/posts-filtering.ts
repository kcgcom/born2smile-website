import type { BlogCategoryFilter } from "@/lib/blog/types";
import { calcDraftRecommendationOrder } from "./blog-helpers";
import type { AdminBlogPost, BlogFeedbackData, SortKey, StatusFilter } from "./blog-helpers";

export const UNTAGGED_FILTER = "__untagged";

export interface BlogStats {
  total: number;
  published: number;
  scheduled: number;
  draft: number;
}

export interface FilterPostsParams {
  posts: AdminBlogPost[];
  feedbackData?: BlogFeedbackData | null;
  today: string;
  searchQuery: string;
  categoryFilter: BlogCategoryFilter;
  statusFilter: StatusFilter;
  tagFilter: string;
  sortKey: SortKey;
}

export function getBlogStats(posts: AdminBlogPost[], today: string): BlogStats {
  let published = 0;
  let scheduled = 0;
  let draft = 0;

  for (const post of posts) {
    if (!post.published) draft += 1;
    else if (post.date > today) scheduled += 1;
    else published += 1;
  }

  return { total: posts.length, published, scheduled, draft };
}

export function getFilteredPosts({
  posts,
  feedbackData,
  today,
  searchQuery,
  categoryFilter,
  statusFilter,
  tagFilter,
  sortKey,
}: FilterPostsParams): AdminBlogPost[] {
  let filtered = [...posts];

  if (statusFilter === "published") {
    filtered = filtered.filter((post) => post.published && post.date <= today);
  } else if (statusFilter === "scheduled") {
    filtered = filtered.filter((post) => post.published && post.date > today);
  } else if (statusFilter === "draft") {
    filtered = filtered.filter((post) => !post.published);
  }

  if (tagFilter) {
    filtered = tagFilter === UNTAGGED_FILTER
      ? filtered.filter((post) => post.tags.length === 0)
      : filtered.filter((post) => post.tags.includes(tagFilter));
  }

  if (categoryFilter !== "all") {
    filtered = filtered.filter((post) => post.category === categoryFilter);
  }

  if (searchQuery.trim()) {
    const query = searchQuery.trim().toLowerCase();
    filtered = filtered.filter((post) => post.title.toLowerCase().includes(query));
  }

  if (sortKey === "recommended") {
    filtered = calcDraftRecommendationOrder(filtered, posts, today);
  } else if (sortKey === "newest") {
    filtered.sort((a, b) => b.date.localeCompare(a.date));
  } else if (sortKey === "oldest") {
    filtered.sort((a, b) => a.date.localeCompare(b.date));
  } else if (sortKey === "unresolved") {
    filtered.sort((a, b) => {
      const aLikes = feedbackData?.feedback[a.slug]?.unresolved ?? 0;
      const bLikes = feedbackData?.feedback[b.slug]?.unresolved ?? 0;
      return bLikes - aLikes;
    });
  }

  if (statusFilter === "all") {
    const statusOrder = (post: AdminBlogPost) => (!post.published ? 0 : post.date > today ? 1 : 2);
    filtered.sort((a, b) => statusOrder(a) - statusOrder(b));
  }

  return filtered;
}

export function getDraftRankMap(filteredPosts: AdminBlogPost[], sortKey: SortKey) {
  if (sortKey !== "recommended") return null;

  const map = new Map<string, number>();
  let rank = 0;
  for (const post of filteredPosts) {
    if (!post.published) map.set(post.slug, ++rank);
  }
  return map;
}

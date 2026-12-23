"use client";

import { useOwnerWorkspace, useWorkspaceHref } from "@/hooks/useWorkspaceHref";
import { useSyncedSearchQuery } from "@/hooks/useSyncedSearchQuery";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, RefreshCw } from "lucide-react";
import type { CacheWebhookHealth } from "@/lib/admin-cache-health";
import { BLOG_CATEGORY_SLUGS, BLOG_TAGS, type BlogCategoryFilter } from "@/lib/blog/types";
import { getTodayKST } from "@/lib/date";
import { validPerformanceEnd } from "@/lib/post-performance";
import { useAdminApi, useAdminMutation } from "../useAdminApi";
import { AdminLoadingSkeleton } from "../AdminLoadingSkeleton";
import { AdminErrorState } from "../AdminErrorState";
import { AdminNotice } from "@/components/admin/AdminNotice";
import type { AdminBlogPost, BlogFeedbackData, SortKey, StatusFilter } from "./blog-helpers";
import { BLOG_EDITOR_DRAFT_KEY } from "./blog-editor-draft";
import { CategoryDistributionPanel } from "./CategoryDistributionPanel";
import { PostListItem } from "./PostListItem";
import { PostsFilterPanel, PostsHero, PostsSummaryCards } from "./PostsFilterPanel";
import { UNTAGGED_FILTER, getBlogStats, getDraftRankMap, getFilteredPosts } from "./posts-filtering";

const PostPerformancePanel = dynamic(() => import("./PostPerformancePanel").then(module => module.PostPerformancePanel), { loading: () => <p role="status">성과 패널을 준비하는 중…</p> });

export function PostsSubTab({ publishedOnly = false }: { publishedOnly?: boolean }) {
  const workspaceHref = useWorkspaceHref();
  const canPublish = useOwnerWorkspace();
  const router = useRouter();
  const searchParams = useSearchParams();
  const today = getTodayKST();

  const {
    data: postsData,
    loading: postsLoading,
    error: postsError,
    refetch: refetchPosts,
  } = useAdminApi<AdminBlogPost[]>(publishedOnly ? "/api/admin/blog-posts?status=published" : "/api/admin/blog-posts");
  const { data: feedbackData, loading: feedbackLoading } = useAdminApi<BlogFeedbackData>("/api/admin/blog-feedback");
  const cacheStatus = useAdminApi<{ webhookHealth: CacheWebhookHealth }>("/api/admin/revalidate", !publishedOnly && canPublish);
  const { mutate } = useAdminMutation();

  const updateFilters = (changes: Record<string, string>) => {
    const url = new URL(window.location.href);
    for (const [key, value] of Object.entries(changes)) {
      if (value && (key === "q" || key === "tag" || value !== "all")) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    }
    window.history.replaceState(null, "", url);
  };

  const urlSearchQuery = searchParams.get("q") ?? "";
  const {
    query: searchQuery,
    debouncedQuery,
    setQuery: setSearchQuery,
    flush: flushSearchQuery,
    resetLocal: resetLocalSearchQuery,
  } = useSyncedSearchQuery({
    urlQuery: urlSearchQuery,
    onSyncUrl: (q) => updateFilters({ q }),
  });
  const categoryParam = searchParams.get("category");
  const categoryFilter: BlogCategoryFilter = BLOG_CATEGORY_SLUGS.includes(categoryParam as typeof BLOG_CATEGORY_SLUGS[number]) ? categoryParam as BlogCategoryFilter : "all";
  const statusParam = searchParams.get("status");
  const statusFilter: StatusFilter = !publishedOnly && (statusParam === "draft" || statusParam === "published" || statusParam === "scheduled") ? statusParam : "all";
  const sortParam = searchParams.get("sort");
  const sortKey: SortKey = sortParam === "oldest" || sortParam === "unresolved" || sortParam === "newest" ? sortParam : statusFilter === "draft" ? "recommended" : "newest";
  const [expandedSlug, setExpandedSlug] = useState<string | null>(null);
  const performanceSlug = searchParams.get("performance");
  const requestedPerformanceEnd = searchParams.get("performanceEnd");
  const performanceEnd = requestedPerformanceEnd && validPerformanceEnd(requestedPerformanceEnd, new Date())
    ? requestedPerformanceEnd : undefined;
  const [refreshing, setRefreshing] = useState(false);
  const [refreshNotice, setRefreshNotice] = useState<{ error: boolean; message: string } | null>(null);
  const [editingDateSlug, setEditingDateSlug] = useState<string | null>(null);
  const [reschedulingSlug, setReschedulingSlug] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const posts = useMemo(() => {
    const allPosts = postsData ?? [];
    return publishedOnly ? allPosts.filter((post) => post.published && post.date <= today) : allPosts;
  }, [postsData, publishedOnly, today]);
  const tagOptions = useMemo(() => {
    const configured = new Set<string>(BLOG_TAGS);
    const legacyTags = new Set(posts.flatMap((post) => post.tags).filter((tag) => tag.trim() && !configured.has(tag)));
    return [...configured, ...[...legacyTags].sort((a, b) => a.localeCompare(b, "ko"))];
  }, [posts]);
  const tagParam = searchParams.get("tag") ?? "";
  const tagFilter = tagParam === UNTAGGED_FILTER || tagOptions.includes(tagParam) ? tagParam : "";

  const handleStatusFilterChange = (next: StatusFilter) => {
    updateFilters({ status: next, sort: next === "draft" ? "recommended" : sortKey === "recommended" ? "newest" : sortKey });
  };

  const handleResetFilters = () => {
    resetLocalSearchQuery("");
    updateFilters({ q: "", category: "", status: "", sort: "", tag: "" });
  };

  const blogStats = useMemo(() => getBlogStats(posts, today), [posts, today]);
  const filteredPosts = useMemo(
    () => getFilteredPosts({
      posts,
      feedbackData,
      today,
      searchQuery: debouncedQuery,
      categoryFilter,
      statusFilter,
      tagFilter,
      sortKey,
    }),
    [posts, feedbackData, today, debouncedQuery, categoryFilter, statusFilter, tagFilter, sortKey],
  );
  const draftRankMap = useMemo(() => getDraftRankMap(filteredPosts, sortKey), [filteredPosts, sortKey]);
  const performancePost = publishedOnly ? undefined : posts.find(post => post.slug === performanceSlug);
  const showPerformance = (slug: string) => {
    const url = new URL(window.location.href);
    url.searchParams.set("performance", slug);
    url.searchParams.delete("performanceEnd");
    window.history.pushState(null, "", url);
  };
  const closePerformance = () => {
    const url = new URL(window.location.href);
    url.searchParams.delete("performance");
    url.searchParams.delete("performanceEnd");
    window.history.replaceState(null, "", url);
  };

  const handleEdit = (post: AdminBlogPost) => {
    const query = new URLSearchParams(window.location.search);
    if (searchQuery) query.set("q", searchQuery);
    else query.delete("q");
    query.delete("performance");
    query.delete("performanceEnd");
    const suffix = query.size ? `?list=${encodeURIComponent(query.toString())}` : "";
    router.push(workspaceHref(`/admin/content/posts/${post.slug}${suffix}`));
  };

  const handleCreate = () => {
    window.sessionStorage.removeItem(BLOG_EDITOR_DRAFT_KEY);
    router.push(workspaceHref("/admin/content/posts/new"));
  };

  const handleDelete = async (slug: string) => {
    if (!window.confirm("이 포스트를 삭제하시겠습니까? 이 작업은 되돌릴 수 없습니다.")) return;
    setDeleteError(null);
    const { error } = await mutate(`/api/admin/blog-posts/${slug}`, "DELETE");
    if (error) setDeleteError(error);
    else refetchPosts();
  };

  const handleReschedule = async (slug: string, newDate: string): Promise<string | null> => {
    if (!newDate || reschedulingSlug) return null;
    setReschedulingSlug(slug);
    const { error } = await mutate(`/api/admin/blog-posts/${slug}`, "PUT", { date: newDate });
    setReschedulingSlug(null);
    if (error) return error;
    setEditingDateSlug((current) => (current === slug ? null : current));
    refetchPosts();
    return null;
  };

  const webhookHealth = cacheStatus.data?.webhookHealth;
  const blogWebhookAlert = Boolean(
    !publishedOnly
    && canPublish
    && webhookHealth?.available
    && (!webhookHealth.blogTriggerActive || webhookHealth.failedCount > 0),
  );

  const handleRefreshCache = async () => {
    if (refreshing) return;
    setRefreshing(true);
    setRefreshNotice(null);
    try {
      const result = await mutate("/api/admin/revalidate", "POST", { target: "blog" });
      if (result.error) { setRefreshNotice({ error: true, message: `캐시 갱신 실패: ${result.error}` }); return; }
      await Promise.all([refetchPosts(), cacheStatus.refetch()]);
      setRefreshNotice({ error: false, message: "블로그 캐시를 갱신했습니다. 포스트 목록을 새로고침합니다." });
    } finally { setRefreshing(false); }
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {!publishedOnly && <PostsHero
        blogStats={blogStats}
        onCreatePost={canPublish ? handleCreate : undefined}
      />}

      {blogWebhookAlert && webhookHealth && (
        <div
          role="alert"
          className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[13px] leading-5 text-amber-950 sm:px-4 sm:text-sm"
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-start gap-2 sm:items-center">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 sm:mt-0" aria-hidden="true" />
              <p className="min-w-0 break-keep font-medium">
                {!webhookHealth.blogTriggerActive
                  ? "블로그 DB 캐시 웹훅 트리거가 비활성 상태입니다."
                  : `최근 ${webhookHealth.lookbackHours}시간 DB 캐시 웹훅 실패 ${webhookHealth.failedCount}건이 감지되었습니다.`}
              </p>
            </div>
            <button
              type="button"
              disabled={refreshing}
              onClick={handleRefreshCache}
              className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-amber-300 bg-white px-3 text-xs font-semibold text-amber-950 shadow-2xs transition-colors hover:bg-amber-100/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700 disabled:opacity-60 sm:min-h-8"
            >
              <RefreshCw className={`h-3.5 w-3.5 shrink-0 ${refreshing ? "animate-spin motion-reduce:animate-none" : ""}`} aria-hidden="true" />
              {refreshing ? "갱신 중…" : "블로그 캐시 갱신"}
            </button>
          </div>
        </div>
      )}

      {refreshNotice && <AdminNotice tone={refreshNotice.error ? "error" : "success"}>{refreshNotice.message}</AdminNotice>}

      {postsLoading && <AdminLoadingSkeleton variant="table" />}
      {postsError && <AdminErrorState message={postsError} onRetry={refetchPosts} />}
      {deleteError && (
        <AdminNotice tone="error">
          삭제 실패: {deleteError}
          <button onClick={() => setDeleteError(null)} className="ml-2 font-medium underline">닫기</button>
        </AdminNotice>
      )}

      {!postsLoading && !postsError && (
        <>
          <div className="space-y-3 sm:space-y-6 lg:space-y-3 lg:rounded-2xl lg:border lg:border-slate-200 lg:bg-white lg:p-4">
          {!publishedOnly && <PostsSummaryCards
            blogStats={blogStats}
            statusFilter={statusFilter}
            onStatusFilterChange={handleStatusFilterChange}
          />}

          <PostsFilterPanel
            blogStats={blogStats}
            searchQuery={searchQuery}
            categoryFilter={categoryFilter}
            tagFilter={tagFilter}
            tagOptions={tagOptions}
            statusFilter={statusFilter}
            sortKey={sortKey}
            onSearchQueryChange={setSearchQuery}
            onSearchQueryBlur={flushSearchQuery}
            onCategoryFilterChange={(value) => updateFilters({ category: value })}
            onTagFilterChange={(value) => updateFilters({ tag: value })}
            onStatusFilterChange={publishedOnly ? undefined : handleStatusFilterChange}
            onSortKeyChange={(value) => updateFilters({ sort: value })}
            onResetFilters={handleResetFilters}
          />
          </div>

          <section className="rounded-2xl border border-slate-200/80 bg-[var(--surface)] p-3 shadow-sm sm:p-5">
            <div className="mb-3 flex items-baseline justify-between gap-2 sm:mb-4">
              <h2 className="text-lg font-bold text-[var(--foreground)]">{publishedOnly ? "발행된 블로그" : "포스트 목록"}</h2>
              <p className="text-xs font-medium text-[var(--muted)] tabular-nums">{filteredPosts.length.toLocaleString("ko-KR")}개 표시</p>
            </div>
            {filteredPosts.length === 0 ? (
              <div className="rounded-lg bg-[var(--background)] px-4 py-8 text-center text-sm text-[var(--muted)]">
                검색 결과가 없습니다
              </div>
            ) : (
              <ul className="space-y-2">
                {filteredPosts.map((post) => (
                  <PostListItem
                    key={post.slug}
                    post={post}
                    compactOnMobile={publishedOnly}
                    today={today}
                    feedbackData={feedbackData}
                    feedbackLoading={feedbackLoading}
                    expanded={expandedSlug === post.slug}
                    draftRank={draftRankMap?.get(post.slug) ?? null}
                    isEditingDate={editingDateSlug === post.slug}
                    rescheduling={reschedulingSlug !== null}
                    onToggleExpanded={(slug) => {
                      if (reschedulingSlug === slug) return;
                      setExpandedSlug((current) => {
                        const next = current === slug ? null : slug;
                        if (next !== slug && editingDateSlug === slug) setEditingDateSlug(null);
                        return next;
                      });
                    }}
                    onShowPerformance={publishedOnly ? undefined : showPerformance}
                    onEdit={handleEdit}
                    canPublish={canPublish}
                    onDelete={handleDelete}
                    onStartEditingDate={(slug) => {
                      if (!reschedulingSlug) setEditingDateSlug(slug);
                    }}
                    onCancelEditingDate={() => {
                      if (!reschedulingSlug) setEditingDateSlug(null);
                    }}
                    onReschedule={handleReschedule}
                  />
                ))}
              </ul>
            )}
          </section>

          {!publishedOnly && (
            <details className="rounded-2xl border border-slate-200 bg-white px-4 py-1">
              <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-slate-800">카테고리별 분포 보기</summary>
              <div className="pb-3 pt-2"><CategoryDistributionPanel posts={posts} today={today} /></div>
            </details>
          )}
        </>
      )}

      {performancePost && <PostPerformancePanel key={`${performancePost.slug}:${performanceEnd ?? ""}`} post={performancePost} endDate={performanceEnd} onClose={closePerformance} />}
    </div>
  );
}

"use client";

import { useId, useState } from "react";
import { Pencil, RefreshCw, RotateCcw, Search, X } from "lucide-react";
import { BLOG_CATEGORY_SLUGS } from "@/lib/blog/types";
import type { BlogCategoryFilter } from "@/lib/blog/types";
import { getCategoryLabel } from "@/lib/blog/category-slugs";
import { AdminActionButton, AdminPill, AdminSurface } from "@/components/admin/AdminChrome";
import type { SortKey, StatusFilter } from "./blog-helpers";
import { UNTAGGED_FILTER, type BlogStats } from "./posts-filtering";

interface PostsHeroProps {
  blogStats: BlogStats;
  refreshing: boolean;
  onRefresh?: () => void;
  onCreatePost?: () => void;
}

interface PostsSummaryCardsProps {
  blogStats: BlogStats;
  statusFilter: StatusFilter;
  onStatusFilterChange: (next: StatusFilter) => void;
}

interface PostsFilterPanelProps {
  blogStats: BlogStats;
  searchQuery: string;
  filteredCount: number;
  categoryFilter: BlogCategoryFilter;
  tagFilter: string;
  tagOptions: string[];
  statusFilter: StatusFilter;
  sortKey: SortKey;
  onSearchQueryChange: (value: string) => void;
  onCategoryFilterChange: (value: BlogCategoryFilter) => void;
  onTagFilterChange: (value: string) => void;
  onStatusFilterChange?: (value: StatusFilter) => void;
  onSortKeyChange: (value: SortKey) => void;
  onResetFilters: () => void;
}

export function PostsHero({
  blogStats,
  refreshing,
  onRefresh,
  onCreatePost,
}: PostsHeroProps) {
  return (
    <AdminSurface tone="white" className="rounded-2xl p-3 sm:rounded-3xl sm:p-6 lg:px-4 lg:py-3">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="hidden flex-wrap items-center gap-2 sm:flex lg:hidden">
            <AdminPill tone="white">포스트 운영</AdminPill>
            <AdminPill tone={blogStats.draft > 0 ? "warning" : "white"}>
              {blogStats.draft > 0 ? "초안 우선 정리 필요" : "운영 안정"}
            </AdminPill>
          </div>
          <h2 className="text-lg font-bold text-[var(--foreground)] sm:mt-2 lg:mt-0">포스트 관리</h2>
          <p className="mt-1 hidden text-sm text-[var(--muted)] sm:block lg:hidden">
            작성, 발행, 일정, 성과 요약까지 한 화면에서 관리합니다.
          </p>
          <p className="mt-2 hidden text-xs text-[var(--muted)] sm:block lg:hidden">
            초안 {blogStats.draft}건 · 예약 {blogStats.scheduled}건 · 발행 {blogStats.published}건
          </p>
        </div>
        {(onCreatePost || onRefresh) && (
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap">
            {onCreatePost && (
              <AdminActionButton tone="primary" onClick={onCreatePost} className="min-h-11 w-full px-3 py-2 text-sm sm:w-auto">
                <Pencil className="h-4 w-4" />
                새 글 작성
              </AdminActionButton>
            )}
            {onRefresh && (
              <button
                onClick={onRefresh}
                disabled={refreshing}
                title="캐시 새로고침 (Supabase 직접 수정 후 사용)"
                className="flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm font-medium text-[var(--muted)] transition-colors hover:text-[var(--foreground)] disabled:opacity-50 sm:w-auto"
              >
                <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
                {refreshing ? "새로고침 중..." : "캐시 갱신"}
              </button>
            )}
          </div>
        )}
      </div>
    </AdminSurface>
  );
}

export function PostsSummaryCards({ blogStats, statusFilter, onStatusFilterChange }: PostsSummaryCardsProps) {
  return (
    <div className="hidden space-y-2 lg:block">
      <div role="group" aria-label="포스트 상태" className="grid grid-cols-4 gap-2 lg:w-fit">
        {([
          ["all", "전체 포스트", blogStats.total],
          ["published", "발행", blogStats.published],
          ["scheduled", "예약", blogStats.scheduled],
          ["draft", "초안", blogStats.draft],
        ] as const).map(([status, label, value]) => (
          <button
            key={status}
            type="button"
            aria-pressed={statusFilter === status}
            onClick={() => onStatusFilterChange(status)}
            className={`min-h-12 rounded-xl border bg-white px-1 py-1 text-center sm:min-h-16 sm:py-2 lg:flex lg:min-h-11 lg:items-center lg:gap-2 lg:px-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
              statusFilter === status ? "border-blue-600 text-blue-700 ring-1 ring-blue-600" : "border-slate-200 text-slate-700"
            }`}
          >
            <span className="block text-lg font-bold lg:text-sm">{value}</span>
            <span className="block text-xs">{label}</span>
          </button>
        ))}
      </div>
      <p className="sr-only">상태를 누르면 포스트 목록이 해당 상태로 필터링됩니다.</p>
    </div>
  );
}

export function PostsFilterPanel({
  blogStats,
  searchQuery,
  filteredCount,
  categoryFilter,
  tagFilter,
  tagOptions,
  statusFilter,
  sortKey,
  onSearchQueryChange,
  onCategoryFilterChange,
  onTagFilterChange,
  onStatusFilterChange,
  onSortKeyChange,
  onResetFilters,
}: PostsFilterPanelProps) {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersId = useId();
  const statusLabels: Record<StatusFilter, string> = {
    all: "전체 상태",
    published: "발행",
    scheduled: "예약",
    draft: "초안",
  };
  const sortLabels: Record<SortKey, string> = {
    newest: "최신순",
    oldest: "오래된순",
    unresolved: "미해결 많은순",
    recommended: "추천순",
  };
  const categoryLabel = categoryFilter === "all" ? "전체 카테고리" : getCategoryLabel(categoryFilter);
  const tagLabel = tagFilter === UNTAGGED_FILTER ? "미분류" : tagFilter === "치료후관리" ? "치료 후 관리" : tagFilter;
  const extraFilterCount = Number(categoryFilter !== "all") + Number(Boolean(tagFilter)) + Number(sortKey !== (statusFilter === "draft" ? "recommended" : "newest"));
  const hasActiveFilters = searchQuery.trim().length > 0 || !!tagFilter || categoryFilter !== "all" || statusFilter !== "all" || sortKey !== "newest";

  return (
    <section className="rounded-xl bg-[var(--surface)] p-3 shadow-sm sm:p-5 lg:p-0 lg:shadow-none">
      <div className={`grid gap-2 ${onStatusFilterChange ? "grid-cols-[minmax(0,1fr)_auto_auto] lg:grid-cols-[minmax(140px,1.5fr)_repeat(4,minmax(0,1fr))_auto]" : "grid-cols-[minmax(0,1fr)_auto] lg:grid-cols-[minmax(140px,1.5fr)_repeat(3,minmax(0,1fr))_auto]"}`}>
        <label className="relative block min-w-0">
          <span className="sr-only">제목 검색</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
          <input
            type="search"
            placeholder="제목 검색..."
            value={searchQuery}
            onChange={(event) => onSearchQueryChange(event.target.value)}
            className="h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--background)] pl-9 pr-3 text-sm text-[var(--foreground)] placeholder:text-[var(--muted)] focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/15"
          />
        </label>

        {onStatusFilterChange && (
          <select
            value={statusFilter}
            onChange={(event) => onStatusFilterChange(event.target.value as StatusFilter)}
            className="h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-2 text-sm text-[var(--foreground)] focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/15"
            aria-label="상태 필터"
          >
            <option value="all">전체 {blogStats.total}</option>
            <optgroup label="상태별">
              <option value="published">발행 {blogStats.published}</option>
              <option value="scheduled">예약 {blogStats.scheduled}</option>
              <option value="draft">초안 {blogStats.draft}</option>
            </optgroup>
          </select>
        )}

        <AdminActionButton
          type="button"
          tone="dark"
          aria-expanded={filtersOpen}
          aria-controls={filtersId}
          onClick={() => setFiltersOpen((open) => !open)}
          className="min-h-11 px-2 text-sm lg:hidden"
        >
          필터{extraFilterCount > 0 && <span>{extraFilterCount}</span>}
        </AdminActionButton>

        <div id={filtersId} className={`col-span-full grid grid-cols-2 gap-2 lg:contents ${filtersOpen ? "" : "max-lg:hidden"}`}>
          <select
            value={categoryFilter}
            onChange={(event) => onCategoryFilterChange(event.target.value as BlogCategoryFilter)}
            className="h-11 min-w-0 w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 text-sm text-[var(--foreground)] focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/15"
            aria-label="카테고리 필터"
          >
            <option value="all">전체 카테고리</option>
            <optgroup label="카테고리별">
              {BLOG_CATEGORY_SLUGS.map((category) => (
                <option key={category} value={category}>{getCategoryLabel(category)}</option>
              ))}
            </optgroup>
          </select>

          <select
            value={tagFilter}
            onChange={(event) => onTagFilterChange(event.target.value)}
            className="h-11 min-w-0 w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 text-sm text-[var(--foreground)] focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/15"
            aria-label="태그 필터"
          >
            <option value="">전체 태그</option>
            <optgroup label="분류 상태">
              <option value={UNTAGGED_FILTER}>미분류</option>
            </optgroup>
            <optgroup label="태그별">
              {tagOptions.map((tag) => <option key={tag} value={tag}>{tag === "치료후관리" ? "치료 후 관리" : tag}</option>)}
            </optgroup>
          </select>

          <select
            value={sortKey}
            onChange={(event) => onSortKeyChange(event.target.value as SortKey)}
            className="h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 text-sm text-[var(--foreground)] focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/15"
            aria-label="정렬"
          >
            <option value="newest">최신순</option>
            <option value="oldest">오래된순</option>
            <option value="unresolved">미해결 많은순</option>
            {statusFilter === "draft" && <option value="recommended">추천순</option>}
          </select>

          <AdminActionButton
            type="button"
            tone="dark"
            onClick={onResetFilters}
            disabled={!hasActiveFilters}
            className="min-h-11 w-full rounded-lg px-3 py-1.5 text-xs lg:w-auto"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            초기화
          </AdminActionButton>
        </div>
      </div>
      <p className="mt-2 text-xs font-medium text-[var(--muted)]">{filteredCount.toLocaleString("ko-KR")}개 표시</p>

      {hasActiveFilters && (
        <div className={`mt-3 flex flex-wrap items-center gap-2 text-xs ${filtersOpen ? "" : "max-lg:hidden"}`}>
          <span className="font-medium text-[var(--muted)]">적용 필터</span>
          {searchQuery.trim() && (
            <button
              type="button"
              onClick={() => onSearchQueryChange("")}
              className="inline-flex min-h-11 items-center gap-1 rounded-full bg-[var(--background)] px-2.5 font-medium text-[var(--foreground)] ring-1 ring-[var(--border)]"
            >
              검색: {searchQuery.trim()}
              <X className="h-3 w-3 text-[var(--muted)]" />
            </button>
          )}
          {categoryFilter !== "all" && (
            <button
              type="button"
              onClick={() => onCategoryFilterChange("all")}
              className="inline-flex min-h-11 items-center gap-1 rounded-full bg-[var(--background)] px-2.5 font-medium text-[var(--foreground)] ring-1 ring-[var(--border)]"
            >
              {categoryLabel}
              <X className="h-3 w-3 text-[var(--muted)]" />
            </button>
          )}
          {tagFilter && (
            <button
              type="button"
              onClick={() => onTagFilterChange("")}
              className="inline-flex min-h-11 items-center gap-1 rounded-full bg-[var(--background)] px-2.5 font-medium text-[var(--foreground)] ring-1 ring-[var(--border)]"
            >
              {tagFilter === UNTAGGED_FILTER ? tagLabel : `태그 ${tagLabel}`}
              <X className="h-3 w-3 text-[var(--muted)]" aria-hidden="true" />
            </button>
          )}
          {onStatusFilterChange && statusFilter !== "all" && (
            <button
              type="button"
              onClick={() => onStatusFilterChange("all")}
              className="inline-flex min-h-11 items-center gap-1 rounded-full bg-[var(--background)] px-2.5 font-medium text-[var(--foreground)] ring-1 ring-[var(--border)]"
            >
              {statusLabels[statusFilter]}
              <X className="h-3 w-3 text-[var(--muted)]" />
            </button>
          )}
          {sortKey !== "newest" && (
            <button
              type="button"
              onClick={() => onSortKeyChange("newest")}
              className="inline-flex min-h-11 items-center gap-1 rounded-full bg-[var(--background)] px-2.5 font-medium text-[var(--foreground)] ring-1 ring-[var(--border)]"
            >
              {sortLabels[sortKey]}
              <X className="h-3 w-3 text-[var(--muted)]" />
            </button>
          )}
        </div>
      )}
    </section>
  );
}

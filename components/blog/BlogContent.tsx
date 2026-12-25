"use client";

import { useState, useCallback, useEffect, useLayoutEffect, useRef, useMemo } from "react";
import Link from "next/link";
import BlogCardTracker from "./BlogCardTracker";
import { blogCardAttributes } from "@/lib/blog/card-tracking";
import {
  Share2,
  Check,
  Clock,
  ArrowRight,
  Search,
  X,
} from "lucide-react";
import {
  BLOG_CATEGORY_SLUGS,
  categoryColors,
  getBlogPostUrl,
  getCategoryLabel,
} from "@/lib/blog";
import type { BlogCategoryFilter, BlogCategorySlug } from "@/lib/blog";
import type { BlogPostMeta } from "@/lib/blog/types";
import { BASE_URL } from "@/lib/constants";
import { buildTrackedShareUrl, shareUrl } from "@/lib/share";
import { getTodayKST } from "@/lib/date";
import { captureEvent } from "@/lib/posthog";
import { readListPosition, saveListPosition, type ListPosition } from "./listNavigation";

const POSTS_PER_PAGE = 12;

const FEATURED_SLUGS = [
  "implant-aftercare-tips",
  "after-filling-care",
  "after-tooth-extraction-care",
  "root-canal-after-pain-guide",
] as const;

const QUICK_TOPICS = [
  { label: "발치·수술 후 주의사항", query: "주의사항" },
  { label: "임플란트", query: "임플란트" },
  { label: "신경치료", query: "신경치료" },
  { label: "치아 시림", query: "시림" },
] as const;

interface BlogFilterUrlState {
  category: BlogCategoryFilter;
  query: string;
}

function readFilterUrlState(defaultCategory: BlogCategoryFilter): BlogFilterUrlState {
  const params = new URLSearchParams(window.location.search);
  const categoryParam = params.get("category");
  const category = categoryParam && BLOG_CATEGORY_SLUGS.includes(categoryParam as BlogCategorySlug)
    ? categoryParam as BlogCategorySlug : defaultCategory;

  return {
    category,
    query: params.get("q") ?? "",
  };
}

interface BlogContentProps {
  initialPosts: BlogPostMeta[];
  activeDefaultCategory?: BlogCategorySlug;
}

export default function BlogContent({ initialPosts, activeDefaultCategory }: BlogContentProps) {
  const [activeCategory, setActiveCategory] = useState<BlogCategoryFilter>(activeDefaultCategory ?? "all");
  const [categoryScrollEdges, setCategoryScrollEdges] = useState({ left: false, right: true });
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(POSTS_PER_PAGE);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const categoryScrollRef = useRef<HTMLDivElement>(null);
  const activeCategoryButtonRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isUrlStateReadyRef = useRef(false);
  const restorePositionRef = useRef<ListPosition | null>(null);

  const syncFilterUrl = useCallback((state: BlogFilterUrlState, mode: "push" | "replace") => {
    const url = new URL(window.location.href);
    url.searchParams.delete("category");
    url.searchParams.delete("tag");
    url.searchParams.delete("q");

    if (state.category !== "all") url.searchParams.set("category", state.category);
    if (state.query.trim()) url.searchParams.set("q", state.query);

    const nextUrl = `${url.pathname}${url.search}${url.hash}`;
    const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (nextUrl === currentUrl) return;

    if (mode === "push") {
      window.history.pushState(null, "", nextUrl);
    } else {
      window.history.replaceState(null, "", nextUrl);
    }
  }, []);

  useLayoutEffect(() => {
    const applyUrlState = () => {
      const state = readFilterUrlState(activeDefaultCategory ?? "all");
      setActiveCategory(state.category);
      setSearchQuery(state.query);
      setDebouncedQuery(state.query);
      if (new URLSearchParams(window.location.search).has("tag")) syncFilterUrl(state, "replace");
      const position = readListPosition();
      restorePositionRef.current = position;
      setVisibleCount(position ? Math.min(position.count, initialPosts.length) : POSTS_PER_PAGE);
    };

    applyUrlState();
    isUrlStateReadyRef.current = true;
    window.addEventListener("popstate", applyUrlState);
    return () => window.removeEventListener("popstate", applyUrlState);
  }, [activeDefaultCategory, initialPosts.length, syncFilterUrl]);

  useLayoutEffect(() => {
    const position = restorePositionRef.current;
    if (!position) return;
    const frame = requestAnimationFrame(() => {
      window.scrollTo({ top: position.y, behavior: "instant" });
      restorePositionRef.current = null;
    });
    return () => cancelAnimationFrame(frame);
  }, [visibleCount, activeCategory, debouncedQuery]);

  // setTimeout 정리
  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    try { localStorage.removeItem("born2smile_liked_slugs"); } catch {}
  }, []);

  // 검색어 debounce (250ms)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    debounceRef.current = setTimeout(() => {
      setDebouncedQuery(searchQuery);
      if (isUrlStateReadyRef.current) {
        syncFilterUrl({ category: activeCategory, query: searchQuery }, "replace");
      }
    }, 250);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [activeCategory, searchQuery, syncFilterUrl]);

  // 날짜 기반 시드 셔플용 오늘 날짜 (shuffle seed로만 사용)
  const today = useMemo(() => getTodayKST(), []);

  // 일별 고정 시드 셔플 — SSR/CSR 동일 순서로 hydration 깜빡임 방지
  // 같은 날에는 동일 순서, 날짜가 바뀌면 새로운 셔플
  const shuffledPosts = useMemo(() => {
    const posts = [...initialPosts];
    // 날짜 기반 시드 생성 (간단한 해시)
    let seed = 0;
    for (let i = 0; i < today.length; i++) {
      seed = ((seed << 5) - seed + today.charCodeAt(i)) | 0;
    }
    // seeded Fisher-Yates shuffle
    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) | 0;
      return (seed >>> 0) / 4294967296;
    };
    for (let i = posts.length - 1; i > 0; i--) {
      const j = Math.floor(nextRand() * (i + 1));
      [posts[i], posts[j]] = [posts[j], posts[i]];
    }
    return posts;
  }, [initialPosts, today]);

  const filteredPosts = useMemo(() => shuffledPosts.filter((post) => {
    const categoryMatch =
      activeCategory === "all" || post.category === activeCategory;
    if (!categoryMatch) return false;
    if (!debouncedQuery.trim()) return true;
    const q = debouncedQuery.trim().toLowerCase();
    return (
      post.title.toLowerCase().includes(q) ||
      post.subtitle.toLowerCase().includes(q) ||
      post.excerpt.toLowerCase().includes(q)
    );
  }), [shuffledPosts, activeCategory, debouncedQuery]);

  const showFeatured = !activeDefaultCategory && activeCategory === "all" && !debouncedQuery.trim();
  const featuredPosts = useMemo(() => {
    if (!showFeatured) return [];
    const bySlug = new Map(shuffledPosts.map((post) => [post.slug, post]));
    const picked = FEATURED_SLUGS.map((slug) => bySlug.get(slug)).filter((post): post is BlogPostMeta => Boolean(post));
    if (picked.length >= 4) return picked.slice(0, 4);
    const pickedSlugs = new Set(picked.map((post) => post.slug));
    for (const post of shuffledPosts) {
      if (picked.length >= 4) break;
      if (!pickedSlugs.has(post.slug)) {
        picked.push(post);
        pickedSlugs.add(post.slug);
      }
    }
    return picked;
  }, [showFeatured, shuffledPosts]);

  const featuredSlugSet = useMemo(() => new Set(featuredPosts.map((post) => post.slug)), [featuredPosts]);
  const archivePosts = useMemo(
    () => (showFeatured ? filteredPosts.filter((post) => !featuredSlugSet.has(post.slug)) : filteredPosts),
    [showFeatured, filteredPosts, featuredSlugSet],
  );

  const visiblePosts = archivePosts.slice(0, visibleCount);
  const hasMore = visibleCount < archivePosts.length;
  const resultCountText = `${filteredPosts.length}개의 글`;

  // 스크롤 시 자동으로 다음 페이지 로드 (hasMore가 false→true로 바뀔 때 센티넬 재관찰)
  useEffect(() => {
    if (!hasMore) return;
    const el = sentinelRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisibleCount((prev) => prev + POSTS_PER_PAGE);
        }
      },
      { rootMargin: "200px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore]);

  const updateCategoryScrollEdges = useCallback(() => {
    const scroller = categoryScrollRef.current;
    if (!scroller) return;
    setCategoryScrollEdges({
      left: scroller.scrollLeft > 2,
      right: scroller.scrollLeft + scroller.clientWidth < scroller.scrollWidth - 2,
    });
  }, []);

  useEffect(() => {
    const scroller = categoryScrollRef.current;
    if (!scroller) return;

    const frameId = requestAnimationFrame(updateCategoryScrollEdges);
    const resizeObserver = new ResizeObserver(updateCategoryScrollEdges);
    resizeObserver.observe(scroller);
    scroller.addEventListener("scroll", updateCategoryScrollEdges, { passive: true });

    return () => {
      cancelAnimationFrame(frameId);
      resizeObserver.disconnect();
      scroller.removeEventListener("scroll", updateCategoryScrollEdges);
    };
  }, [updateCategoryScrollEdges]);

  useEffect(() => {
    if (!activeCategoryButtonRef.current) return;

    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const frameId = requestAnimationFrame(() => {
      const scroller = categoryScrollRef.current;
      const button = activeCategoryButtonRef.current;
      if (!scroller || !button) return;
      scroller.scrollTo({
        left: scroller.scrollLeft + button.getBoundingClientRect().left
          - scroller.getBoundingClientRect().left - (scroller.clientWidth - button.clientWidth) / 2,
        behavior: prefersReducedMotion ? "auto" : "smooth",
      });
    });

    return () => cancelAnimationFrame(frameId);
  }, [activeCategory]);

  const handleCategoryClick = (cat: BlogCategoryFilter) => {
    setActiveCategory(cat);
    setVisibleCount(POSTS_PER_PAGE);
    syncFilterUrl({ category: cat, query: searchQuery }, "push");
  };

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchQuery(e.target.value);
    setVisibleCount(POSTS_PER_PAGE);
  };

  const clearSearch = () => {
    setSearchQuery("");
    setVisibleCount(POSTS_PER_PAGE);
    syncFilterUrl({ category: activeCategory, query: "" }, "replace");
    searchInputRef.current?.focus();
  };

  const resetFilters = () => {
    setActiveCategory("all");
    setSearchQuery("");
    setDebouncedQuery("");
    setVisibleCount(POSTS_PER_PAGE);
    syncFilterUrl({ category: "all", query: "" }, "push");
  };

  const handleQuickTopic = (query: string) => {
    setSearchQuery(query);
    setDebouncedQuery(query);
    setVisibleCount(POSTS_PER_PAGE);
    syncFilterUrl({ category: activeCategory, query }, "push");
  };

  const handleShare = useCallback(
    async (
      e: React.MouseEvent,
      slug: string,
      title: string,
      category: BlogCategorySlug,
    ) => {
      e.preventDefault();
      e.stopPropagation();
      const trackedUrl = buildTrackedShareUrl(
        `${BASE_URL}${getBlogPostUrl(slug, category)}`,
        { slug, source: "list_card" },
      );
      const result = await shareUrl(trackedUrl, title);

      if (result !== "failed") {
        captureEvent("blog_post_shared", {
          blog_slug: slug,
          category,
          source: "list_card",
          surface: "list_card",
          method: result,
        });
      }

      if (result === "copied") {
        setCopiedSlug(slug);
        if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
        copyTimerRef.current = setTimeout(() => setCopiedSlug(null), 2000);
      }
    },
    []
  );

  return (
    <section className="bg-[var(--surface)] px-4 pt-5 pb-16 md:px-6 md:pt-6 md:pb-20 lg:px-8">
      <BlogCardTracker contextKey={JSON.stringify([activeCategory, debouncedQuery])} hasSearch={Boolean(debouncedQuery.trim())} categoryFilter={activeCategory} tagFilter="all" />
      <div className="container-narrow">
        {/* 검색 + 자주 찾는 주제 */}
        <div className="mb-5 flex flex-col gap-3 lg:mb-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full lg:max-w-md">
            <Search
              size={18}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--muted-light)]"
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              type="search"
              value={searchQuery}
              onChange={handleSearchChange}
              placeholder="궁금한 키워드를 검색해보세요"
              aria-label="건강칼럼 검색"
              className="min-h-11 w-full rounded-full border border-[var(--border)] bg-[var(--background)] py-2.5 pl-10 pr-12 text-sm text-[var(--foreground)] placeholder:text-[var(--muted-light)] transition-colors [&::-webkit-search-cancel-button]:appearance-none focus:border-[var(--color-primary)] focus:bg-[var(--surface)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/20"
            />
            {searchQuery && (
              <button
                onClick={clearSearch}
                className="absolute right-0 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-[var(--muted-light)] transition-colors hover:text-[var(--muted)]"
                aria-label="검색어 지우기"
              >
                <X size={16} />
              </button>
            )}
          </div>

          <div className="hidden lg:flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-[var(--muted)]">자주 찾는 주제</span>
            {QUICK_TOPICS.map((topic) => (
              <button
                key={topic.query}
                type="button"
                onClick={() => handleQuickTopic(topic.query)}
                className="rounded-full border border-[var(--border)] bg-[var(--background)] px-3 py-1.5 text-xs font-medium text-[var(--foreground)] transition-colors hover:border-[var(--color-primary)]/40 hover:text-[var(--color-primary)]"
              >
                {topic.label}
              </button>
            ))}
          </div>
        </div>

        {/* 대표 큐레이션 (1 + 3) */}
        {featuredPosts.length === 4 && (
          <section aria-label="먼저 읽어보면 좋은 안내" className="mb-8 lg:mb-10">
            <div className="mb-4 flex items-baseline justify-between">
              <h2 className="text-sm font-bold tracking-wide text-[var(--foreground)]">
                먼저 읽어보면 좋은 안내
              </h2>
              <span className="text-xs text-[var(--muted)]">
                진료 전후 가장 많이 확인하는 칼럼
              </span>
            </div>
            <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
              {(() => {
                const lead = featuredPosts[0];
                const leadCat = lead.category as BlogCategorySlug;
                const leadHref = getBlogPostUrl(lead.slug, lead.category);
                return (
                  <article
                    {...blogCardAttributes(leadHref, "listing", 1, "featured")}
                    className="group relative flex flex-col justify-between rounded-2xl border border-[var(--border)] bg-[var(--background)] p-8 transition-all hover:border-[var(--color-primary)]/30 hover:bg-[var(--surface)] hover:shadow-lg"
                  >
                    <div>
                      <div className="flex items-center gap-2.5 text-xs">
                        <span className={`rounded-md px-2 py-0.5 font-semibold ${categoryColors[leadCat] ?? "bg-[var(--surface)] text-[var(--muted)]"}`}>
                          {getCategoryLabel(leadCat)}
                        </span>
                        <span className="font-medium text-[var(--color-gold-text)]">대표 칼럼</span>
                        <span className="text-[var(--muted)]">· {lead.readTime} 읽기</span>
                      </div>
                      <h3 className="font-headline mt-4 text-2xl font-bold leading-snug text-[var(--foreground)] group-hover:text-[var(--color-primary)] break-keep">
                        <Link href={leadHref} onClick={() => saveListPosition(leadHref, visibleCount)} className="relative z-10">
                          {lead.title}
                        </Link>
                      </h3>
                      <p className="mt-2 text-sm font-medium text-[var(--muted)] break-keep">
                        {lead.subtitle}
                      </p>
                      <p className="mt-3 text-sm leading-relaxed text-[var(--foreground)] line-clamp-3 break-keep">
                        {lead.excerpt}
                      </p>
                    </div>
                    <div className="mt-6 flex items-center justify-between border-t border-[var(--border)] pt-4 text-sm font-medium text-[var(--color-primary)]">
                      <span className="flex items-center gap-1">
                        자세히 읽기
                        <ArrowRight size={14} />
                      </span>
                    </div>
                    <Link
                      href={leadHref}
                      onClick={() => saveListPosition(leadHref, visibleCount)}
                      className="absolute inset-0 z-0 rounded-2xl"
                      aria-label={`${lead.title} — ${lead.subtitle} 읽기`}
                      tabIndex={-1}
                    />
                  </article>
                );
              })()}

              <div className="flex flex-col justify-between gap-3">
                {featuredPosts.slice(1).map((post, idx) => {
                  const cat = post.category as BlogCategorySlug;
                  const href = getBlogPostUrl(post.slug, post.category);
                  return (
                    <article
                      key={post.slug}
                      {...blogCardAttributes(href, "listing", idx + 2, "featured")}
                      className="group relative flex flex-col justify-between rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 transition-all hover:border-[var(--color-primary)]/30 hover:shadow-sm"
                    >
                      <div className="flex items-center justify-between text-xs text-[var(--muted)]">
                        <span className={`rounded-md px-2 py-0.5 font-semibold ${categoryColors[cat] ?? "bg-[var(--background)] text-[var(--muted)]"}`}>
                          {getCategoryLabel(cat)}
                        </span>
                        <span>{post.readTime}</span>
                      </div>
                      <h3 className="mt-2 text-base font-bold leading-snug text-[var(--foreground)] group-hover:text-[var(--color-primary)] break-keep">
                        <Link href={href} onClick={() => saveListPosition(href, visibleCount)} className="relative z-10">
                          {post.title}
                        </Link>
                      </h3>
                      <p className="mt-1 text-xs text-[var(--muted)] line-clamp-1">
                        {post.subtitle}
                      </p>
                      <Link
                        href={href}
                        onClick={() => saveListPosition(href, visibleCount)}
                        className="absolute inset-0 z-0 rounded-xl"
                        aria-label={`${post.title} — ${post.subtitle} 읽기`}
                        tabIndex={-1}
                      />
                    </article>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* 카테고리 필터 (데스크탑 sticky) */}
        <div className="relative mb-4 lg:sticky lg:top-16 lg:z-20 lg:border-b lg:border-[var(--border)] lg:bg-[var(--surface)]/95 lg:py-3 lg:backdrop-blur">
          <div
            ref={categoryScrollRef}
            className="no-scrollbar flex gap-2 overflow-x-auto px-1 md:flex-wrap md:justify-center md:overflow-visible md:px-0 lg:justify-start"
            aria-label="건강칼럼 카테고리"
            onScroll={updateCategoryScrollEdges}
          >
            <button
              ref={activeCategory === "all" ? activeCategoryButtonRef : undefined}
              onClick={() => handleCategoryClick("all")}
              aria-pressed={activeCategory === "all"}
              className={`inline-flex min-h-11 shrink-0 items-center rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                activeCategory === "all"
                  ? "bg-[var(--color-primary)] text-white"
                  : "bg-[var(--background)] text-[var(--muted)] hover:bg-[var(--border)]/60 hover:text-[var(--foreground)]"
              }`}
            >
              전체
            </button>
            {BLOG_CATEGORY_SLUGS.map((cat) => (
              <button
                key={cat}
                ref={activeCategory === cat ? activeCategoryButtonRef : undefined}
                onClick={() => handleCategoryClick(cat)}
                aria-pressed={activeCategory === cat}
                className={`inline-flex min-h-11 shrink-0 items-center rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                  activeCategory === cat
                    ? "bg-[var(--color-primary)] text-white"
                    : "bg-[var(--background)] text-[var(--muted)] hover:bg-[var(--border)]/60 hover:text-[var(--foreground)]"
                }`}
              >
                {getCategoryLabel(cat)}
              </button>
            ))}
          </div>
          {categoryScrollEdges.left && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 w-6 bg-gradient-to-r from-[var(--surface)] to-transparent md:hidden"
            />
          )}
          {categoryScrollEdges.right && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-[var(--surface)] to-transparent md:hidden"
            />
          )}
        </div>

        <p className="mb-4 text-sm text-[var(--muted)]" aria-live="polite">{resultCountText}</p>

        {/* 포스트 그리드 */}
        <div aria-live="polite" aria-atomic="false">
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {visiblePosts.map((post, position) => {
              const categorySlug = post.category as BlogCategorySlug;
              return (
              <div key={post.slug}>
                <article {...blogCardAttributes(getBlogPostUrl(post.slug, post.category), "listing", position + 1)} className="group relative flex h-full flex-col rounded-2xl border border-[var(--border)] bg-[var(--background)] p-6 transition-all hover:border-[var(--color-primary)]/20 hover:bg-[var(--surface)] hover:shadow-lg md:p-8">
                  {/* 상단: 카테고리 + 읽기 시간 */}
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <span
                      className={`rounded-md px-2 py-0.5 text-xs font-semibold ${categoryColors[categorySlug] ?? "bg-[var(--background)] text-[var(--muted)]"}`}
                    >
                      {getCategoryLabel(categorySlug)}
                    </span>
                    <span className="flex items-center gap-1 text-xs text-[var(--muted)]">
                      <Clock size={13} aria-hidden="true" />
                      {post.readTime}
                    </span>
                  </div>

                  {/* 제목 + 부제 */}
                  <h2 className="mb-1 text-lg font-bold leading-snug text-[var(--foreground)] group-hover:text-[var(--color-primary)]">
                    <Link href={getBlogPostUrl(post.slug, post.category)} onClick={() => saveListPosition(getBlogPostUrl(post.slug, post.category), visibleCount)} className="relative z-10">
                      {post.title}
                    </Link>
                  </h2>
                  <p className="mb-3 text-sm font-medium text-[var(--muted)]">
                    {post.subtitle}
                  </p>
                  <p className="mb-4 flex-1 text-sm leading-relaxed text-[var(--foreground)] line-clamp-3">
                    {post.excerpt}
                  </p>

                  {/* 하단: 자세히 읽기 + 공유 */}
                  <div className="flex items-center justify-between border-t border-[var(--border)] pt-4">
                    <span className="flex items-center gap-1 text-sm font-medium text-[var(--color-primary)]" aria-hidden="true">
                      자세히 읽기
                      <ArrowRight size={14} />
                    </span>
                    <div className="flex items-center gap-1">
                    <button
                      onClick={(e) => handleShare(e, post.slug, post.title, categorySlug)}
                      className="relative z-10 flex min-h-11 items-center gap-1.5 rounded-full px-2.5 py-1.5 text-sm text-[var(--muted)] transition-all hover:bg-[var(--background)] hover:text-[var(--foreground)] lg:opacity-70 lg:group-hover:opacity-100"
                      aria-label={`"${post.title}" 공유하기`}
                    >
                      {copiedSlug === post.slug ? (
                        <>
                          <Check size={14} className="text-green-500" />
                          <span className="text-green-600">복사됨</span>
                        </>
                      ) : (
                        <>
                          <Share2 size={14} />
                          <span>공유</span>
                        </>
                      )}
                    </button>
                    </div>
                  </div>

                  {/* 카드 전체 링크 (인터랙티브 요소 뒤에 배치) */}
                  <Link
                    href={getBlogPostUrl(post.slug, post.category)}
                    onClick={() => saveListPosition(getBlogPostUrl(post.slug, post.category), visibleCount)}
                    className="absolute inset-0 z-0 rounded-2xl"
                    aria-label={`${post.title} — ${post.subtitle} 읽기`}
                    tabIndex={-1}
                  />
                </article>
              </div>
              );
            })}
          </div>
        </div>

        {filteredPosts.length === 0 && (
          <div className="py-20 text-center" role="status">
            <p className="text-[var(--muted)]">
              {debouncedQuery.trim()
                ? `"${debouncedQuery.trim()}"에 대한 검색 결과가 없습니다.`
                : "해당 조건의 글이 아직 없습니다."}
            </p>
            {(activeCategory !== "all" || searchQuery.trim()) && (
              <button
                onClick={resetFilters}
                className="mt-4 inline-flex min-h-11 items-center rounded-full border border-[var(--border)] px-5 py-2 text-sm font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--background)]"
              >
                필터 초기화
              </button>
            )}
          </div>
        )}

        {/* 무한 스크롤 감지 센티넬 + 로딩 표시 */}
        {hasMore && (
          <div ref={sentinelRef} className="flex items-center justify-center gap-3 py-8" role="status" aria-label="추가 글 로딩 중">
            <div className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--border)] border-t-[var(--color-primary)]" />
            <span className="text-sm text-[var(--muted)]">글을 더 불러오는 중…</span>
          </div>
        )}
        {!hasMore && filteredPosts.length > 0 && (
          <p className="mt-8 text-center text-sm text-[var(--muted)]">
            모든 글을 확인했습니다
          </p>
        )}
      </div>
    </section>
  );
}

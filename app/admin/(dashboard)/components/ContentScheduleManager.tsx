"use client";

import { useState } from "react";
import { Check, ExternalLink, Loader2, Save, Sparkles } from "lucide-react";
import { useOwnerWorkspace } from "@/hooks/useWorkspaceHref";
import { useUnsavedChanges } from "@/hooks/useUnsavedChanges";
import { AdminActionButton, AdminActionLink, AdminPill, AdminSurface } from "@/components/admin/AdminChrome";
import { AdminNotice } from "@/components/admin/AdminNotice";
import { useAdminApi, useAdminMutation } from "@/app/admin/(dashboard)/components/useAdminApi";
import { AdminRefreshButton } from "./shared";
import { getTodayKST } from "@/lib/date";
import { categoryColors } from "@/lib/blog/category-colors";
import {
  getAdminPreviewUrl,
  getBlogPostUrl,
  getCategoryLabel,
  normalizeBlogCategory,
} from "@/lib/blog/category-slugs";

const DAY_LABELS = ["일", "월", "화", "수", "목", "금", "토"] as const;

interface SchedulePostItem {
  slug: string;
  title: string;
  date: string;
  published: boolean;
  category?: string;
}

function ScheduleListSkeleton() {
  return (
    <div role="status" className="mt-4 space-y-5">
      <span className="sr-only">발행 일정을 불러오는 중…</span>
      <div aria-hidden="true" className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="h-4 w-28 rounded bg-[var(--border)] motion-safe:animate-pulse" />
          <div className="h-5 w-10 rounded-md bg-[var(--border)] motion-safe:animate-pulse" />
        </div>
        {[0, 1].map((index) => (
          <div
            key={index}
            className="rounded-2xl border border-slate-200/80 bg-slate-50/70 px-4 py-3.5"
          >
            <div className="h-3.5 w-36 rounded bg-[var(--border)] motion-safe:animate-pulse" />
            <div className="mt-2 h-4 w-3/4 rounded bg-[var(--border)] motion-safe:animate-pulse" />
            <div className="mt-3 flex gap-2">
              <div className="h-11 w-32 rounded-xl bg-[var(--border)] motion-safe:animate-pulse" />
              <div className="h-11 w-24 rounded-xl bg-[var(--border)] motion-safe:animate-pulse" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function PolicySkeleton() {
  return (
    <div role="status" className="mt-4 space-y-3">
      <span className="sr-only">발행 요일 정책을 불러오는 중…</span>
      <div aria-hidden="true" className="grid grid-cols-7 gap-1 sm:inline-grid sm:gap-2 xl:grid xl:gap-1.5">
        {DAY_LABELS.map((label) => (
          <div
            key={label}
            className="h-11 rounded-lg bg-[var(--border)] motion-safe:animate-pulse sm:w-11 xl:h-10 xl:w-auto"
          />
        ))}
      </div>
      <div aria-hidden="true" className="h-3.5 w-40 rounded bg-[var(--border)] motion-safe:animate-pulse" />
    </div>
  );
}

function SchedulePostCard({ post, isPublic }: { post: SchedulePostItem; isPublic: boolean }) {
  const category = normalizeBlogCategory(post.category ?? "");

  return (
    <article
      aria-label={post.title}
      className="rounded-2xl border border-slate-200/90 bg-slate-50/80 px-4 py-3.5 transition-colors hover:border-slate-300/80"
    >
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between md:gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
            <time dateTime={post.date} className="font-semibold tabular-nums text-slate-700">
              {post.date}
            </time>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span className={isPublic ? "font-medium text-emerald-700" : "font-medium text-sky-700"}>
              {isPublic ? "공개 중" : "공개 예정"}
            </span>
            {category && (
              <span
                className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold leading-4 ${categoryColors[category]}`}
              >
                {getCategoryLabel(category)}
              </span>
            )}
          </div>
          <h4 className="mt-1.5 break-keep break-words text-sm font-semibold leading-snug text-slate-900 sm:text-[15px]">
            {post.title}
          </h4>
        </div>

        <div className="flex flex-wrap items-center gap-2 md:shrink-0">
          {category && (
            <AdminActionLink
              tone="dark"
              href={isPublic ? getBlogPostUrl(post.slug, category) : getAdminPreviewUrl(post.slug, category)}
              target="_blank"
              rel="noopener noreferrer"
              className="border-blue-200! bg-blue-50! text-[var(--color-primary-dark)]! hover:bg-blue-100!"
            >
              {isPublic ? "공개 페이지에서 편집" : "미리보기·발행"}
              <span className="sr-only"> (새 창)</span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </AdminActionLink>
          )}
        </div>
      </div>
    </article>
  );
}

export function ContentScheduleManager({
  embedded = false,
  initialPublishDays,
  initialPosts,
  loadingOverride = false,
}: {
  embedded?: boolean;
  initialPublishDays?: number[];
  initialPosts?: SchedulePostItem[];
  loadingOverride?: boolean;
}) {
  const canEditPolicy = useOwnerWorkspace();
  const today = getTodayKST();
  const shouldFetch = !embedded;
  const { data, loading, isValidating: policyValidating, error: policyError, refetch } = useAdminApi<{ publishDays: number[] }>(
    "/api/admin/site-config/schedule",
    shouldFetch,
  );
  const {
    data: postsData,
    loading: postsLoading,
    isValidating: postsValidating,
    error: postsError,
    refetch: refetchPosts,
  } = useAdminApi<SchedulePostItem[]>("/api/admin/blog-posts", shouldFetch);
  const { mutate, loading: saving, error: saveError } = useAdminMutation();
  const [saved, setSaved] = useState(false);
  const [formEdits, setFormEdits] = useState<number[] | null>(null);
  const [savedPublishDays, setSavedPublishDays] = useState<number[] | null>(null);

  const currentPublishDays = embedded ? (savedPublishDays ?? initialPublishDays) : data?.publishDays;
  const days = formEdits ?? currentPublishDays ?? [];
  const hasUnsavedDays =
    formEdits !== null && JSON.stringify(formEdits) !== JSON.stringify(currentPublishDays ?? []);
  useUnsavedChanges(hasUnsavedDays || saving);
  const posts = embedded ? (initialPosts ?? []) : (postsData ?? []);
  const futureScheduledPosts = posts
    .filter((post) => post.published && post.date > today)
    .sort((a, b) => a.date.localeCompare(b.date));
  const publishedTodayPosts = posts
    .filter((post) => post.published && post.date === today)
    .sort((a, b) => a.date.localeCompare(b.date));

  const toggleDay = (day: number) => {
    setSaved(false);
    setFormEdits((prev) => {
      const current = prev ?? currentPublishDays ?? [];
      if (current.includes(day)) {
        if (current.length <= 1) return current;
        return current.filter((value) => value !== day);
      }
      return [...current, day].sort((a, b) => a - b);
    });
  };

  const handleSave = async () => {
    if (!canEditPolicy || saving || policyError || !currentPublishDays || !hasUnsavedDays) return;
    const { error } = await mutate("/api/admin/site-config/schedule", "PUT", { publishDays: days });
    if (!error) {
      setSavedPublishDays(days);
      setFormEdits(null);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
      if (!embedded) {
        refetch();
      }
    }
  };

  const isScheduleLoading = postsLoading || loadingOverride;
  const isPolicyLoading = loading || loadingOverride;

  return (
    <>
      {!embedded && (
        <AdminSurface tone="white" className="mb-4 rounded-2xl p-4 sm:mb-5 sm:p-6">
          <h1 className="text-xl font-bold break-keep text-[var(--foreground)]">발행 일정</h1>
          <p className="mt-1 break-keep text-sm text-[var(--muted)]">
            예약된 글의 공개 일정과 새 글 추천 요일을 관리합니다.
          </p>
        </AdminSurface>
      )}

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <AdminSurface tone="white" className="rounded-2xl p-4 sm:p-6">
          <h2 className="text-lg font-bold text-[var(--foreground)]">일정 현황</h2>
          <p className="mt-1 break-keep text-sm text-[var(--muted)]">
            한국시간(KST) 기준 · 각 글에서 예약일을 변경할 수 있습니다.
          </p>

          {isScheduleLoading ? (
            <ScheduleListSkeleton />
          ) : postsError ? (
            <div className="mt-4">
              <AdminNotice tone="error">
                <div className="flex flex-wrap items-center gap-3">
                  <span>발행 일정을 불러오지 못했습니다.</span>
                  <AdminRefreshButton
                    tone="danger"
                    label="다시 시도"
                    isRefreshing={postsValidating}
                    hasError={Boolean(postsError)}
                    onRefresh={refetchPosts}
                    className="text-xs font-semibold"
                  />
                </div>
              </AdminNotice>
            </div>
          ) : (
            <div className="mt-5 space-y-6">
              <section>
                <div className="mb-3 flex items-center justify-between gap-3">
                  <h3 className="text-sm font-semibold text-[var(--foreground)]">다가오는 예약 발행</h3>
                  <AdminPill tone="sky" className="tabular-nums">
                    {futureScheduledPosts.length}건
                  </AdminPill>
                </div>
                <div className="space-y-3">
                  {futureScheduledPosts.length > 0 ? (
                    futureScheduledPosts.map((post) => (
                      <SchedulePostCard key={post.slug} post={post} isPublic={false} />
                    ))
                  ) : (
                    <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-sm break-keep text-[var(--muted)]">
                      오늘 이후 예약된 글이 없습니다.
                    </div>
                  )}
                </div>
              </section>

              <section className="border-t border-slate-200 pt-5">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <h3 className="text-sm font-semibold text-[var(--foreground)]">오늘 공개</h3>
                  <AdminPill tone="success" className="tabular-nums">
                    {publishedTodayPosts.length}건
                  </AdminPill>
                </div>
                <div className="space-y-3">
                  {publishedTodayPosts.length > 0 ? (
                    publishedTodayPosts.map((post) => (
                      <SchedulePostCard key={post.slug} post={post} isPublic />
                    ))
                  ) : (
                    <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-sm break-keep text-[var(--muted)]">
                      오늘 이미 발행된 글은 없습니다.
                    </div>
                  )}
                </div>
              </section>
            </div>
          )}
        </AdminSurface>

        <AdminSurface tone="white" className="rounded-2xl p-4 sm:p-6">
          <div>
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 shrink-0 text-[var(--color-primary)]" aria-hidden="true" />
              <h2 className="text-lg font-bold text-[var(--foreground)]">
                {embedded ? "발행 정책과 일정" : "발행 요일 정책"}
              </h2>
            </div>
            <p className="mt-1 break-keep text-sm text-[var(--muted)]">
              새 글의 추천 요일입니다. 기존 예약일은 바뀌지 않습니다.
            </p>
          </div>

          {policyError && (
            <div className="mt-4">
              <AdminNotice tone="error">
                <div className="flex flex-wrap items-center gap-3">
                  <span>발행 요일 정책을 불러오지 못했습니다.</span>
                  <AdminRefreshButton
                    tone="danger"
                    label="다시 시도"
                    isRefreshing={policyValidating}
                    hasError={Boolean(policyError)}
                    onRefresh={refetch}
                    className="text-xs font-semibold"
                  />
                </div>
              </AdminNotice>
            </div>
          )}
          {saveError && (
            <div className="mt-4">
              <AdminNotice tone="error">저장 실패: {saveError}</AdminNotice>
            </div>
          )}

          {isPolicyLoading ? (
            <PolicySkeleton />
          ) : (
            <>
              <div
                role="group"
                aria-label="발행 요일 선택"
                aria-describedby="publish-days-summary"
                className="mt-4 grid grid-cols-7 gap-1 sm:inline-grid sm:gap-2 xl:grid xl:gap-1.5"
              >
                {DAY_LABELS.map((label, index) => {
                  const selected = days.includes(index);
                  return (
                    <button
                      key={index}
                      type="button"
                      onClick={() => toggleDay(index)}
                      aria-pressed={selected}
                      disabled={!canEditPolicy || saving || Boolean(policyError) || !currentPublishDays}
                      className={`flex h-11 items-center justify-center rounded-lg border text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:opacity-50 sm:w-11 xl:h-10 xl:w-auto ${
                        selected
                          ? "border-[var(--color-primary)] bg-[var(--color-primary)] text-white"
                          : "border-[var(--border)] bg-[var(--background)] text-[var(--muted)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]"
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              <p id="publish-days-summary" className="mt-3 break-keep text-xs text-[var(--muted)]">
                선택된 요일: {days.length > 0 ? days.map((day) => DAY_LABELS[day]).join(", ") : "없음"} (주{" "}
                {days.length}회)
              </p>

              {canEditPolicy && days.length <= 1 && !policyError && (
                <p className="mt-1.5 break-keep text-xs text-amber-700">
                  최소 1개 이상의 발행 요일을 선택해야 합니다.
                </p>
              )}

              {canEditPolicy && (
                <div className="mt-4 flex flex-col gap-2.5 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between xl:flex-col xl:items-stretch">
                  <p role="status" aria-live="polite" className="break-keep text-xs text-[var(--muted)]">
                    {hasUnsavedDays
                      ? "변경사항이 있습니다. 저장을 눌러 반영하세요."
                      : saved
                        ? "발행 요일 정책을 저장했습니다."
                        : "저장된 정책이 적용 중입니다."}
                  </p>
                  <AdminActionButton
                    tone={hasUnsavedDays ? "primary" : "dark"}
                    type="button"
                    onClick={handleSave}
                    disabled={saving || Boolean(policyError) || !currentPublishDays || !hasUnsavedDays}
                    className="w-full sm:w-auto xl:w-full"
                  >
                    {saving ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : saved ? (
                      <Check className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Save className="h-4 w-4" aria-hidden="true" />
                    )}
                    {saving ? "저장 중..." : saved ? "저장됨" : "저장"}
                  </AdminActionButton>
                </div>
              )}
            </>
          )}
        </AdminSurface>
      </div>
    </>
  );
}

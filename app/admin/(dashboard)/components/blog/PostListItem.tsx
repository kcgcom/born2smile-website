"use client";

import { useState } from "react";
import { BarChart3, Check, ChevronDown, ChevronUp, Copy, MessageCircle, Pencil, Trash2 } from "lucide-react";
import { BASE_URL } from "@/lib/constants";
import type { BlogCategorySlug } from "@/lib/blog/types";
import { categoryColors } from "@/lib/blog/category-colors";
import { getAdminPreviewUrl, getBlogPostUrl, getCategoryLabel } from "@/lib/blog/category-slugs";
import { AdminActionButton } from "@/components/admin/AdminChrome";
import { AdminNotice } from "@/components/admin/AdminNotice";
import type { AdminBlogPost, BlogFeedbackData } from "./blog-helpers";

interface PostListItemProps {
  post: AdminBlogPost;
  compactOnMobile: boolean;
  today: string;
  feedbackData?: BlogFeedbackData | null;
  feedbackLoading: boolean;
  expanded: boolean;
  draftRank: number | null;
  isEditingDate: boolean;
  rescheduling: boolean;
  onToggleExpanded: (slug: string) => void;
  onShowPerformance?: (slug: string) => void;
  onEdit: (post: AdminBlogPost) => void;
  canPublish: boolean;
  onDelete: (slug: string) => void;
  onStartEditingDate: (slug: string) => void;
  onCancelEditingDate: () => void;
  onReschedule: (slug: string, newDate: string) => Promise<string | null>;
}

function InlineRescheduleControl({
  slug,
  title,
  initialDate,
  today,
  onSave,
  onCancel,
}: {
  slug: string;
  title: string;
  initialDate: string;
  today: string;
  onSave: (slug: string, newDate: string) => Promise<string | null>;
  onCancel: () => void;
}) {
  const [dateValue, setDateValue] = useState(initialDate);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async () => {
    if (!dateValue || saving) return;
    setError(null);
    setSaving(true);
    const saveError = await onSave(slug, dateValue);
    setSaving(false);
    if (saveError) setError(saveError);
  };

  return (
    <>
      <input
        type="date"
        value={dateValue}
        min={today}
        disabled={saving}
        aria-label={`${title} 발행일`}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `reschedule-error-${slug}` : undefined}
        onChange={(event) => {
          setError(null);
          setDateValue(event.target.value);
        }}
        onKeyDown={(event) => {
          if (saving || event.nativeEvent.isComposing || event.keyCode === 229) return;
          if (event.key === "Enter") {
            event.preventDefault();
            void handleSave();
          }
          if (event.key === "Escape") onCancel();
        }}
        autoFocus
        className="min-h-11 min-w-0 rounded border border-blue-300 px-2 py-2 text-base focus:outline-none focus:ring-1 focus:ring-blue-400"
      />
      <button
        onClick={() => void handleSave()}
        disabled={saving || !dateValue}
        className="flex min-h-11 items-center gap-1 rounded px-3 py-2 text-sm font-medium text-blue-600 transition-colors hover:bg-blue-50 disabled:opacity-50"
      >
        {saving ? "저장 중..." : "저장"}
      </button>
      <button
        onClick={() => { if (!saving) onCancel(); }}
        disabled={saving}
        className="flex min-h-11 items-center gap-1 rounded px-3 py-2 text-sm text-[var(--muted)] transition-colors hover:bg-[var(--surface)]"
      >
        취소
      </button>
      {error && (
        <div id={`reschedule-error-${slug}`} className="w-full">
          <AdminNotice tone="error">발행일 변경 실패: {error}</AdminNotice>
        </div>
      )}
    </>
  );
}

export function PostListItem({
  post,
  compactOnMobile,
  today,
  feedbackData,
  feedbackLoading,
  expanded,
  draftRank,
  isEditingDate,
  rescheduling,
  onToggleExpanded,
  onShowPerformance,
  onEdit,
  canPublish,
  onDelete,
  onStartEditingDate,
  onCancelEditingDate,
  onReschedule,
}: PostListItemProps) {
  const isPublished = post.published && post.date <= today;
  const publicUrl = new URL(getBlogPostUrl(post.slug, post.category), BASE_URL).href;
  const [copyStatus, setCopyStatus] = useState<"copied" | "failed" | null>(null);

  const copyPublicUrl = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopyStatus("copied");
    } catch {
      setCopyStatus("failed");
    }
  };
  const responseCounts = feedbackData?.feedback[post.slug];
  const dDay = post.published && post.date > today
    ? Math.ceil((new Date(post.date).getTime() - new Date(today).getTime()) / 86400000)
    : null;
  const categoryColor = categoryColors[post.category as BlogCategorySlug] ?? "bg-[var(--background)] text-[var(--muted)]";

  const isDraft = !post.published;
  const isScheduled = post.published && post.date > today;
  const statusLabel = isDraft ? "초안" : isPublished ? "발행" : "예약";
  const statusClass = isDraft
    ? "bg-slate-100 text-slate-700"
    : isPublished
      ? "bg-green-100 text-green-700"
      : "bg-sky-100 text-sky-700";

  return (
    <li
      className={`flex flex-col gap-2 rounded-lg border border-[var(--border)] bg-[var(--background)] px-4 py-3 text-sm${isDraft ? " border-l-4 border-l-slate-300" : dDay !== null ? " border-l-4 border-l-blue-400" : ""}`}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`shrink-0 rounded px-2 py-0.5 text-xs font-medium ${categoryColor}`}>
              {getCategoryLabel(post.category)}
            </span>
            {!compactOnMobile && (
              <span className={`shrink-0 rounded px-2 py-0.5 text-xs font-semibold ${statusClass}`}>
                {statusLabel}
              </span>
            )}
            {draftRank !== null && (
              <span className="rounded bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700">
                추천 #{draftRank}
              </span>
            )}
          </div>
          {isDraft || isScheduled ? (
            <a
              href={getAdminPreviewUrl(post.slug, post.category)}
              target="_blank"
              rel="noopener"
              className="mt-1 flex min-h-11 items-center py-1 break-keep break-words font-medium leading-6 text-[var(--foreground)] hover:text-[var(--color-primary)] hover:underline sm:mt-2 sm:block sm:min-h-0 sm:py-0"
              title={isDraft ? "초안 미리보기" : "예약 글 미리보기"}
            >
              {post.title}
            </a>
          ) : (
            <a
              href={getBlogPostUrl(post.slug, post.category)}
              target="_blank"
              rel="noopener"
              className="mt-1 flex min-h-11 items-center py-1 break-keep break-words font-medium leading-6 text-[var(--foreground)] hover:text-[var(--color-primary)] hover:underline sm:mt-2 sm:block sm:min-h-0 sm:py-0"
            >
              {post.title}
            </a>
          )}
          <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-[var(--muted)]">
            <span>{isDraft ? "미정" : post.date}</span>
            {dDay !== null && <span className="font-medium text-blue-700">D-{dDay}</span>}
            {isPublished && (
              <span className="flex items-center gap-1 whitespace-nowrap">
                <MessageCircle size={14} aria-hidden="true" />
                {feedbackLoading ? "응답 조회 중…" : !feedbackData ? "피드백 조회 불가" : `해결 ${responseCounts?.solved ?? 0} · 미해결 ${responseCounts?.unresolved ?? 0}`}
              </span>
            )}
          </div>
        </div>
        <div className={`flex shrink-0 flex-wrap items-start gap-2 border-t border-slate-200 pt-2 sm:justify-end sm:border-0 sm:pt-0${compactOnMobile ? " max-sm:gap-1" : ""}`}>
          {isPublished && (
            <div className={`flex max-w-full flex-col ${compactOnMobile ? "w-22 sm:w-36" : "w-36"}`}>
              <AdminActionButton
                type="button"
                tone="dark"
                onClick={copyPublicUrl}
                title={copyStatus === "copied" ? publicUrl : undefined}
                aria-label={compactOnMobile && copyStatus !== "copied" ? "환자용 링크 복사" : undefined}
                className={`h-11 w-full whitespace-nowrap px-2.5 text-sm${compactOnMobile ? " max-sm:px-2 max-sm:text-xs" : ""}`}
              >
                {copyStatus === "copied" ? (
                  <><Check size={14} aria-hidden="true" />복사 완료!</>
                ) : (
                  <>
                    <Copy size={14} aria-hidden="true" />
                    {compactOnMobile ? (
                      <>
                        <span className="sm:hidden">링크 복사</span>
                        <span className="hidden sm:inline">환자용 링크 복사</span>
                      </>
                    ) : "환자용 링크 복사"}
                  </>
                )}
              </AdminActionButton>
              <span role="status" className="sr-only">
                {copyStatus === "copied" && "환자용 링크를 복사했습니다."}
              </span>
            </div>
          )}
          {onShowPerformance && (
            <button
              type="button"
              onClick={() => onShowPerformance(post.slug)}
              aria-label={`${post.title} 성과 보기`}
              className="flex min-h-11 items-center gap-1 rounded px-2 py-1 text-sm text-blue-700 hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-blue-700"
            >
              <BarChart3 size={14} aria-hidden="true" />
              성과
            </button>
          )}
          {!expanded && (
            <button
              onClick={() => onEdit(post)}
              className="flex min-h-11 items-center gap-1 rounded px-3 py-2 text-sm text-[var(--muted)] transition-colors hover:bg-blue-50 hover:text-[var(--color-primary)]"
              aria-label={`${post.title} ${isDraft && canPublish ? "검토·발행" : "수정"}`}
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              {isDraft && canPublish ? "검토·발행" : "수정"}
            </button>
          )}
          <button
            onClick={() => onToggleExpanded(post.slug)}
            aria-expanded={expanded}
            className="flex min-h-11 items-center gap-1 rounded px-3 py-2 text-sm text-[var(--muted)] transition-colors hover:bg-[var(--surface)]"
          >
            {expanded ? <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" /> : <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />}
            {expanded ? "접기" : "상세"}
          </button>
        </div>
      </div>

      {isPublished && copyStatus === "failed" && (
        <div className="text-xs">
          <p role="alert">복사하지 못했습니다. 이 주소를 직접 복사해 주세요.</p>
          <input aria-label="환자용 공개 주소" readOnly value={publicUrl} onFocus={(event) => event.target.select()} className="mt-1 min-h-11 w-full rounded border border-[var(--border)] px-2" />
        </div>
      )}

      {expanded && (
        <div className="rounded-xl border border-slate-200 bg-white/80 px-3 py-3">
          <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--muted)]">
            <span className="break-all">슬러그: {post.slug}</span>
            <span>읽기 시간: {post.readTime}</span>
            {post.dateModified && <span>수정일: {post.dateModified}</span>}
          </div>
          <p className="mt-3 text-sm text-[var(--foreground)]">{post.subtitle}</p>
          <p className="mt-2 text-xs leading-5 text-[var(--muted)]">{post.excerpt}</p>
          {post.tags.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {post.tags.map((tag) => (
                <span key={`${post.slug}-${tag}`} className="rounded-full bg-slate-100 px-2 py-1 text-[11px] text-slate-600">
                  {tag}
                </span>
              ))}
            </div>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {isEditingDate ? (
              <InlineRescheduleControl
                slug={post.slug}
                title={post.title}
                initialDate={post.date}
                today={today}
                onSave={onReschedule}
                onCancel={onCancelEditingDate}
              />
            ) : (
              <>
                {canPublish && dDay !== null && (
                  <button
                    onClick={() => onStartEditingDate(post.slug)}
                    disabled={rescheduling}
                    className="min-h-11 rounded px-3 py-2 text-sm text-blue-600 transition-colors hover:bg-blue-50 disabled:opacity-50"
                  >
                    발행일 변경
                  </button>
                )}
                <button
                  onClick={() => onEdit(post)}
                  className="flex min-h-11 items-center gap-1 rounded px-3 py-2 text-sm text-[var(--muted)] transition-colors hover:bg-blue-50 hover:text-[var(--color-primary)]"
                  aria-label={`${post.title} ${isDraft && canPublish ? "검토·발행" : "수정"}`}
                >
                  <Pencil className="h-3.5 w-3.5" />
                  {isDraft && canPublish ? "검토·발행" : "수정"}
                </button>
                {canPublish && (
                  <button
                    onClick={() => onDelete(post.slug)}
                    className="flex min-h-11 items-center gap-1 rounded px-3 py-2 text-sm text-[var(--muted)] transition-colors hover:bg-red-50 hover:text-red-600"
                    aria-label={`${post.title} 삭제`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    삭제
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </li>
  );
}

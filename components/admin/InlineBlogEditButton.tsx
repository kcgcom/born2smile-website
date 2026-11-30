"use client";

import { useRef, useState, useCallback, useEffect } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Calendar, Eye, Pencil, RotateCcw, Save, X } from "lucide-react";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { AdminActionButton, AdminPill, AdminSurface } from "@/components/admin/AdminChrome";
import { AdminNotice } from "@/components/admin/AdminNotice";
import { getAccessToken } from "@/lib/supabase";
import { usePublishPopup } from "@/hooks/usePublishPopup";
import { useBlogEditContext } from "@/components/blog/BlogEditProvider";
import { ALL_CATEGORY_SLUGS, BLOG_CATEGORY_LABELS } from "@/lib/blog/category-slugs";
import { BLOG_TAGS } from "@/lib/blog/types";
import type { BlogCategorySlug } from "@/lib/blog";
import { PublishPopup } from "./PublishPopup";
import { InlineEditToolbarShell, InlineMetaSectionHeader } from "./InlineEditToolbarShell";

interface PostMeta {
  slug: string;
  title: string;
  subtitle: string;
  excerpt: string;
  category: BlogCategorySlug;
  tags: string[];
  date: string;
  published?: boolean;
  publicUrl?: string;
}

interface EditableBlogMeta {
  title: string;
  subtitle: string;
  excerpt: string;
  category: BlogCategorySlug;
  tags: string[];
  date: string;
}

const INPUT_CLASS =
  "w-full rounded-xl border border-slate-200 bg-slate-50/40 px-3 py-2.5 text-sm text-slate-900 focus:border-[var(--color-primary)] focus:outline-none";

function toEditableMeta(post: PostMeta): EditableBlogMeta {
  return {
    title: post.title,
    subtitle: post.subtitle,
    excerpt: post.excerpt,
    category: post.category,
    tags: post.tags,
    date: post.date,
  };
}

export function InlineBlogEditButton({ post }: { post: PostMeta }) {
  const isAdmin = useAdminAuth();
  const router = useRouter();
  const { isEditMode, enter, exit, getBlocksForSave, beginSave, endSave, isSaving, editLoading, editError } = useBlogEditContext();
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshNotice, setRefreshNotice] = useState<string | null>(null);

  const [meta, setMeta] = useState<EditableBlogMeta>(() => toEditableMeta(post));
  const [publishedDate, setPublishedDate] = useState<string | null>(null);
  const [metaCollapsed, setMetaCollapsed] = useState(true);

  const inflightRef = useRef(false);
  const { slug } = post;
  const popup = usePublishPopup({
    onPublished: (_slug, nextDate) => {
      setPublishedDate(nextDate);
      setRefreshNotice(nextDate ? `발행 처리 완료 (${nextDate})` : "발행 처리 완료");
      router.refresh();
    },
  });

  const patchMeta = (patch: Partial<EditableBlogMeta>) =>
    setMeta((prev) => ({ ...prev, ...patch }));

  const normalizeTags = (value: string[]) => [...value].sort().join("|");
  const hasMetaChanges =
    meta.title !== post.title
    || meta.subtitle !== post.subtitle
    || meta.excerpt !== post.excerpt
    || meta.category !== post.category
    || meta.date !== post.date
    || normalizeTags(meta.tags) !== normalizeTags(post.tags);

  const toolbarStatus = isEditMode
    ? hasMetaChanges
      ? { label: "메타 변경사항 있음", tone: "amber" as const }
      : { label: "편집 중", tone: "sky" as const }
    : { label: "읽기 모드", tone: "slate" as const };

  useEffect(() => {
    document.documentElement.dataset.blogEditMode = isEditMode ? "1" : "0";
    window.dispatchEvent(
      new CustomEvent("born2smile:blog-edit-mode", {
        detail: { active: isEditMode },
      }),
    );
  }, [isEditMode]);

  useEffect(() => {
    return () => {
      delete document.documentElement.dataset.blogEditMode;
      window.dispatchEvent(
        new CustomEvent("born2smile:blog-edit-mode", {
          detail: { active: false },
        }),
      );
    };
  }, []);

  const handleResetMeta = () => {
    setMeta(toEditableMeta(post));
    setSaveError(null);
  };

  const handleExit = () => {
    handleResetMeta();
    exit();
  };

  const handleRefresh = useCallback(async () => {
    if (refreshing) return;
    setRefreshing(true);
    setRefreshNotice(null);
    try {
      const token = await getAccessToken();
      const res = await fetch("/api/admin/revalidate", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ slug }),
      });
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(json.message ?? "새로고침에 실패했어요");
      }
      setRefreshNotice("공개 페이지 캐시를 새로고침했습니다.");
      router.refresh();
    } catch (err) {
      setRefreshNotice(err instanceof Error ? err.message : "새로고침에 실패했어요");
    } finally {
      setRefreshing(false);
    }
  }, [refreshing, router, slug]);

  const handleSave = async (e?: React.FormEvent | React.MouseEvent) => {
    e?.preventDefault();
    if (inflightRef.current || !beginSave()) return;
    inflightRef.current = true;
    setSaving(true);
    setSaveError(null);
    try {
      const { blogPostUpdateSchema } = await import("@/lib/blog-validation");
      const parsed = blogPostUpdateSchema.safeParse({
        title: meta.title.trim(),
        subtitle: meta.subtitle.trim(),
        excerpt: meta.excerpt.trim(),
        category: meta.category,
        tags: meta.tags,
        date: meta.date,
        blocks: getBlocksForSave(),
      });
      if (!parsed.success) throw new Error(parsed.error.issues[0].message);
      const token = await getAccessToken();
      const res = await fetch(`/api/admin/blog-posts/${slug}`, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(parsed.data),
      });
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(json.message ?? "저장에 실패했어요");
      }
      exit();
      router.refresh();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "저장에 실패했어요");
    } finally {
      setSaving(false);
      inflightRef.current = false;
      endSave();
    }
  };

  if (!isAdmin) return null;

  return (
    <>
      <InlineEditToolbarShell
        title="블로그 편집 도구"
        pillLabel="관리자"
        pillDesktopLabel="관리자 전용"
        topClass={post.published === false ? "top-0" : "top-[76px]"}
        maxWidthClass="max-w-7xl"
        status={toolbarStatus}
        resizeKey={`${isEditMode}-${hasMetaChanges}-${Boolean(saveError)}`}
        actions={
          isEditMode ? (
            <>
              <AdminActionButton
                type="button"
                onClick={handleSave}
                disabled={saving || isSaving}
                tone="primary"
                className="rounded-full px-4"
              >
                <Save size={14} />
                {saving ? "저장 중..." : "저장"}
              </AdminActionButton>
              <AdminActionButton
                type="button"
                onClick={handleExit}
                disabled={saving || isSaving}
                tone="ghost"
                className="rounded-full bg-white/10 px-4 text-white hover:bg-white/15"
              >
                <X size={14} />
                편집 종료
              </AdminActionButton>
            </>
          ) : (
            <>
              <AdminActionButton
                type="button"
                onClick={handleRefresh}
                disabled={refreshing}
                tone="ghost"
                className="rounded-full border-white/12 bg-white/6 px-4 text-slate-100"
              >
                <RotateCcw size={14} aria-hidden="true" className={refreshing ? "animate-spin" : undefined} />
                <span className="hidden sm:inline">{refreshing ? "새로고침 중..." : "새로고침"}</span>
              </AdminActionButton>
              {post.published === false && !publishedDate && (
                <AdminActionButton
                  type="button"
                  onClick={() => popup.open(slug)}
                  disabled={popup.publishing}
                  tone="primary"
                  className="rounded-full px-4"
                >
                  <Calendar size={14} />
                  발행
                </AdminActionButton>
              )}
              <AdminActionButton
                type="button"
                onClick={enter}
                disabled={editLoading}
                tone="primary"
                className="rounded-full px-4"
              >
                <Pencil size={14} />
                {editLoading ? "원문 불러오는 중…" : "편집 모드"}
              </AdminActionButton>
            </>
          )
        }
        belowBar={
          <>
            {post.published === false && (
              <div className="flex items-center gap-2 border-t border-amber-400/20 bg-amber-500/10 px-4 py-2 text-xs font-medium text-amber-200">
                <Eye size={13} aria-hidden="true" />
                <span>초안 미리보기 — 발행 전 내용입니다</span>
                {post.publicUrl && (
                  <a
                    href={post.publicUrl}
                    target="_blank"
                    rel="noopener"
                    className="ml-auto flex items-center gap-1 text-amber-300 underline hover:no-underline"
                  >
                    공개 페이지 <ArrowUpRight size={11} />
                  </a>
                )}
              </div>
            )}
            {saveError && (
              <p role="alert" className="border-t border-red-300/30 bg-red-950 px-4 py-3 text-sm text-red-100">
                {saveError}
              </p>
            )}
          </>
        }
      />

      {editError && (
        <div className="mx-auto max-w-4xl px-4">
          <AdminNotice tone="error">{editError}</AdminNotice>
        </div>
      )}

      {isEditMode && (
        <div className="border-b border-slate-200 bg-slate-50/90 px-4 py-6 md:py-8">
          <div className="mx-auto max-w-4xl">
            <AdminSurface tone="white" className="mb-5 rounded-2xl px-4 py-4 md:px-6">
              <InlineMetaSectionHeader
                title="포스트 메타 편집"
                subtitle={`slug · ${slug}`}
                badge={
                  <AdminPill tone={hasMetaChanges ? "warning" : "white"} className="w-fit text-xs">
                    {hasMetaChanges ? "저장 전 변경사항" : "저장된 상태"}
                  </AdminPill>
                }
                collapsed={metaCollapsed}
                onToggleCollapsed={() => setMetaCollapsed((prev) => !prev)}
                onReset={handleResetMeta}
                resetLabel="메타 되돌리기"
                resetDisabled={!hasMetaChanges || saving}
                toggleDisabled={saving}
              />
              <p className="mt-1 text-sm leading-relaxed text-slate-500">
                제목, 요약, 카테고리, 날짜와 태그를 빠르게 점검하세요.
              </p>
              {hasMetaChanges && (
                <div className="mt-3">
                  <AdminNotice tone="warning">아직 저장되지 않은 메타 변경사항이 있습니다.</AdminNotice>
                </div>
              )}
              {refreshNotice && (
                <div className="mt-3">
                  <AdminNotice tone="info">{refreshNotice}</AdminNotice>
                </div>
              )}
            </AdminSurface>

            {!metaCollapsed && (
              <AdminSurface tone="white" className="rounded-2xl p-4 md:p-6">
                <form onSubmit={handleSave}>
                  <fieldset disabled={saving || isSaving} className="space-y-4">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div className="sm:col-span-2">
                        <label className="mb-1.5 block text-sm font-semibold text-slate-700">제목</label>
                        <input
                          type="text"
                          value={meta.title}
                          onChange={(e) => patchMeta({ title: e.target.value })}
                          className={`${INPUT_CLASS} font-bold`}
                          required
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="mb-1.5 block text-sm font-semibold text-slate-700">부제</label>
                        <input
                          type="text"
                          value={meta.subtitle}
                          onChange={(e) => patchMeta({ subtitle: e.target.value })}
                          className={INPUT_CLASS}
                          required
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="mb-1.5 block text-sm font-semibold text-slate-700">요약</label>
                        <textarea
                          value={meta.excerpt}
                          onChange={(e) => patchMeta({ excerpt: e.target.value })}
                          rows={5}
                          className={`${INPUT_CLASS} resize-none leading-relaxed`}
                          required
                        />
                      </div>

                      <div>
                        <label className="mb-1.5 block text-sm font-semibold text-slate-700">카테고리</label>
                        <select
                          value={meta.category}
                          onChange={(e) => patchMeta({ category: e.target.value as BlogCategorySlug })}
                          className={INPUT_CLASS}
                        >
                          {ALL_CATEGORY_SLUGS.map((s) => (
                            <option key={s} value={s}>
                              {BLOG_CATEGORY_LABELS[s]}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="mb-1.5 block text-sm font-semibold text-slate-700">날짜</label>
                        <input
                          type="date"
                          value={meta.date}
                          onChange={(e) => patchMeta({ date: e.target.value })}
                          className={INPUT_CLASS}
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="mb-2 block text-sm font-semibold text-slate-700">태그</label>
                        <div className="flex flex-wrap gap-3 rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-3">
                          {BLOG_TAGS.map((tag) => (
                            <label key={tag} className="flex cursor-pointer items-center gap-1.5 text-sm text-slate-600">
                              <input
                                type="checkbox"
                                checked={meta.tags.includes(tag)}
                                onChange={(e) =>
                                  patchMeta({
                                    tags: e.target.checked
                                      ? [...meta.tags, tag]
                                      : meta.tags.filter((t) => t !== tag),
                                  })
                                }
                                className="rounded"
                              />
                              {tag}
                            </label>
                          ))}
                        </div>
                      </div>
                    </div>
                  </fieldset>
                </form>
              </AdminSurface>
            )}
          </div>
        </div>
      )}

      {popup.publishingSlug && (
        <PublishPopup
          publishDate={popup.publishDate}
          publishMode={popup.publishMode}
          scheduledDate={popup.scheduledDate}
          publishing={popup.publishing}
          today={popup.today}
          error={popup.error}
          onModeChange={popup.setPublishMode}
          onDateChange={popup.setPublishDate}
          onConfirm={popup.confirm}
          onClose={popup.close}
        />
      )}
    </>
  );
}

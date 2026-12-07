"use client";

import { useState, useEffect } from "react";
import { Pencil, Calendar, Check, FileEdit } from "lucide-react";
import { useAdminAuthState } from "./AdminAuthProvider";
import { AdminActionButton, AdminActionLink, AdminPill, AdminSurface } from "@/components/admin/AdminChrome";
import { usePublishPopup } from "@/hooks/usePublishPopup";
import { PublishPopup } from "./PublishPopup";

interface AdminDraftBarProps {
  slug: string;
}

/**
 * 초안 포스트 전용 하단 플로팅 액션 바.
 * 관리자 + draft 포스트일 때만 표시.
 * 수정 링크 + 발행 예약 팝업을 제공.
 */
export function AdminDraftBar({ slug }: AdminDraftBarProps) {
  const isAdmin = useAdminAuthState().access?.isOwner === true;
  const [isDraft, setIsDraft] = useState<boolean | null>(null);
  const [publishedDate, setPublishedDate] = useState<string | null>(null);

  const popup = usePublishPopup({
    onPublished: (_slug, date) => {
      setPublishedDate(date);
      setIsDraft(false);
    },
  });

  // Check if post is draft
  useEffect(() => {
    if (!isAdmin) return;
    (async () => {
      try {
        const { adminFetchJson } = await import("@/lib/admin-fetch");
        const post = await adminFetchJson<{ published?: boolean }>(`/api/admin/blog-posts/${slug}`);
        setIsDraft(post.published === false);
      } catch {
        // silently ignore — bar simply won't appear
      }
    })();
  }, [isAdmin, slug]);

  if (!isAdmin) return null;

  // 발행 완료 후 확인 메시지
  if (publishedDate) {
    return (
      <div className="fixed right-0 bottom-16 left-0 z-50 px-3 py-3 md:px-4 md:bottom-4">
        <AdminSurface
          tone="success"
          className="mx-auto flex max-w-5xl items-center justify-center gap-2 rounded-[1.25rem] px-4 py-3 text-sm font-semibold"
        >
          <Check size={16} />
          발행 예약됨 ({publishedDate})
        </AdminSurface>
      </div>
    );
  }

  if (isDraft !== true) return null;

  return (
    <>
      {/* 플로팅 바 */}
      <div className="fixed right-0 bottom-16 left-0 z-50 px-3 py-3 md:px-4 md:bottom-4">
        <AdminSurface
          tone="dark"
          className="mx-auto flex max-w-5xl flex-col items-stretch justify-between gap-3 rounded-2xl px-4 py-3 sm:flex-row sm:items-center"
        >
          <div className="flex min-w-0 items-center gap-2">
            <AdminPill tone="slate" className="gap-1.5 py-1">
              <FileEdit size={14} className="text-slate-300" aria-hidden="true" />
              초안 · 비공개
            </AdminPill>
          </div>

          <div className="grid shrink-0 grid-cols-2 gap-2 sm:flex sm:items-center">
            <AdminActionLink
              href={`/admin/content/posts/${slug}`}
              tone="ghost"
              className="min-h-11"
            >
              <Pencil size={14} aria-hidden="true" />
              수정
            </AdminActionLink>
            <AdminActionButton
              onClick={() => popup.open(slug)}
              tone="primary"
              className="min-h-11"
            >
              <Calendar size={14} aria-hidden="true" />
              발행
            </AdminActionButton>
          </div>
        </AdminSurface>
      </div>

      {/* 발행 팝업 */}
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

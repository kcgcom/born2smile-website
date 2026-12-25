"use client";

import { useOwnerWorkspace, useWorkspaceHref } from "@/hooks/useWorkspaceHref";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { mutate as refreshCache } from "swr";
import { ADMIN_HOME } from "@/lib/admin-access";
import { AdminActionButton, AdminActionLink, AdminSurface } from "@/components/admin/AdminChrome";
import { AdminNotice } from "@/components/admin/AdminNotice";
import { renderBlocks } from "@/components/blog/BlogPostRenderer";
import { getAdminPreviewUrl, getBlogPostUrl, normalizeBlogCategory } from "@/lib/blog/category-slugs";
import { getTodayKST } from "@/lib/date";
import type { RevisionContent } from "@/lib/content-revisions";
import type { ContentPlannerItem } from "@/lib/content-planner";
import { diffBlocks, getMetadataDiffs } from "@/lib/revision-diff";
import { useAdminApi, useAdminMutation } from "../useAdminApi";
import { AdminErrorState } from "../AdminErrorState";
import { AdminLoadingSkeleton } from "../AdminLoadingSkeleton";
import { revisionHref, revisionReturnHref, workResult } from "../planner/work-inbox";
import { PUBLICATION_REVIEW_ENDPOINT, type ReviewQueue } from "./PublicationReviewQueue";
import { RevisionDiffView } from "./RevisionDiffView";

interface Proposal {
  id: string; slug: string; base_revision: string; original: RevisionContent; candidate: RevisionContent;
  reason: string; status: "draft" | "applied" | "superseded" | "discarded"; created_at: string;
}

export function RevisionReviewScreen({ id, returnTo }: { id: string; returnTo?: string }) {
  const router = useRouter();
  const workspaceHref = useWorkspaceHref();
  const canApply = useOwnerWorkspace();
  const proposal = useAdminApi<Proposal>(`/api/admin/content-revisions/${encodeURIComponent(id)}`);
  const source = useAdminApi<{ revision: string; published: boolean; date: string }>(proposal.data ? `/api/admin/blog-posts/${encodeURIComponent(proposal.data.slug)}/source` : "", Boolean(proposal.data));
  const publicationReview = useAdminApi<ReviewQueue>(PUBLICATION_REVIEW_ENDPOINT, canApply);
  const plannerTasks = useAdminApi<ContentPlannerItem[]>("/api/admin/content-planner", canApply);
  const { mutate, loading: applying, error } = useAdminMutation<{ cacheRefreshPending?: boolean }>();
  const { mutate: mutateDiscard, loading: discarding, error: discardError } = useAdminMutation();
  const { mutate: mutateTask, loading: completingTask, error: taskCompleteError } = useAdminMutation<ContentPlannerItem>();
  const { mutate: mutateCacheRevalidate } = useAdminMutation();
  const [view, setView] = useState<"diff" | "original" | "candidate">("diff");
  const [confirmed, setConfirmed] = useState(false);
  const [applied, setApplied] = useState(false);
  const [discarded, setDiscarded] = useState(false);
  const [taskCompleted, setTaskCompleted] = useState(false);
  const [cachePending, setCachePending] = useState(false);
  const [retryingCache, setRetryingCache] = useState(false);
  const [cacheRetryError, setCacheRetryError] = useState<string | null>(null);
  const [cacheRetriedOk, setCacheRetriedOk] = useState(false);
  if (proposal.loading) return <AdminLoadingSkeleton variant="full" />;
  if (proposal.error || !proposal.data) return <AdminErrorState message={proposal.error ?? "수정안을 찾을 수 없습니다."} onRetry={proposal.refetch} />;
  const item = proposal.data;
  const done = applied || item.status === "applied";
  const isSuperseded = item.status === "superseded";
  const isDiscarded = discarded || item.status === "discarded";
  const closed = done || isSuperseded || isDiscarded;
  const conflict = Boolean(source.data && source.data.revision !== item.base_revision);
  const metadataChangeCount = getMetadataDiffs(item.original, item.candidate).length;
  const blockChangeCount = diffBlocks(item.original.blocks, item.candidate.blocks).filter(entry => entry.kind !== "unchanged").length;
  const totalChanges = metadataChangeCount + blockChangeCount;
  const preview = view === "original" ? item.original : item.candidate;
  const remainingRevisions = (publicationReview.data?.revisions ?? []).filter(rev => rev.id !== id);
  const nextRevision = remainingRevisions[0] ?? null;
  const linkedTask = (plannerTasks.data ?? []).find(task => {
    if (task.status === "published" || task.status === "dismissed") return false;
    const res = workResult(task);
    return res.revisionId === id || (task.status === "review" && res.postSlug === item.slug);
  }) ?? null;
  const apply = async () => {
    if (!confirmed || conflict || !source.data || closed || applying || discarding) return;
    const result = await mutate(`/api/admin/content-revisions/${id}/apply`, "POST", { confirm: true });
    if (result.error) { source.refetch(); return; }
    setApplied(true);
    setCachePending(Boolean(result.data?.cacheRefreshPending));
    void refreshCache("/api/admin/blog-posts").catch(() => {});
    void refreshCache("/api/admin/publication-review").catch(() => {});
    void refreshCache(`/api/admin/blog-posts/${item.slug}`).catch(() => {});
    if (!result.data?.cacheRefreshPending && !linkedTask) {
      router.push(workspaceHref(revisionReturnHref(returnTo)));
      return;
    }
    proposal.refetch();
    source.refetch();
    if (canApply) publicationReview.refetch();
  };
  const completeLinkedTask = async () => {
    if (!linkedTask || completingTask || taskCompleted) return;
    const result = await mutateTask(`/api/admin/content-planner/${encodeURIComponent(linkedTask.id)}`, "PUT", {
      status: "published",
      baseUpdatedAt: linkedTask.updatedAt,
    });
    if (!result.error) {
      setTaskCompleted(true);
      plannerTasks.refetch();
      if (!cachePending) {
        router.push(workspaceHref(revisionReturnHref(returnTo)));
      }
    }
  };
  const discard = async () => {
    if (closed || applying || discarding) return;
    const result = await mutateDiscard(`/api/admin/content-revisions/${id}/discard`, "POST");
    if (result.error) { proposal.refetch(); return; }
    setDiscarded(true);
    void refreshCache("/api/admin/publication-review").catch(() => {});
    void refreshCache(`/api/admin/content-revisions?slug=${encodeURIComponent(item.slug)}`).catch(() => {});
    if (!linkedTask) {
      router.push(workspaceHref(revisionReturnHref(returnTo)));
      return;
    }
    proposal.refetch();
  };
  const retryCacheRefresh = async () => {
    if (retryingCache) return;
    setRetryingCache(true);
    setCacheRetryError(null);
    try {
      const result = await mutateCacheRevalidate("/api/admin/revalidate", "POST", { target: "blog", slug: item.slug });
      if (result.error) {
        setCacheRetryError(result.error);
        return;
      }
      setCachePending(false);
      setCacheRetriedOk(true);
    } finally {
      setRetryingCache(false);
    }
  };
  const editCategory = normalizeBlogCategory(item.original.category);
  const isSourcePublic = Boolean(source.data?.published && source.data.date <= getTodayKST());
  const originalEditHref = editCategory
    ? (isSourcePublic ? getBlogPostUrl(item.slug, editCategory) : getAdminPreviewUrl(item.slug, editCategory))
    : workspaceHref(`/admin/content/posts?q=${encodeURIComponent(item.slug)}`);
  return <div className="space-y-5">
    <AdminSurface tone="white" className="rounded-2xl p-5">
      <h1 className="text-xl font-bold">콘텐츠 수정안 검토</h1>
      <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">{item.reason}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <AdminActionLink tone="dark" href={originalEditHref}>원본 글 편집</AdminActionLink>
        {canApply
          ? <AdminActionLink tone="dark" href={revisionReturnHref(returnTo)}>{returnTo?.startsWith(ADMIN_HOME.content) ? "작업 목록으로 돌아가기" : "수정·발행 검토 목록"}</AdminActionLink>
          : <AdminActionLink tone="dark" href={workspaceHref("/admin/content/posts")}>포스트 목록</AdminActionLink>}
      </div>
    </AdminSurface>
    {done ? (
      <div className="space-y-3">
        <AdminNotice tone="success">수정안을 반영했습니다.</AdminNotice>
        {canApply && (linkedTask || nextRevision || taskCompleted) && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-3">
            {linkedTask && !taskCompleted && (
              <AdminActionButton tone="primary" disabled={completingTask} onClick={completeLinkedTask}>
                {completingTask ? "완료 처리 중…" : "연결된 작업도 완료 처리"}
              </AdminActionButton>
            )}
            {taskCompleted && <span className="text-xs font-semibold text-emerald-700">연결된 작업을 완료 처리했습니다.</span>}
            {nextRevision && (
              <AdminActionLink
                tone="dark"
                href={revisionHref(workspaceHref(`/admin/content/revisions/${encodeURIComponent(nextRevision.id)}`), returnTo)}
              >
                다음 수정안 검토 ({remainingRevisions.length}건 남음) →
              </AdminActionLink>
            )}
          </div>
        )}
        {taskCompleteError && <AdminNotice tone="error">작업 완료 처리 실패: {taskCompleteError}</AdminNotice>}
        {cachePending && canApply && (
          <div
            role="alert"
            className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[13px] leading-5 text-amber-950 sm:px-4 sm:text-sm"
          >
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-start gap-2 sm:items-center">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 sm:mt-0" aria-hidden="true" />
                <p className="min-w-0 break-keep font-medium">
                  {cacheRetryError
                    ? `수정안은 반영됐지만 공개 캐시 재갱신에 실패했습니다: ${cacheRetryError}`
                    : "수정안은 반영됐지만 공개 캐시 갱신이 지연되고 있습니다. 다시 반영할 필요는 없으며 공개 캐시를 다시 갱신해 주세요."}
                </p>
              </div>
              <button
                type="button"
                disabled={retryingCache}
                onClick={retryCacheRefresh}
                className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-amber-300 bg-white px-3 text-xs font-semibold text-amber-950 shadow-2xs transition-colors hover:bg-amber-100/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700 disabled:opacity-60 sm:min-h-8"
              >
                <RefreshCw className={`h-3.5 w-3.5 shrink-0 ${retryingCache ? "animate-spin motion-reduce:animate-none" : ""}`} aria-hidden="true" />
                {retryingCache ? "공개 캐시 갱신 중…" : "공개 캐시 다시 갱신"}
              </button>
            </div>
          </div>
        )}
        {cacheRetriedOk && <AdminNotice tone="success">공개 캐시를 갱신했습니다.</AdminNotice>}
      </div>
    )
      : isSuperseded ? <AdminNotice tone="warning">더 최신 수정안이 제출되었거나 원본 글이 반영되어 대체된 수정안입니다.</AdminNotice>
        : isDiscarded ? <AdminNotice tone="warning">폐기된 수정안입니다. 검토 대기 목록에서 제외되었습니다.</AdminNotice>
          : conflict ? <AdminNotice tone="warning">원본이 변경됐습니다. 최신 원본을 바탕으로 수정안을 다시 작성해 주세요.</AdminNotice>
            : source.error ? <AdminErrorState message={source.error} onRetry={source.refetch} /> : null}
    {(error || discardError) && <AdminNotice tone="error">{error ?? discardError}</AdminNotice>}
    <AdminSurface tone="white" className="rounded-2xl p-4 sm:p-5">
      <div className="sticky top-2 z-20 mb-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white/95 p-2 shadow-xs backdrop-blur">
        <div role="group" aria-label="수정 전후 보기" className="flex flex-wrap gap-1.5">
          <AdminActionButton tone={view === "diff" ? "primary" : "dark"} aria-pressed={view === "diff"} onClick={() => setView("diff")}>변경점 비교</AdminActionButton>
          <AdminActionButton tone={view === "original" ? "primary" : "dark"} aria-pressed={view === "original"} onClick={() => setView("original")}>수정 전</AdminActionButton>
          <AdminActionButton tone={view === "candidate" ? "primary" : "dark"} aria-pressed={view === "candidate"} onClick={() => setView("candidate")}>수정 후</AdminActionButton>
        </div>
        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
          {totalChanges > 0 ? `변경 ${totalChanges}건` : "변경 없음"}
        </span>
      </div>
      {view === "diff" ? (
        <RevisionDiffView original={item.original} candidate={item.candidate} />
      ) : (
        <section aria-label={view === "original" ? "수정 전 내용" : "수정 후 내용"}>
          <h2 className="text-2xl font-bold">{preview.title}</h2><p className="mt-2 text-slate-600">{preview.subtitle}</p>
          <p className="mt-3 text-sm text-slate-600">요약: {preview.excerpt}</p>
          <p className="mt-2 text-xs text-slate-500">카테고리: {preview.category} · 태그: {preview.tags.join(", ") || "없음"}</p>
          <div className="mt-6 space-y-5">{renderBlocks(preview.blocks)}</div>
        </section>
      )}
    </AdminSurface>
    {!closed && canApply && <AdminSurface tone="white" className="rounded-2xl p-5">
      <p className="mb-3 text-sm text-slate-700">공개 중인 글에는 즉시 반영되며, 초안·예약 상태와 발행 날짜는 유지됩니다.</p>
      <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={confirmed} disabled={applying || discarding || conflict} onChange={event => setConfirmed(event.target.checked)} />수정 전후 내용을 검토했으며 원본 반영에 동의합니다.</label>
      <div className="mt-3 flex flex-wrap gap-2">
        <AdminActionButton tone="primary" onClick={apply} disabled={!confirmed || applying || discarding || conflict || !source.data || Boolean(source.error)}>{applying ? "반영 중…" : "검토한 수정안 반영"}</AdminActionButton>
        <AdminActionButton tone="dark" onClick={discard} disabled={applying || discarding}>{discarding ? "폐기 중…" : "수정안 폐기"}</AdminActionButton>
      </div>
    </AdminSurface>}
  </div>;
}

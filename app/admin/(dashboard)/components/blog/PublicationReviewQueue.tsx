"use client";

import { useMemo, useState } from "react";
import { mutate as refreshCache } from "swr";
import { useOwnerWorkspace, useWorkspaceHref } from "@/hooks/useWorkspaceHref";
import { AdminActionButton, AdminActionLink, AdminSurface } from "@/components/admin/AdminChrome";
import { AdminRefreshButton } from "../shared";
import { AdminNotice } from "@/components/admin/AdminNotice";
import type { RevisionRiskAssessment, RevisionRiskTier } from "@/lib/content-revisions";
import { getAdminPreviewUrl, normalizeBlogCategory } from "@/lib/blog/category-slugs";
import { AdminErrorState } from "../AdminErrorState";
import { revisionHref } from "../planner/work-inbox";
import { useAdminApi, useAdminMutation } from "../useAdminApi";

export const PUBLICATION_REVIEW_ENDPOINT = "/api/admin/publication-review";

export interface ReviewQueueRevision {
  id: string;
  slug: string;
  reason: string;
  created_at?: string;
  risk?: RevisionRiskAssessment;
}

export interface ReviewQueue {
  drafts: { slug: string; title: string; category?: string | null; publication_review_requested_at?: string | null }[];
  revisions: ReviewQueueRevision[];
}

interface BatchResponse {
  dryRun: boolean;
  summary: { total: number; applied: number; discarded: number; skipped: number; failed: number };
}

const RISK_BADGE_CLASSES: Record<RevisionRiskTier, string> = {
  low_risk: "border-emerald-200 bg-emerald-50 text-emerald-800",
  draft_post: "border-sky-200 bg-sky-50 text-sky-800",
  conflict: "border-amber-200 bg-amber-50 text-amber-800",
  review_required: "border-slate-200 bg-slate-100 text-slate-700",
};

export function PublicationReviewQueue({ showDrafts = false, standalone = false, returnTo, onRefresh }: { showDrafts?: boolean; standalone?: boolean; returnTo?: string; onRefresh?: () => void }) {
  const workspaceHref = useWorkspaceHref();
  const canApply = useOwnerWorkspace();
  const { data, error, loading, isValidating, refetch } = useAdminApi<ReviewQueue>(PUBLICATION_REVIEW_ENDPOINT);
  const { mutate: runBatch, loading: batching, error: batchError } = useAdminMutation<BatchResponse>();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [batchNotice, setBatchNotice] = useState<string | null>(null);

  const revisions = useMemo(() => data?.revisions ?? [], [data?.revisions]);
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const autoSafeIds = useMemo(
    () => revisions.filter((rev) => rev.risk?.autoApplicable).map((rev) => rev.id),
    [revisions],
  );
  const conflictIds = useMemo(
    () => revisions.filter((rev) => rev.risk?.autoDiscardable).map((rev) => rev.id),
    [revisions],
  );

  const toggleId = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const executeBatch = async (action: "apply" | "discard" | "auto", ids?: string[]) => {
    if (batching || !canApply) return;
    if (action === "apply" && (!ids || ids.length === 0)) return;
    if (action === "discard" && (!ids || ids.length === 0)) return;
    const confirmMessage = action === "auto"
      ? "저위험·초안 수정안은 자동 반영하고, 충돌된 수정안은 자동 폐기하시겠습니까?"
      : action === "apply"
        ? `선택한 ${ids!.length}건의 수정안을 일괄 반영하시겠습니까?`
        : `선택한 ${ids!.length}건의 수정안을 일괄 폐기하시겠습니까?`;
    if (!window.confirm(confirmMessage)) return;

    setBatchNotice(null);
    const result = await runBatch("/api/admin/content-revisions/batch", "POST", {
      action,
      ...(ids ? { ids } : {}),
    });
    if (result.error || !result.data) return;

    const { applied, discarded, skipped, failed } = result.data.summary;
    setBatchNotice(`일괄 처리 완료: 반영 ${applied}건, 폐기 ${discarded}건, 보류/건너뜀 ${skipped}건${failed > 0 ? `, 실패 ${failed}건` : ""}`);
    setSelectedIds([]);
    refetch();
    void refreshCache("/api/admin/blog-posts").catch(() => {});
  };

  return (
    <AdminSurface tone="white" className="rounded-2xl p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {showDrafts ? (
          <h1 className="text-xl font-bold">검토 대기 원고</h1>
        ) : standalone ? (
          <div>
            <h1 className="text-xl font-bold break-keep">수정·발행 검토</h1>
            <p className="mt-1 text-sm text-slate-600">대기 중인 수정안과 미발행 초안을 한곳에서 검토하고 반영합니다.</p>
          </div>
        ) : (
          <h2 id="pending-revisions" className="text-lg font-bold">검토 대기 수정안</h2>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {canApply && (autoSafeIds.length > 0 || conflictIds.length > 0) && (
            <AdminActionButton tone="primary" disabled={batching} onClick={() => executeBatch("auto")}>
              {batching ? "처리 중…" : "저위험·충돌 자동 정리"}
            </AdminActionButton>
          )}
          <AdminRefreshButton
            isRefreshing={isValidating}
            hasError={Boolean(error)}
            disabled={batching}
            onRefresh={() => {
              onRefresh?.();
              return refetch();
            }}
          />
        </div>
      </div>
      {loading && <p role="status" className="mt-3 text-sm">검토 대기 목록을 불러오는 중…</p>}
      {error && <AdminErrorState message={error} onRetry={refetch} />}
      {data && !error && (
        <div className={showDrafts || standalone || data.drafts.length > 0 ? "mt-4 grid gap-6 sm:grid-cols-2" : "mt-4"}>
          {(showDrafts || standalone || data.drafts.length > 0) && <section className="space-y-3">
            <h2 className="text-base font-bold">초안·발행 요청</h2>
            {data.drafts.length === 0 && <p className="mt-2 text-sm text-slate-600">대기 중인 초안이 없습니다.</p>}
            <ul className="space-y-2">
              {data.drafts.map((draft) => {
                const requested = Boolean(draft.publication_review_requested_at);
                const category = normalizeBlogCategory(draft.category ?? "");
                const reviewHref = category
                  ? getAdminPreviewUrl(draft.slug, category)
                  : workspaceHref(`/admin/content/posts?q=${encodeURIComponent(draft.slug)}`);
                return (
                  <li key={draft.slug} className="flex items-center justify-between gap-2.5 rounded-xl border border-slate-200/80 bg-white px-3 py-2.5">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${requested ? "border-sky-200 bg-sky-50 text-sky-800" : "border-slate-200 bg-slate-100 text-slate-700"}`}>
                          {requested ? "발행 요청" : "초안"}
                        </span>
                        <span className="truncate text-xs font-medium text-slate-500">{draft.slug}</span>
                      </div>
                      <p className="text-sm font-medium text-slate-800">{draft.title}</p>
                    </div>
                    <AdminActionLink tone="dark" href={reviewHref}>
                      검토
                    </AdminActionLink>
                  </li>
                );
              })}
            </ul>
          </section>}
          <section className="space-y-3">
            {(showDrafts || standalone || data.drafts.length > 0) && <h2 className="text-base font-bold">공개·예약 글 수정안</h2>}
            {revisions.length === 0 && <p className="mt-2 text-sm text-slate-600">대기 중인 수정안이 없습니다.</p>}
            {revisions.length > 0 && canApply && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <AdminActionButton tone="dark" disabled={batching} onClick={() => setSelectedIds(revisions.map((r) => r.id))}>
                    전체 선택 ({revisions.length})
                  </AdminActionButton>
                  {autoSafeIds.length > 0 && (
                    <AdminActionButton tone="dark" disabled={batching} onClick={() => setSelectedIds(autoSafeIds)}>
                      저위험·초안 선택 ({autoSafeIds.length})
                    </AdminActionButton>
                  )}
                  {conflictIds.length > 0 && (
                    <AdminActionButton tone="dark" disabled={batching} onClick={() => setSelectedIds(conflictIds)}>
                      충돌 선택 ({conflictIds.length})
                    </AdminActionButton>
                  )}
                  {selectedIds.length > 0 && (
                    <AdminActionButton tone="dark" disabled={batching} onClick={() => setSelectedIds([])}>
                      선택 해제
                    </AdminActionButton>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {selectedIds.length > 0 && (
                    <>
                      <AdminActionButton tone="dark" disabled={batching} onClick={() => executeBatch("apply", selectedIds)}>
                        선택 일괄 반영 ({selectedIds.length})
                      </AdminActionButton>
                      <AdminActionButton tone="danger" disabled={batching} onClick={() => executeBatch("discard", selectedIds)}>
                        선택 일괄 폐기 ({selectedIds.length})
                      </AdminActionButton>
                    </>
                  )}
                </div>
              </div>
            )}
            {batchNotice && <AdminNotice tone="success">{batchNotice}</AdminNotice>}
            {batchError && <AdminNotice tone="error">{batchError}</AdminNotice>}
            <ul className="space-y-2">
              {revisions.map((revision) => {
                const risk = revision.risk;
                const checked = selectedSet.has(revision.id);
                return (
                  <li key={revision.id} className="flex items-start gap-2.5 rounded-xl border border-slate-200/80 bg-white px-3 py-2.5">
                    {canApply && (
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={batching}
                        onChange={() => toggleId(revision.id)}
                        aria-label={`${revision.slug} 수정안 선택`}
                        className="mt-1.5 h-4 w-4 shrink-0 rounded border-slate-300"
                      />
                    )}
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {risk && risk.tier !== "review_required" && (
                          <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${RISK_BADGE_CLASSES[risk.tier]}`}>
                            {risk.label}
                          </span>
                        )}
                        <span className="text-xs font-medium text-slate-500">{revision.slug}</span>
                      </div>
                      <p className="text-sm text-slate-800">{revision.reason}</p>
                    </div>
                    <AdminActionLink tone="dark" href={revisionHref(workspaceHref(`/admin/content/revisions/${revision.id}`), returnTo)}>
                      검토
                    </AdminActionLink>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      )}
    </AdminSurface>
  );
}

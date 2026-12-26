"use client";

import { useWorkspaceHref } from "@/hooks/useWorkspaceHref";

import { AdminActionLink } from "@/components/admin/AdminChrome";
import { revisionHref } from "../planner/work-inbox";
import { AdminRefreshButton } from "../shared";
import { useAdminApi } from "../useAdminApi";

function revisionStatusLabel(status: string) {
  if (status === "applied") return "반영됨";
  if (status === "superseded") return "대체됨";
  if (status === "discarded") return "폐기됨";
  return "검토 대기";
}

export function RevisionList({ slug, compact = false, returnTo }: { slug: string; compact?: boolean; returnTo?: string }) {
  const workspaceHref = useWorkspaceHref();
  const { data, loading, isValidating, error, refetch } = useAdminApi<{ id: string; reason: string; status: string }[]>(`/api/admin/content-revisions?slug=${encodeURIComponent(slug)}`);
  const activeItems = Array.isArray(data) ? data.filter(item => item.status === "draft" || item.status === "applied") : [];
  const closedItems = Array.isArray(data) ? data.filter(item => item.status === "superseded" || item.status === "discarded") : [];
  return <details className={`rounded-2xl border border-slate-200 bg-white p-4 ${compact ? "lg:rounded-none lg:border-0 lg:p-0" : ""}`}>
    <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold text-slate-800">에이전트 수정안</summary>
    {loading ? <p role="status" className="mt-3 text-sm">수정안을 불러오는 중…</p>
      : error ? (
        <div role="status" className="mt-3 flex flex-wrap items-center gap-3 text-sm text-red-700">
          <span>수정안을 불러오지 못했습니다.</span>
          <AdminRefreshButton
            tone="danger"
            label="다시 시도"
            isRefreshing={isValidating}
            hasError={Boolean(error)}
            onRefresh={refetch}
            className="text-xs font-semibold"
          />
        </div>
      )
        : Array.isArray(data) && data.length ? <div className="mt-3 space-y-3">
          {activeItems.length > 0 && <ul className="space-y-2">{activeItems.map(item => <li key={item.id}><AdminActionLink tone="dark" href={revisionHref(workspaceHref(`/admin/content/revisions/${item.id}`), returnTo)}>{revisionStatusLabel(item.status)} · {item.reason}</AdminActionLink></li>)}</ul>}
          {closedItems.length > 0 && <details className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
            <summary className="cursor-pointer py-1 text-xs font-medium text-slate-600">이전·폐기된 수정안 ({closedItems.length}건)</summary>
            <ul className="mt-2 space-y-2">{closedItems.map(item => <li key={item.id}><AdminActionLink tone="dark" href={revisionHref(workspaceHref(`/admin/content/revisions/${item.id}`), returnTo)}>{revisionStatusLabel(item.status)} · {item.reason}</AdminActionLink></li>)}</ul>
          </details>}
        </div>
          : <p className="mt-3 text-sm text-slate-600">저장된 수정안이 없습니다.</p>}
  </details>;
}

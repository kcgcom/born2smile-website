"use client";

import { useMemo, useState } from "react";
import { ArrowLeft, CheckCircle2, RefreshCw } from "lucide-react";
import { AdminActionButton, AdminActionLink, AdminPill, AdminSurface } from "@/components/admin/AdminChrome";
import { AdminNotice } from "@/components/admin/AdminNotice";
import type { ConceptSupportLabel } from "@/lib/content-coverage/concept-review";
import type { ContentReevaluationState } from "@/lib/content-coverage/reevaluation-store";
import { AdminErrorState } from "../AdminErrorState";
import { AdminLoadingSkeleton } from "../AdminLoadingSkeleton";
import { useAdminApi, useAdminMutation } from "../useAdminApi";
import {
  CompactMetric,
  ConceptReviewCard,
  type ConceptReviewDraft,
  type ReviewTopicInfo,
} from "./ConceptReviewShared";

const ENDPOINT = "/api/admin/content-coverage/reevaluation-review";
type ResponseData = {
  states: ContentReevaluationState[];
  topics: ReviewTopicInfo[];
  stats: { total: number; pending: number; needsReview: number; completed: number; failed: number };
};

export function ContentReevaluationReviewPage() {
  const query = useAdminApi<ResponseData>(ENDPOINT);
  const mutation = useAdminMutation();
  const [selectedActionKey, setSelectedActionKey] = useState<string | null>(null);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, ConceptReviewDraft>>({});
  const [message, setMessage] = useState<string | null>(null);

  const reviewable = useMemo(() => query.data?.states.filter((state) => state.status === "needs-review" && state.candidateSet) ?? [], [query.data]);
  if (query.loading) return <AdminLoadingSkeleton variant="full" />;
  if (query.error) return <AdminErrorState message={query.error} onRetry={query.refetch} />;
  if (!query.data) return <AdminErrorState message="콘텐츠 재평가 데이터를 불러올 수 없습니다." />;

  const state = reviewable.find((candidate) => candidate.actionKey === selectedActionKey) ?? reviewable[0] ?? null;
  const incompleteItems = state?.candidateSet?.items.filter((item) => item.topicReviewLabel == null
    || item.conceptIds.some((conceptId) => item.conceptLabels[conceptId] == null)) ?? [];
  const item = incompleteItems.find((candidate) => candidate.id === selectedItemId) ?? incompleteItems[0] ?? null;
  const topic = query.data.topics.find((candidate) => candidate.id === state?.topicSpecId) ?? null;
  const draftKey = state && item ? `${state.actionKey}:${item.id}` : null;
  const draft = item && draftKey ? drafts[draftKey] ?? {
    topicReviewLabel: item.topicReviewLabel,
    conceptLabels: item.conceptLabels,
    notes: item.notes,
  } : null;
  const canSave = Boolean(draft?.topicReviewLabel && item?.conceptIds.every((conceptId) => draft.conceptLabels[conceptId] != null));

  const updateDraft = (updates: Partial<ConceptReviewDraft>) => {
    if (!draftKey || !draft) return;
    setDrafts((current) => ({ ...current, [draftKey]: { ...draft, ...updates } }));
  };
  const save = async () => {
    if (!state || !item || !draftKey || !draft?.topicReviewLabel || !canSave) return;
    const conceptLabels = Object.fromEntries(item.conceptIds.map((conceptId) => [conceptId, draft.conceptLabels[conceptId]])) as Record<string, ConceptSupportLabel>;
    const result = await mutation.mutate(ENDPOINT, "PATCH", {
      actionKey: state.actionKey,
      id: item.id,
      topicReviewLabel: draft.topicReviewLabel,
      conceptLabels,
      notes: draft.notes.trim(),
    });
    if (!result.error) {
      setDrafts((current) => { const next = { ...current }; delete next[draftKey]; return next; });
      setSelectedItemId(null);
      setMessage(incompleteItems.length === 1 ? "재평가 검토를 완료해 최신 행동추천에 반영했습니다." : "후보 판정을 저장했습니다.");
      query.refetch();
    }
  };
  const retry = async (actionKey: string) => {
    const result = await mutation.mutate(ENDPOINT, "POST", { actionKey, action: "retry" });
    if (!result.error) { setMessage("재평가 요청을 다시 대기열에 넣었습니다."); query.refetch(); }
  };

  return <div className="space-y-6">
    <AdminSurface tone="white" className="rounded-3xl p-6">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between"><div><h1 className="text-xl font-bold">변경 후 재평가</h1><p className="mt-1.5 max-w-2xl text-sm text-[var(--muted)]">변경된 콘텐츠에서 다시 찾은 개념 근거 후보를 검토하세요.</p><div className="mt-4 flex flex-wrap gap-2"><AdminActionLink tone="dark" href="/admin/content/strategy/actions"><ArrowLeft className="h-4 w-4" />행동추천으로</AdminActionLink><AdminActionLink tone="dark" href="/admin/content/tasks">콘텐츠 작업함</AdminActionLink></div></div><div className="grid grid-cols-2 gap-2 sm:grid-cols-4"><CompactMetric label="처리 대기" value={query.data.stats.pending} /><CompactMetric label="검토 필요" value={query.data.stats.needsReview} /><CompactMetric label="완료" value={query.data.stats.completed} /><CompactMetric label="실패" value={query.data.stats.failed} /></div></div>
    </AdminSurface>
    {mutation.error && <AdminNotice tone="error">{mutation.error}</AdminNotice>}{message && <AdminNotice tone="success">{message}</AdminNotice>}
    {reviewable.length > 0 && <AdminSurface tone="white" className="rounded-2xl p-4"><label className="text-sm font-bold">검토할 재평가 요청<select value={state?.actionKey ?? ""} onChange={(event) => { setSelectedActionKey(event.target.value); setSelectedItemId(null); }} className="mt-2 block min-h-10 w-full rounded-xl border border-slate-200 bg-white px-3 font-normal">{reviewable.map((candidate) => { const candidateTopic = query.data?.topics.find((t) => t.id === candidate.topicSpecId); return <option key={candidate.actionKey} value={candidate.actionKey}>{candidateTopic?.label ?? candidate.topicSpecId} · {candidate.candidateSet?.items.length ?? 0}개 후보</option>; })}</select></label></AdminSurface>}
    {!item ? <QueueOverview states={query.data.states} topics={query.data.topics} onRetry={retry} loading={mutation.loading} /> : (
      <ConceptReviewCard
        headerLeft={<span className="text-xs font-medium tabular-nums text-slate-600">{topic?.label ?? state?.topicSpecId} · {item.rank}위 · 남음 {incompleteItems.length}건</span>}
        headerRight={<span className="text-xs text-slate-400">재정렬 {item.rerankScore.toFixed(4)}</span>}
        title={item.title}
        headingPath={item.headingPath}
        excerpt={item.excerpt}
        path={item.path}
        conceptIds={item.conceptIds}
        topic={topic}
        draft={draft}
        onUpdateDraft={updateDraft}
        footer={
          <div className="mt-5 flex justify-end">
            <AdminActionButton tone="primary" disabled={!canSave || mutation.loading} onClick={save}>{mutation.loading ? "저장 중…" : "저장하고 다음"}</AdminActionButton>
          </div>
        }
      />
    )}
  </div>;
}

function QueueOverview({ states, topics, onRetry, loading }: { states: ContentReevaluationState[]; topics: ReviewTopicInfo[]; onRetry: (actionKey: string) => void; loading: boolean }) {
  if (states.length === 0) return <AdminSurface tone="white" className="rounded-3xl p-10 text-center"><CheckCircle2 className="mx-auto h-9 w-9 text-emerald-600" /><h2 className="mt-3 font-bold">재평가 요청이 없습니다.</h2></AdminSurface>;
  const topicLabels = new Map(topics.map((t) => [t.id, t.label]));
  return <div className="grid gap-3 xl:grid-cols-2">{states.map((state) => <AdminSurface key={state.actionKey} tone="white" className="rounded-2xl p-5"><div className="flex flex-wrap items-center gap-2"><AdminPill tone={state.status === "completed" ? "success" : state.status === "failed" ? "warning" : state.status === "needs-review" ? "sky" : "white"}>{statusLabel(state.status)}</AdminPill><span className="text-xs font-medium text-slate-600">{(state.topicSpecId && topicLabels.get(state.topicSpecId)) ?? state.topicSpecId ?? "주제 미지정"}</span></div><p className="mt-3 text-sm text-slate-600">{state.reason}</p>{state.error && <p className="mt-2 text-xs text-red-700">{state.error}</p>}{state.status === "failed" && <AdminActionButton tone="dark" className="mt-3" disabled={loading} onClick={() => onRetry(state.actionKey)}><RefreshCw className="h-4 w-4" />다시 대기열로</AdminActionButton>}</AdminSurface>)}</div>;
}

function statusLabel(status: ContentReevaluationState["status"]) {
  return ({ "awaiting-content-change": "변경 확인 필요", "pending-evidence-refresh": "워커 대기", processing: "처리 중", "needs-review": "검토 필요", completed: "완료", failed: "실패", cancelled: "취소" } as const)[status];
}

"use client";

import { useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2 } from "lucide-react";
import { AdminActionButton, AdminActionLink, AdminPill, AdminSurface } from "@/components/admin/AdminChrome";
import { AdminNotice } from "@/components/admin/AdminNotice";
import type { ConceptReviewItem, ConceptReviewSeed, ConceptSupportLabel } from "@/lib/content-coverage/concept-review";
import { AdminErrorState } from "../AdminErrorState";
import { AdminLoadingSkeleton } from "../AdminLoadingSkeleton";
import { useAdminApi, useAdminMutation } from "../useAdminApi";
import {
  CompactMetric,
  ConceptReviewCard,
  type ConceptReviewDraft,
  type ReviewTopicInfo,
} from "./ConceptReviewShared";

const ENDPOINT = "/api/admin/content-coverage/concept-review";
type ReviewItem = ConceptReviewItem & { updatedAt?: string; updatedBy?: string };
type ReviewResponse = {
  review: Omit<ConceptReviewSeed, "items"> & { items: ReviewItem[] };
  topics: ReviewTopicInfo[];
  stats: { total: number; complete: number; remaining: number; conceptTotal: number; conceptComplete: number };
};

function isComplete(item: ReviewItem) {
  return item.topicReviewLabel != null && item.conceptIds.every((conceptId) => item.conceptLabels[conceptId] != null);
}

export function ConceptReviewPage() {
  const query = useAdminApi<ReviewResponse>(ENDPOINT);
  const mutation = useAdminMutation();
  const [topicId, setTopicId] = useState("all");
  const [show, setShow] = useState<"remaining" | "all">("remaining");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, ConceptReviewDraft>>({});
  const [savedMessage, setSavedMessage] = useState<string | null>(null);

  const items = useMemo(() => query.data?.review.items ?? [], [query.data]);
  const filtered = useMemo(() => items.filter((item) =>
    (topicId === "all" || item.topicSpecId === topicId) && (show === "all" || !isComplete(item))), [items, show, topicId]);
  const selected = filtered.find((item) => item.id === selectedId) ?? filtered[0] ?? null;
  const selectedIndex = selected ? filtered.findIndex((item) => item.id === selected.id) : -1;
  const topic = query.data?.topics.find((entry) => entry.id === selected?.topicSpecId) ?? null;
  const draft = selected ? drafts[selected.id] ?? {
    topicReviewLabel: selected.topicReviewLabel,
    conceptLabels: selected.conceptLabels,
    notes: selected.notes,
  } : null;

  if (query.loading) return <AdminLoadingSkeleton variant="full" />;
  if (query.error) return <AdminErrorState message={query.error} onRetry={query.refetch} />;
  if (!query.data) return <AdminErrorState message="개념 검토 후보를 불러올 수 없습니다." />;

  const move = (offset: number) => {
    const next = filtered[selectedIndex + offset];
    if (next) { setSelectedId(next.id); setSavedMessage(null); }
  };
  const updateDraft = (updates: Partial<ConceptReviewDraft>) => {
    if (!selected || !draft) return;
    setDrafts((current) => ({ ...current, [selected.id]: { ...draft, ...updates } }));
  };
  const canSave = Boolean(draft?.topicReviewLabel && selected?.conceptIds.every((conceptId) => draft.conceptLabels[conceptId] != null));
  const save = async () => {
    if (!selected || !draft?.topicReviewLabel || !canSave) return;
    const nextId = filtered[selectedIndex + 1]?.id ?? filtered[selectedIndex - 1]?.id ?? null;
    const conceptLabels = Object.fromEntries(selected.conceptIds.map((conceptId) => [conceptId, draft.conceptLabels[conceptId]])) as Record<string, ConceptSupportLabel>;
    const result = await mutation.mutate(ENDPOINT, "PATCH", { id: selected.id, topicReviewLabel: draft.topicReviewLabel, conceptLabels, notes: draft.notes.trim() });
    if (!result.error) {
      setSavedMessage(`${selected.topicLabel} ${selected.rank}위 개념 판정을 저장했습니다.`);
      setDrafts((current) => { const next = { ...current }; delete next[selected.id]; return next; });
      setSelectedId(nextId);
      await query.refetch();
    }
  };

  return (
    <div className="space-y-6">
      <AdminSurface tone="white" className="rounded-3xl p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <h1 className="text-xl font-bold">개념별 근거 검토</h1>
            <p className="mt-2 max-w-2xl text-sm text-[var(--muted)]">본문이 각 개념을 얼마나 설명하는지 판정하세요.</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <AdminActionLink tone="primary" href="/admin/content/strategy/actions">콘텐츠 행동추천</AdminActionLink>
              <AdminActionLink tone="dark" href="/admin/content/strategy">기회 분석으로</AdminActionLink>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2 text-center">
            <CompactMetric label="후보" value={`${query.data.stats.complete}/${query.data.stats.total}`} />
            <CompactMetric label="개념 판정" value={`${query.data.stats.conceptComplete}/${query.data.stats.conceptTotal}`} />
            <CompactMetric label="남음" value={query.data.stats.remaining} />
          </div>
        </div>
        <div className="mt-5 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-[var(--color-primary)]" style={{ width: `${query.data.stats.total ? query.data.stats.complete / query.data.stats.total * 100 : 0}%` }} /></div>
      </AdminSurface>

      <AdminSurface tone="white" className="rounded-3xl p-5"><div className="flex flex-wrap gap-2">
        <select aria-label="검토 주제" value={topicId} onChange={(event) => { setTopicId(event.target.value); setSelectedId(null); }} className="min-h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm"><option value="all">전체 주제</option>{query.data.topics.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}</select>
        <button onClick={() => { setShow("remaining"); setSelectedId(null); }} className={`min-h-10 rounded-xl px-3 text-sm font-semibold ${show === "remaining" ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-700"}`}>미완료만</button>
        <button onClick={() => { setShow("all"); setSelectedId(null); }} className={`min-h-10 rounded-xl px-3 text-sm font-semibold ${show === "all" ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-700"}`}>전체 보기</button>
      </div></AdminSurface>

      {mutation.error && <AdminNotice tone="error">{mutation.error}</AdminNotice>}
      {savedMessage && <AdminNotice tone="success">{savedMessage}</AdminNotice>}
      {!selected ? <AdminSurface tone="white" className="rounded-3xl p-10 text-center"><CheckCircle2 className="mx-auto h-9 w-9 text-emerald-600" /><h2 className="mt-3 font-bold">선택한 범위의 개념 검토가 끝났습니다.</h2></AdminSurface> : (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
          <ConceptReviewCard
            headerLeft={<>
              <span className="text-xs font-medium text-slate-600">{selected.topicLabel} · 재정렬 {selected.rank}위</span>
              <AdminPill tone={selected.evidenceLevel === "direct" ? "sky" : "white"}>
                {selected.evidenceLevel === "direct" ? "직접 근거" : selected.evidenceLevel === "supporting" ? "보조 근거" : "탐색용"}
              </AdminPill>
              {isComplete(selected) && <AdminPill tone="success">검토 완료</AdminPill>}
            </>}
            headerRight={<span className="text-xs text-slate-400">재정렬 점수 {selected.rerankScore.toFixed(4)}</span>}
            title={selected.title}
            headingPath={selected.headingPath}
            excerpt={selected.excerpt}
            path={selected.path}
            conceptIds={selected.conceptIds}
            topic={topic}
            draft={draft}
            onUpdateDraft={updateDraft}
            showConceptDescriptions
            notesPlaceholder="개념별 경계 사례나 판단 근거를 기록하세요."
            footer={
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
                <div className="flex gap-2">
                  <AdminActionButton tone="dark" disabled={selectedIndex <= 0} onClick={() => move(-1)}><ArrowLeft className="h-4 w-4" />이전</AdminActionButton>
                  <AdminActionButton tone="dark" disabled={selectedIndex >= filtered.length - 1} onClick={() => move(1)}>다음<ArrowRight className="h-4 w-4" /></AdminActionButton>
                </div>
                <AdminActionButton tone="primary" disabled={!canSave || mutation.loading} onClick={save}>{mutation.loading ? "저장 중…" : "저장하고 다음"}</AdminActionButton>
              </div>
            }
          />
          <aside className="space-y-4"><details className="rounded-2xl border border-slate-200 bg-white p-4"><summary className="min-h-11 cursor-pointer py-3 font-bold">판정 원칙</summary><p className="mt-2 text-sm leading-6 text-slate-600">{topic?.description}</p><ul className="mt-4 space-y-2 text-xs leading-5 text-slate-500"><li>· 주제가 관련이어도 특정 개념은 미충족일 수 있습니다.</li><li>· 요약이나 짧은 언급은 부분 충족 또는 미충족으로 판단합니다.</li><li>· 문단에 없는 내용을 추론해서 충족으로 판정하지 않습니다.</li></ul></details><AdminSurface tone="white" className="rounded-3xl p-5 text-sm text-slate-600"><strong className="text-slate-900">현재 위치</strong> {selectedIndex + 1} / {filtered.length}</AdminSurface></aside>
        </div>
      )}
    </div>
  );
}

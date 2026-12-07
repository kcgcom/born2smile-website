"use client";

import { Fragment, useMemo, useState } from "react";
import { Check, Clock3, Eye, RefreshCw, RotateCcw, X } from "lucide-react";
import { AdminActionButton, AdminPill, AdminSurface } from "@/components/admin/AdminChrome";
import { AdminNotice } from "@/components/admin/AdminNotice";
import {
  getKeywordCategoryLabel,
  type CategoryKeywords,
  type KeywordCategorySlug,
} from "@/lib/keyword-taxonomy/types";
import type { KeywordTaxonomyCandidate } from "@/lib/admin-keyword-taxonomy";
import { triageKeywordCandidate, type CandidateTriageKind } from "@/lib/keyword-candidate-triage";
import { TaxonomyViewer } from "./TaxonomyViewer";
import { forceRefetchAdminApi, useAdminApi, useAdminMutation } from "../useAdminApi";
import { AdminLoadingSkeleton } from "../AdminLoadingSkeleton";
import { TaxonomyVersionPanel } from "./taxonomy/TaxonomyVersionPanel";
import { CreateSubgroupForm, type NewSubgroupPayload } from "./taxonomy/CreateSubgroupForm";
import { formatCandidateDate, type TaxonomyGovernanceState } from "./taxonomy/taxonomy-metrics";

const ENDPOINT = "/api/admin/keyword-taxonomy/candidates";

const STATUS_LABELS: Record<KeywordTaxonomyCandidate["status"], string> = {
  pending: "검토 필요",
  approved: "승인됨",
  deferred: "보류",
  rejected: "제외",
};

const TRIAGE_LABELS: Record<CandidateTriageKind, string> = {
  "approve-suggested": "승인 추천",
  "defer-suggested": "보류 추천",
  "exclude-suggested": "제외 추천",
  reclassify: "재분류 필요",
  review: "직접 검토",
};

const TRIAGE_CLASSES: Record<CandidateTriageKind, string> = {
  "approve-suggested": "bg-emerald-100 text-emerald-700",
  "defer-suggested": "bg-amber-100 text-amber-700",
  "exclude-suggested": "bg-red-100 text-red-700",
  reclassify: "bg-violet-100 text-violet-700",
  review: "bg-slate-100 text-slate-600",
};

const TRIAGE_ORDER: CandidateTriageKind[] = [
  "approve-suggested",
  "reclassify",
  "review",
  "defer-suggested",
  "exclude-suggested",
];

type Decision = "approve" | "defer" | "reject";

export function KeywordCandidateReview({ taxonomy }: { taxonomy: CategoryKeywords[] }) {
  const candidates = useAdminApi<KeywordTaxonomyCandidate[]>(ENDPOINT);
  const taxonomyState = useAdminApi<TaxonomyGovernanceState>("/api/admin/keyword-taxonomy/state");
  const { mutate, loading, error } = useAdminMutation<{ ok: boolean }>();
  const { mutate: mutateTaxonomyState, loading: taxonomyStateLoading, error: taxonomyStateError } = useAdminMutation<{ ok: boolean }>();
  const [status, setStatus] = useState<KeywordTaxonomyCandidate["status"]>("pending");
  const [refreshing, setRefreshing] = useState(false);
  const [decisions, setDecisions] = useState<Record<string, Decision>>({});
  const [showPreview, setShowPreview] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [targetById, setTargetById] = useState<Record<string, string>>({});

  const triageById = useMemo(() => {
    const groups = new Set(taxonomy.flatMap((category) =>
      category.subGroups.map((subgroup) => `${category.slug}:${subgroup.name}`),
    ));
    return new Map((candidates.data ?? []).map((candidate) => [
      candidate.id,
      triageKeywordCandidate({
        keyword: candidate.keyword,
        monthlyVolume: candidate.monthlyVolume,
        seenCount: candidate.seenCount,
        seenInLatestSnapshot: candidate.seenInLatestSnapshot,
        subgroupExists: groups.has(`${candidate.suggestedCategory}:${candidate.suggestedSubgroup}`),
      }),
    ]));
  }, [candidates.data, taxonomy]);

  const filtered = useMemo(() => (candidates.data ?? [])
    .filter((candidate) => candidate.status === status)
    .sort((a, b) => {
      if (status === "pending") {
        const aOrder = TRIAGE_ORDER.indexOf(triageById.get(a.id)!.kind);
        const bOrder = TRIAGE_ORDER.indexOf(triageById.get(b.id)!.kind);
        if (aOrder !== bOrder) return aOrder - bOrder;
      }
      return b.monthlyVolume - a.monthlyVolume;
    }), [candidates.data, status, triageById]);

  const candidatesByTriageKind = useMemo(() => {
    const map = new Map<CandidateTriageKind, KeywordTaxonomyCandidate[]>();
    if (status !== "pending") return map;
    for (const item of filtered) {
      const kind = triageById.get(item.id)!.kind;
      const bucket = map.get(kind);
      if (bucket) bucket.push(item);
      else map.set(kind, [item]);
    }
    return map;
  }, [filtered, status, triageById]);

  const counts = useMemo(() => {
    const result = { pending: 0, approved: 0, deferred: 0, rejected: 0 };
    for (const candidate of candidates.data ?? []) result[candidate.status]++;
    return result;
  }, [candidates.data]);

  const decisionCounts = useMemo(() => {
    const result = { approve: 0, defer: 0, reject: 0 };
    for (const decision of Object.values(decisions)) result[decision]++;
    return result;
  }, [decisions]);
  const totalDecisions = decisionCounts.approve + decisionCounts.defer + decisionCounts.reject;

  const previewTaxonomy = useMemo(() => {
    if (!showPreview || decisionCounts.approve === 0) return null;
    const approvals = Object.entries(decisions).filter(([, d]) => d === "approve");
    if (approvals.length === 0) return null;

    const next = structuredClone(taxonomy);
    for (const [id] of approvals) {
      const candidate = (candidates.data ?? []).find((c) => c.id === id);
      if (!candidate) continue;
      const targetValue = targetById[id] ?? `${candidate.suggestedCategory}::${candidate.suggestedSubgroup}`;
      const [catSlug, sgName] = targetValue.split("::") as [KeywordCategorySlug, string];
      const cat = next.find((c) => c.slug === catSlug);
      const sg = cat?.subGroups.find((g) => g.name === sgName);
      if (sg && !sg.keywords.includes(candidate.keyword)) {
        sg.keywords.push(candidate.keyword);
      }
    }
    return next;
  }, [showPreview, decisions, decisionCounts.approve, taxonomy, candidates.data, targetById]);

  const setDecision = (id: string, decision: Decision) => {
    setDecisions((current) => ({ ...current, [id]: decision }));
  };
  const clearDecision = (id: string) => {
    setDecisions((current) => {
      const next = { ...current };
      delete next[id];
      return next;
    });
  };

  const selectSuggestedDecisions = (group: KeywordTaxonomyCandidate[]) => {
    setDecisions((current) => {
      const next = { ...current };
      for (const candidate of group) {
        const decision = triageById.get(candidate.id)?.decision;
        if (decision) next[candidate.id] = decision;
      }
      return next;
    });
  };

  const applyAllDecisions = async () => {
    const items = Object.entries(decisions).map(([id, decision]) => {
      const targetValue = targetById[id];
      const candidate = (candidates.data ?? []).find((c) => c.id === id);
      const fallback = `${candidate?.suggestedCategory}::${candidate?.suggestedSubgroup}`;
      const [category, subgroup] = (targetValue ?? fallback).split("::") as [KeywordCategorySlug, string];
      return {
        id,
        decision,
        ...(decision === "approve" ? { category, subgroup } : {}),
      };
    });
    const result = await mutate(ENDPOINT, "POST", { action: "batch-review", items });
    if (!result.error) {
      setDecisions({});
      candidates.refetch();
      taxonomyState.refetch();
    }
  };

  const createSubgroup = async (payload: NewSubgroupPayload): Promise<boolean> => {
    const result = await mutate(ENDPOINT, "POST", {
      action: "create-subgroup",
      candidateIds: [...selectedIds],
      ...payload,
    });
    if (result.error) return false;
    setSelectedIds(new Set());
    candidates.refetch();
    taxonomyState.refetch();
    return true;
  };

  if (candidates.loading) return <AdminLoadingSkeleton variant="table" />;

  return (
    <div className="space-y-5">
      <AdminSurface tone="white" className="rounded-3xl p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-[var(--foreground)]">키워드 후보 검토</h1>
              <AdminPill tone={counts.pending > 0 ? "warning" : "white"}>{counts.pending}개 대기</AdminPill>
            </div>
            <p className="mt-1 text-sm text-[var(--muted)]">
              SearchAd 연관어 중 기존 주제에 추가할 가치가 있는 키워드를 검토합니다. 각 후보의 결정을 마킹한 뒤 한꺼번에 적용하세요.
            </p>
          </div>
          <AdminActionButton
            tone="dark"
            disabled={refreshing}
            onClick={async () => {
              setRefreshing(true);
              try {
                await forceRefetchAdminApi<KeywordTaxonomyCandidate[]>(`${ENDPOINT}?refresh=true`);
                candidates.refetch();
              } finally {
                setRefreshing(false);
              }
            }}
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
            {refreshing ? "후보 분석 중…" : "후보 다시 분석"}
          </AdminActionButton>
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          {(Object.keys(STATUS_LABELS) as KeywordTaxonomyCandidate["status"][]).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setStatus(value)}
              className={`rounded-full px-3 py-1.5 text-xs font-medium ${
                status === value
                  ? "bg-[var(--color-primary)] text-white"
                  : "bg-[var(--background)] text-[var(--muted)]"
              }`}
            >
              {STATUS_LABELS[value]} {counts[value]}
            </button>
          ))}
        </div>
        {status === "pending" && (
          <p className="mt-4 border-t border-[var(--border)] pt-4 text-xs text-[var(--muted)]">
            추천별로 묶고 각 그룹 안에서 월 검색량이 높은 순서로 표시합니다. 추천 선택 후 일괄 적용해야 저장됩니다.
          </p>
        )}
      </AdminSurface>

      {(error || candidates.error) && <AdminNotice tone="error">{error ?? candidates.error}</AdminNotice>}
      {taxonomyStateError && <AdminNotice tone="error">{taxonomyStateError}</AdminNotice>}

      {taxonomyState.data && (
        <TaxonomyVersionPanel
          state={taxonomyState.data}
          loading={taxonomyStateLoading}
          onDiscardPending={async () => {
            const result = await mutateTaxonomyState("/api/admin/keyword-taxonomy/state", "POST", { action: "discard-pending" });
            if (!result.error) taxonomyState.refetch();
          }}
          onRestoreVersion={async (version) => {
            const result = await mutateTaxonomyState("/api/admin/keyword-taxonomy/state", "POST", { action: "restore-version", version });
            if (!result.error) taxonomyState.refetch();
          }}
        />
      )}

      {status === "pending" && totalDecisions > 0 && (
        <AdminSurface tone="white" className="sticky top-16 z-10 rounded-2xl border-2 border-[var(--color-primary)] p-5 shadow-lg lg:top-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[var(--foreground)]">검토 결정 {totalDecisions}건</h3>
              <p className="mt-1 text-xs text-[var(--muted)]">
                {[
                  decisionCounts.approve > 0 && `승인 ${decisionCounts.approve}`,
                  decisionCounts.defer > 0 && `보류 ${decisionCounts.defer}`,
                  decisionCounts.reject > 0 && `제외 ${decisionCounts.reject}`,
                ].filter(Boolean).join(" · ")}
                {" · 승인 항목은 단일 택소노미 버전으로 반영됩니다."}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <AdminActionButton tone="dark" disabled={loading} onClick={() => setDecisions({})}>
                <RotateCcw className="h-4 w-4" />전체 초기화
              </AdminActionButton>
              {decisionCounts.approve > 0 && (
                <AdminActionButton tone="dark" onClick={() => setShowPreview((v) => !v)}>
                  <Eye className="h-4 w-4" />{showPreview ? "미리보기 닫기" : "미리보기"}
                </AdminActionButton>
              )}
              <AdminActionButton tone="primary" disabled={loading} onClick={applyAllDecisions}>
                <Check className="h-4 w-4" />{totalDecisions}건 일괄 적용
              </AdminActionButton>
            </div>
          </div>
        </AdminSurface>
      )}

      {showPreview && previewTaxonomy && (
        <TaxonomyViewer
          title="적용 후 택소노미 미리보기"
          taxonomy={previewTaxonomy}
          baseTaxonomy={taxonomy}
        />
      )}

      {status === "pending" && selectedIds.size > 0 && (
        <CreateSubgroupForm
          selectedCount={selectedIds.size}
          loading={loading}
          onSubmit={createSubgroup}
        />
      )}

      <div className="space-y-3">
        {filtered.length === 0 ? (
          <AdminSurface tone="white" className="rounded-2xl p-8 text-center text-sm text-[var(--muted)]">
            이 상태의 키워드 후보가 없습니다.
          </AdminSurface>
        ) : filtered.map((candidate, index) => {
          const currentDecision = decisions[candidate.id] as Decision | undefined;
          const triage = triageById.get(candidate.id)!;
          const previousTriage = index > 0 ? triageById.get(filtered[index - 1].id) : null;
          const startsGroup = status === "pending" && previousTriage?.kind !== triage.kind;
          const groupCandidates = startsGroup ? (candidatesByTriageKind.get(triage.kind) ?? []) : [];
          return (
            <Fragment key={candidate.id}>
              {startsGroup && (
                <div className="flex flex-wrap items-center justify-between gap-3 pt-4 first:pt-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-[var(--foreground)]">{TRIAGE_LABELS[triage.kind]}</h3>
                    <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${TRIAGE_CLASSES[triage.kind]}`}>{groupCandidates.length}개</span>
                  </div>
                  {triage.decision && (
                    <AdminActionButton tone="dark" onClick={() => selectSuggestedDecisions(groupCandidates)}>
                      이 그룹 추천대로 선택
                    </AdminActionButton>
                  )}
                </div>
              )}
              <AdminSurface
                tone="white"
                className={`rounded-2xl p-5 transition-colors ${
                  currentDecision === "approve" ? "ring-2 ring-emerald-400/60" :
                  currentDecision === "defer" ? "ring-2 ring-amber-400/60" :
                  currentDecision === "reject" ? "ring-2 ring-red-400/60 opacity-60" : ""
                }`}
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      {candidate.status === "pending" && (
                        <input
                          type="checkbox"
                          aria-label={`${candidate.keyword} 선택 (새 그룹 생성용)`}
                          checked={selectedIds.has(candidate.id)}
                          onChange={() => setSelectedIds((current) => {
                            const next = new Set(current);
                            if (next.has(candidate.id)) next.delete(candidate.id);
                            else if (next.size < 20) next.add(candidate.id);
                            return next;
                          })}
                          className="h-4 w-4 rounded border-[var(--border)]"
                        />
                      )}
                      <span className="text-base font-bold text-[var(--foreground)]">{candidate.keyword}</span>
                      <span className="text-xs font-medium text-slate-500">
                        {getKeywordCategoryLabel(candidate.suggestedCategory)} · {candidate.suggestedSubgroup}
                      </span>
                      {currentDecision && (
                        <AdminPill tone={currentDecision === "approve" ? "sky" : "warning"}>
                          {currentDecision === "approve" ? "승인" : currentDecision === "defer" ? "보류" : "제외"}
                        </AdminPill>
                      )}
                    </div>
                    <p className="mt-2 text-sm text-[var(--muted)]">{candidate.reason}</p>
                    {candidate.status === "pending" && <p className="mt-1 text-xs font-medium text-slate-600">추천 근거 · {triage.reason}</p>}
                    <p className="mt-1 text-xs font-medium tabular-nums text-[var(--foreground)]">
                      월 {candidate.monthlyVolume.toLocaleString("ko-KR")}회
                    </p>
                    <p className="mt-1 text-[11px] text-[var(--muted)]">
                      {candidate.seenCount}개 스냅샷에서 발견 · 첫 {formatCandidateDate(candidate.firstSeenAt)} · 최근 {formatCandidateDate(candidate.lastSeenAt)} · 신뢰도 {candidate.seenCount >= 3 ? "높음" : candidate.seenCount >= 2 ? "보통" : "초기 후보"}
                    </p>
                  </div>
                  {candidate.status === "pending" && (
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      {(currentDecision === "approve" || !currentDecision) && (
                        <select
                          aria-label={`${candidate.keyword} 적용 위치`}
                          value={targetById[candidate.id] ?? `${candidate.suggestedCategory}::${candidate.suggestedSubgroup}`}
                          onChange={(event) => setTargetById((current) => ({ ...current, [candidate.id]: event.target.value }))}
                          className="min-h-9 rounded-lg border border-[var(--border)] bg-white px-2 text-xs text-[var(--foreground)]"
                        >
                          {taxonomy.flatMap((category) => category.subGroups.map((subgroup) => (
                            <option key={`${category.slug}:${subgroup.name}`} value={`${category.slug}::${subgroup.name}`}>
                              {getKeywordCategoryLabel(category.slug)} / {subgroup.name}
                            </option>
                          )))}
                        </select>
                      )}
                      <DecisionToggle
                        decision={currentDecision}
                        onDecide={(d) => setDecision(candidate.id, d)}
                        onClear={() => clearDecision(candidate.id)}
                      />
                    </div>
                  )}
                </div>
              </AdminSurface>
            </Fragment>
          );
        })}
      </div>
    </div>
  );
}

function DecisionToggle({
  decision,
  onDecide,
  onClear,
}: {
  decision: Decision | undefined;
  onDecide: (d: Decision) => void;
  onClear: () => void;
}) {
  const btn = (d: Decision, icon: React.ReactNode, label: string, activeColor: string) => {
    const isActive = decision === d;
    return (
      <button
        type="button"
        onClick={() => isActive ? onClear() : onDecide(d)}
        className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
          isActive
            ? `${activeColor} text-white`
            : "bg-[var(--background)] text-[var(--muted)] hover:bg-[var(--border)]"
        }`}
      >
        {icon}{label}
      </button>
    );
  };
  return (
    <div className="flex items-center gap-1 rounded-xl bg-[var(--background)] p-1">
      {btn("approve", <Check className="h-3.5 w-3.5" />, "승인", "bg-emerald-600")}
      {btn("defer", <Clock3 className="h-3.5 w-3.5" />, "보류", "bg-amber-600")}
      {btn("reject", <X className="h-3.5 w-3.5" />, "제외", "bg-red-600")}
    </div>
  );
}

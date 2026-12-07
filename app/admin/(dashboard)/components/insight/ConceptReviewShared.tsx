"use client";

import type { ReactNode } from "react";
import { ExternalLink } from "lucide-react";
import { AdminSurface } from "@/components/admin/AdminChrome";
import type { ConceptSupportLabel } from "@/lib/content-coverage/concept-review";
import type { RetrievalReviewLabel } from "@/lib/content-coverage/retrieval-evaluation";

export type TopicReviewChoice = Exclude<RetrievalReviewLabel, null>;

export interface ConceptReviewDraft {
  topicReviewLabel: TopicReviewChoice | null;
  conceptLabels: Record<string, ConceptSupportLabel | null>;
  notes: string;
}

export interface ReviewTopicInfo {
  id: string;
  label: string;
  description?: string;
  concepts: Array<{ id: string; label: string; description: string }>;
}

export const TOPIC_REVIEW_OPTIONS: Array<{ value: TopicReviewChoice; label: string }> = [
  { value: "relevant", label: "관련" },
  { value: "partial", label: "부분 관련" },
  { value: "irrelevant", label: "무관" },
];

export const CONCEPT_SUPPORT_OPTIONS: Array<{
  value: ConceptSupportLabel;
  label: string;
  description: string;
}> = [
  { value: "supports", label: "충족", description: "이 문단만으로 개념의 판정 기준을 직접 뒷받침" },
  { value: "partial", label: "부분 충족", description: "일부 기준이나 보조 설명만 제공" },
  { value: "not-supported", label: "미충족", description: "표현만 겹치고 이 개념의 근거로 사용할 수 없음" },
];

export function CompactMetric({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="min-w-24 rounded-2xl bg-slate-50 px-3 py-3 text-center">
      <strong className="block text-lg">{value}</strong>
      <span className="text-xs text-slate-500">{label}</span>
    </div>
  );
}

interface ConceptReviewCardProps {
  headerLeft: ReactNode;
  headerRight: ReactNode;
  title: string;
  headingPath: string[];
  excerpt: string;
  path?: string | null;
  conceptIds: string[];
  topic: ReviewTopicInfo | null;
  draft: ConceptReviewDraft | null;
  onUpdateDraft: (updates: Partial<ConceptReviewDraft>) => void;
  showConceptDescriptions?: boolean;
  notesPlaceholder?: string;
  footer: ReactNode;
}

export function ConceptReviewCard({
  headerLeft,
  headerRight,
  title,
  headingPath,
  excerpt,
  path,
  conceptIds,
  topic,
  draft,
  onUpdateDraft,
  showConceptDescriptions = false,
  notesPlaceholder,
  footer,
}: ConceptReviewCardProps) {
  return (
    <AdminSurface tone="white" className="rounded-3xl p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">{headerLeft}</div>
        {headerRight}
      </div>
      <h2 className="mt-3 text-lg font-bold">{title}</h2>
      <p className="mt-1 text-xs text-slate-500">{headingPath.join(" › ")}</p>
      <blockquote className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-5 text-sm leading-7 text-slate-800">
        {excerpt}
      </blockquote>
      {path && (
        <a
          href={path}
          target="_blank"
          rel="noreferrer"
          className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-[var(--color-primary)]"
        >
          원문 열기 <ExternalLink className="h-3.5 w-3.5" />
        </a>
      )}
      <fieldset className="mt-7">
        <legend className="text-sm font-bold">주제 관련성</legend>
        <div className="mt-3 flex flex-wrap gap-2">
          {TOPIC_REVIEW_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={draft?.topicReviewLabel === option.value}
              onClick={() => onUpdateDraft({ topicReviewLabel: option.value })}
              className={`rounded-xl border px-4 py-2 text-sm font-semibold ${
                draft?.topicReviewLabel === option.value
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-200"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="mt-7 space-y-4">
        {showConceptDescriptions && <h3 className="text-sm font-bold">개념별 충족 판정</h3>}
        {conceptIds.map((conceptId) => {
          const concept = topic?.concepts.find((entry) => entry.id === conceptId);
          return (
            <fieldset key={conceptId} className="rounded-2xl border border-slate-200 p-4">
              <legend className="px-1 text-sm font-bold">{concept?.label ?? conceptId}</legend>
              <p className="mb-3 text-xs leading-5 text-slate-500">{concept?.description}</p>
              <div className={showConceptDescriptions ? "grid gap-2 md:grid-cols-3" : "flex flex-wrap gap-2"}>
                {CONCEPT_SUPPORT_OPTIONS.map((option) => {
                  const selected = draft?.conceptLabels[conceptId] === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => onUpdateDraft({
                        conceptLabels: { ...draft?.conceptLabels, [conceptId]: option.value },
                      })}
                      className={
                        showConceptDescriptions
                          ? `rounded-xl border p-3 text-left ${selected ? "border-[var(--color-primary)] bg-blue-50 ring-1 ring-[var(--color-primary)]" : "border-slate-200"}`
                          : `rounded-xl border px-4 py-2 text-sm font-semibold ${selected ? "border-[var(--color-primary)] bg-blue-50 text-blue-900" : "border-slate-200"}`
                      }
                    >
                      {showConceptDescriptions ? (
                        <>
                          <strong className="text-xs">{option.label}</strong>
                          <span className="mt-1 block text-[11px] leading-4 text-slate-500">{option.description}</span>
                        </>
                      ) : option.label}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          );
        })}
      </div>
      <label className="mt-7 block text-sm font-bold">
        메모 <span className="font-normal text-slate-400">(선택)</span>
        <textarea
          value={draft?.notes ?? ""}
          maxLength={1000}
          onChange={(event) => onUpdateDraft({ notes: event.target.value })}
          rows={3}
          placeholder={notesPlaceholder}
          className="mt-2 w-full rounded-2xl border border-slate-200 p-3 text-sm font-normal outline-none focus:border-[var(--color-primary)]"
        />
      </label>
      {footer}
    </AdminSurface>
  );
}

"use client";

import { useState } from "react";
import { AdminActionButton, AdminSurface } from "@/components/admin/AdminChrome";
import {
  KEYWORD_CATEGORY_LABELS,
  type KeywordCategorySlug,
  type SearchIntent,
} from "@/lib/keyword-taxonomy/types";
import { INTENT_OPTION_LABELS } from "./taxonomy-metrics";

export interface NewSubgroupPayload {
  category: KeywordCategorySlug;
  subgroupName: string;
  searchIntent: SearchIntent;
  topicTemplate: string;
  topicAspect: string;
}

const INITIAL_FORM: NewSubgroupPayload = {
  category: "implant",
  subgroupName: "",
  searchIntent: "informational",
  topicTemplate: "{keyword} 완벽 가이드: {aspect}",
  topicAspect: "",
};

export function CreateSubgroupForm({
  selectedCount,
  loading,
  onSubmit,
}: {
  selectedCount: number;
  loading: boolean;
  onSubmit: (payload: NewSubgroupPayload) => Promise<boolean>;
}) {
  const [form, setForm] = useState<NewSubgroupPayload>(INITIAL_FORM);

  const canSubmit =
    !loading
    && selectedCount >= 2
    && form.subgroupName.trim().length >= 2
    && form.topicTemplate.trim().length >= 5
    && form.topicAspect.trim().length >= 2;

  const handleSubmit = async () => {
    const ok = await onSubmit({
      ...form,
      subgroupName: form.subgroupName.trim(),
      topicTemplate: form.topicTemplate.trim(),
      topicAspect: form.topicAspect.trim(),
    });
    if (ok) {
      setForm((prev) => ({ ...prev, subgroupName: "", topicAspect: "" }));
    }
  };

  return (
    <AdminSurface tone="white" className="rounded-2xl border border-[var(--border)] p-5">
      <h3 className="mb-3 text-sm font-bold text-[var(--foreground)]">선택 {selectedCount}개로 새 서브그룹 생성</h3>
      <div className="grid gap-3 lg:grid-cols-4 lg:items-end">
        <label className="flex-1 text-xs font-medium text-[var(--muted)]">
          카테고리
          <select
            value={form.category}
            onChange={(event) => setForm((prev) => ({ ...prev, category: event.target.value as KeywordCategorySlug }))}
            className="mt-1 min-h-10 w-full rounded-lg border border-[var(--border)] bg-white px-3 text-sm text-[var(--foreground)]"
          >
            {(Object.entries(KEYWORD_CATEGORY_LABELS) as Array<[KeywordCategorySlug, string]>).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
        <label className="text-xs font-medium text-[var(--muted)]">
          새 서브그룹명
          <input
            value={form.subgroupName}
            onChange={(event) => setForm((prev) => ({ ...prev, subgroupName: event.target.value }))}
            placeholder="예: 수면/진정치료"
            className="mt-1 min-h-10 w-full rounded-lg border border-[var(--border)] bg-white px-3 text-sm text-[var(--foreground)]"
          />
        </label>
        <label className="text-xs font-medium text-[var(--muted)]">
          검색 의도
          <select
            value={form.searchIntent}
            onChange={(event) => setForm((prev) => ({ ...prev, searchIntent: event.target.value as SearchIntent }))}
            className="mt-1 min-h-10 w-full rounded-lg border border-[var(--border)] bg-white px-3 text-sm text-[var(--foreground)]"
          >
            {(Object.entries(INTENT_OPTION_LABELS) as Array<[SearchIntent, string]>).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
        <label className="text-xs font-medium text-[var(--muted)] lg:col-span-2">
          제목 템플릿
          <input
            value={form.topicTemplate}
            onChange={(event) => setForm((prev) => ({ ...prev, topicTemplate: event.target.value }))}
            className="mt-1 min-h-10 w-full rounded-lg border border-[var(--border)] bg-white px-3 text-sm text-[var(--foreground)]"
          />
        </label>
        <label className="text-xs font-medium text-[var(--muted)] lg:col-span-2">
          콘텐츠 관점
          <input
            value={form.topicAspect}
            onChange={(event) => setForm((prev) => ({ ...prev, topicAspect: event.target.value }))}
            placeholder={`${form.subgroupName || "새 주제"} 핵심 정보와 치료 선택 기준`}
            className="mt-1 min-h-10 w-full rounded-lg border border-[var(--border)] bg-white px-3 text-sm text-[var(--foreground)]"
          />
        </label>
        <AdminActionButton tone="primary" disabled={!canSubmit} onClick={() => void handleSubmit()}>
          새 그룹 생성
        </AdminActionButton>
      </div>
      <p className="mt-2 text-xs text-[var(--muted)]">후보를 2~20개 선택하세요. 적용 시 기본 주제 템플릿도 함께 생성됩니다.</p>
    </AdminSurface>
  );
}

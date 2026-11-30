"use client";

import { useState } from "react";
import { AdminActionButton, AdminSurface } from "@/components/admin/AdminChrome";
import { getKeywordCategoryLabel, type CategoryKeywords } from "@/lib/keyword-taxonomy/types";
import { TaxonomyViewer } from "../TaxonomyViewer";
import { useAdminApi } from "../../useAdminApi";
import type { TaxonomyGovernanceState } from "./taxonomy-metrics";

function DiffList({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="rounded-lg bg-[var(--background)] p-3">
      <div className="font-semibold text-[var(--foreground)]">{title} {items.length}개</div>
      {items.length > 0 && (
        <ul className="mt-2 space-y-1 text-[var(--muted)]">
          {items.slice(0, 10).map((item) => <li key={item}>• {item}</li>)}
        </ul>
      )}
      {items.length > 10 && <p className="mt-1 text-[var(--muted)]">외 {items.length - 10}개</p>}
    </div>
  );
}

function getNextAutoSyncLabel(): string {
  const now = new Date();
  const kstParts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const part = (type: string) => kstParts.find((item) => item.type === type)?.value ?? "0";
  const currentMinutes = Number(part("hour")) * 60 + Number(part("minute"));
  return currentMinutes < 35 ? "오늘 00:35 자동 수집" : "내일 00:35 자동 수집";
}

export function TaxonomyVersionPanel({
  state,
  loading,
  onDiscardPending,
  onRestoreVersion,
}: {
  state: TaxonomyGovernanceState;
  loading: boolean;
  onDiscardPending: () => Promise<void>;
  onRestoreVersion: (version: number) => Promise<void>;
}) {
  const [viewingVersion, setViewingVersion] = useState<number | null>(null);

  const versionTaxonomy = useAdminApi<{
    version: number | null;
    taxonomy: CategoryKeywords[];
    activeTaxonomy: CategoryKeywords[];
  }>(`/api/admin/keyword-taxonomy/state?view=taxonomy&version=${viewingVersion ?? 0}`, viewingVersion !== null);

  return (
    <>
      {state.pending && (
        <AdminSurface tone="white" className="rounded-2xl border border-amber-200 p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h3 className="text-sm font-bold text-amber-800">택소노미 v{state.pending.version} 적용 대기</h3>
              <p className="mt-1 text-xs text-[var(--muted)]">
                활성 v{state.active.version} · 핵심 키워드 {state.pending.keywords}개 · {getNextAutoSyncLabel()} 또는 수동 데이터 갱신 성공 시 적용
              </p>
            </div>
            <AdminActionButton
              tone="dark"
              disabled={loading}
              onClick={async () => {
                const diff = state.diff;
                const changeCount = (diff?.addedKeywords.length ?? 0) + (diff?.removedKeywords.length ?? 0)
                  + (diff?.addedSubgroups.length ?? 0) + (diff?.removedSubgroups.length ?? 0);
                if (!window.confirm(`적용 대기 중인 v${state.pending?.version} 변경 ${changeCount}건을 모두 취소할까요? 연결된 승인 후보는 다시 검토 대기로 돌아갑니다.`)) return;
                await onDiscardPending();
              }}
            >
              대기 변경 전체 취소
            </AdminActionButton>
          </div>
          {state.diff && (
            <div className="mt-4 grid gap-3 text-xs sm:grid-cols-2">
              <DiffList title="추가 키워드" items={state.diff.addedKeywords.map((item) => `${getKeywordCategoryLabel(item.category)} / ${item.subgroup} / ${item.keyword}`)} />
              <DiffList title="삭제 키워드" items={state.diff.removedKeywords.map((item) => `${getKeywordCategoryLabel(item.category)} / ${item.subgroup} / ${item.keyword}`)} />
              <DiffList title="새 서브그룹" items={state.diff.addedSubgroups.map((item) => `${getKeywordCategoryLabel(item.category)} / ${item.subgroup}`)} />
              <DiffList title="삭제 서브그룹" items={state.diff.removedSubgroups.map((item) => `${getKeywordCategoryLabel(item.category)} / ${item.subgroup}`)} />
            </div>
          )}
        </AdminSurface>
      )}

      <AdminSurface tone="white" className="rounded-2xl p-5">
        <h3 className="text-sm font-bold text-[var(--foreground)]">최근 택소노미 버전</h3>
        <div className="mt-3 space-y-2">
          {state.versions.map((version) => (
            <div key={version.version} className="flex flex-col gap-2 rounded-lg bg-[var(--background)] px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-xs text-[var(--muted)]">
                <span className="font-bold text-[var(--foreground)]">v{version.version}</span>
                {` · ${version.status === "active" ? "활성" : version.status === "pending" ? "적용 대기" : "보관"} · ${version.changeSummary || "변경 요약 없음"}`}
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setViewingVersion(viewingVersion === version.version ? null : version.version)}
                  className="text-xs font-medium text-[var(--color-primary)] hover:underline"
                >
                  {viewingVersion === version.version ? "닫기" : "보기"}
                </button>
                {version.status === "archived" && (
                  <button
                    type="button"
                    disabled={loading}
                    onClick={async () => {
                      const pendingWarning = state.pending
                        ? ` 현재 적용 대기 중인 v${state.pending.version} 변경은 취소됩니다.`
                        : "";
                      if (!window.confirm(`v${version.version}을 다음 적용 버전으로 복원할까요?${pendingWarning} 실제 적용은 다음 통합 수집 성공 후 이루어집니다.`)) return;
                      await onRestoreVersion(version.version);
                    }}
                    className="text-xs font-medium text-[var(--color-primary)] hover:underline disabled:opacity-50"
                  >
                    복원
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
        {viewingVersion !== null && versionTaxonomy.data && (
          <div className="mt-4">
            <TaxonomyViewer
              title={`v${versionTaxonomy.data.version} 택소노미`}
              taxonomy={versionTaxonomy.data.taxonomy}
              baseTaxonomy={versionTaxonomy.data.activeTaxonomy}
            />
          </div>
        )}
        {viewingVersion !== null && versionTaxonomy.loading && (
          <p className="mt-4 text-center text-xs text-[var(--muted)]">택소노미 로딩 중…</p>
        )}
      </AdminSurface>
    </>
  );
}

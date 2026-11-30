"use client";

import { AdminActionButton } from "@/components/admin/AdminChrome";
import { useModalA11y } from "@/hooks/useModalA11y";
import { getKeywordCategoryLabel } from "@/lib/keyword-taxonomy/types";
import { getTaxonomyDiffCount, getTaxonomyDiffLines } from "@/lib/admin-taxonomy-refresh";
import type { RefreshConfirmation } from "./taxonomy-metrics";

export function TaxonomyRefreshModal({
  confirmation,
  onClose,
  onGoToCandidates,
  onConfirm,
}: {
  confirmation: RefreshConfirmation;
  onClose: () => void;
  onGoToCandidates: () => void;
  onConfirm: (stageCode: boolean) => void;
}) {
  const dialogRef = useModalA11y(onClose);

  const confirmationCount = getTaxonomyDiffCount(confirmation.diff);
  const confirmationLines = getTaxonomyDiffLines(confirmation.diff, getKeywordCategoryLabel);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="taxonomy-refresh-title"
        tabIndex={-1}
        className="w-full max-w-2xl rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl focus:outline-none"
      >
        <h2 id="taxonomy-refresh-title" className="text-lg font-bold text-[var(--foreground)]">
          {confirmation.title}
        </h2>
        <p className="mt-2 text-sm text-[var(--muted)]">
          {`추가 ${confirmationCount.added}건 · 삭제 ${confirmationCount.removed}건 · `}
          데이터 수집이 성공한 뒤에만 이 버전이 활성화됩니다.
        </p>
        <div className="mt-4 max-h-72 space-y-1 overflow-y-auto rounded-2xl bg-slate-50 p-4 text-xs text-slate-700">
          {confirmationLines.length > 0 ? (
            confirmationLines.map((line, index) => (
              <p key={`${index}-${line}`} className={line.startsWith("+") ? "text-emerald-700" : "text-red-700"}>
                {line}
              </p>
            ))
          ) : (
            <p className="text-[var(--muted)]">검색 의도나 콘텐츠 템플릿 등 구성 정보가 변경되었습니다.</p>
          )}
        </div>
        {confirmation.isConflict && (
          <p className="mt-3 text-xs text-amber-700">
            코드와 다른 대기 변경입니다. 목록을 확인한 뒤 적용하거나 후보 검토에서 수정하세요.
          </p>
        )}
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <AdminActionButton tone="dark" onClick={onClose}>취소</AdminActionButton>
          {confirmation.isConflict && (
            <AdminActionButton tone="dark" onClick={onGoToCandidates}>
              후보 검토로 이동
            </AdminActionButton>
          )}
          <AdminActionButton
            tone="primary"
            onClick={() => onConfirm(confirmation.kind === "stage-code")}
          >
            변경 적용 및 데이터 갱신
          </AdminActionButton>
        </div>
      </div>
    </div>
  );
}

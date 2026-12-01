"use client";

import { useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, EyeOff, Pencil, Save, X } from "lucide-react";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useUnsavedChanges } from "@/hooks/useUnsavedChanges";
import { useResearchEdit } from "@/components/admin/ResearchEditContext";
import { AdminActionButton, AdminSurface } from "@/components/admin/AdminChrome";
import type { ResearchPage } from "@/lib/research/types";
import { InlineEditToolbarShell, InlineMetaSectionHeader } from "./InlineEditToolbarShell";

interface Props {
  page: ResearchPage;
  verified: boolean;
}

interface EditableResearchMeta {
  title: string;
  subtitle: string;
  description: string;
  hubSummary: string;
  hubHighlightStat: string;
  hubHighlightLabel: string;
  hubHighlightContext: string;
}

const INPUT_CLASS =
  "w-full rounded-xl border border-slate-200 bg-slate-50/40 px-3 py-2 text-sm text-slate-900 focus:border-[var(--color-primary)] focus:outline-none";

function toEditableMeta(page: ResearchPage): EditableResearchMeta {
  return {
    title: page.title,
    subtitle: page.subtitle,
    description: page.description,
    hubSummary: page.hubSummary ?? "",
    hubHighlightStat: page.hubHighlightStat ?? "",
    hubHighlightLabel: page.hubHighlightLabel ?? "",
    hubHighlightContext: page.hubHighlightContext ?? "",
  };
}

export function InlineResearchEditButton({ page, verified: initialVerified }: Props) {
  const isAdmin = useAdminAuth();
  const { isEditMode, setIsEditMode } = useResearchEdit();
  const router = useRouter();

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [metaCollapsed, setMetaCollapsed] = useState(false);
  const [verified, setVerified] = useState(initialVerified);
  const [verifying, setVerifying] = useState(false);
  const [meta, setMeta] = useState<EditableResearchMeta>(() => toEditableMeta(page));
  const hasMetaChanges = JSON.stringify(meta) !== JSON.stringify(toEditableMeta(page));
  const confirmLeave = useUnsavedChanges((isEditMode && hasMetaChanges) || saving);

  const patchMeta = (patch: Partial<EditableResearchMeta>) =>
    setMeta((prev) => ({ ...prev, ...patch }));

  const handleReset = () => {
    setMeta(toEditableMeta(page));
    setSaveError(null);
  };

  const handleExit = () => {
    if (hasMetaChanges && !confirmLeave()) return;
    handleReset();
    setIsEditMode(false);
  };

  const handleVerify = useCallback(
    async (nextVerified: boolean) => {
      setVerifying(true);
      setSaveError(null);
      try {
        const { adminMutateJson } = await import("@/lib/admin-fetch");
        await adminMutateJson(
          `/api/admin/research/${page.slug}`,
          "PATCH",
          { verified: nextVerified },
          "저장에 실패했어요",
        );
        setVerified(nextVerified);
        setNotice(nextVerified ? "검증 완료 — 이 페이지가 공개됩니다." : "비공개 처리됐습니다.");
        router.refresh();
      } catch (err) {
        setSaveError(err instanceof Error ? err.message : "저장에 실패했어요");
      } finally {
        setVerifying(false);
      }
    },
    [page.slug, router],
  );

  const handleSaveMeta = useCallback(async () => {
    setSaving(true);
    setSaveError(null);
    try {
      const { adminMutateJson } = await import("@/lib/admin-fetch");
      await adminMutateJson(
        `/api/admin/research/${page.slug}`,
        "PUT",
        {
          ...page,
          title: meta.title,
          subtitle: meta.subtitle,
          description: meta.description,
          hubSummary: meta.hubSummary.trim() || undefined,
          hubHighlightStat: meta.hubHighlightStat.trim() || undefined,
          hubHighlightLabel: meta.hubHighlightLabel.trim() || undefined,
          hubHighlightContext: meta.hubHighlightContext.trim() || undefined,
        },
        "저장에 실패했어요",
      );
      setNotice("저장 완료. 페이지를 새로고침합니다.");
      setIsEditMode(false);
      router.refresh();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "저장에 실패했어요");
    } finally {
      setSaving(false);
    }
  }, [page, meta, router, setIsEditMode]);

  if (!isAdmin) return null;

  return (
    <>
      <InlineEditToolbarShell
        title="연구 자료 편집 도구"
        pillLabel="관리자"
        topClass="top-[76px]"
        maxWidthClass="max-w-4xl"
        resizeKey={`${isEditMode}-${Boolean(notice)}-${Boolean(saveError)}`}
        actions={
          <>
            {verified ? (
              <AdminActionButton
                type="button"
                onClick={() => handleVerify(false)}
                disabled={verifying}
                tone="ghost"
                className="rounded-full bg-emerald-500/20 px-3 text-emerald-300 hover:bg-red-500/20 hover:text-red-300"
              >
                <CheckCircle2 size={14} />
                {verifying ? "처리 중..." : "공개 중"}
              </AdminActionButton>
            ) : (
              <AdminActionButton
                type="button"
                onClick={() => handleVerify(true)}
                disabled={verifying}
                tone="ghost"
                className="rounded-full bg-amber-500/20 px-3 text-amber-300 hover:bg-emerald-500/20 hover:text-emerald-300"
              >
                <EyeOff size={14} />
                {verifying ? "처리 중..." : "검증 완료"}
              </AdminActionButton>
            )}

            {isEditMode ? (
              <>
                <AdminActionButton
                  type="button"
                  onClick={handleSaveMeta}
                  disabled={saving}
                  tone="primary"
                  className="rounded-full px-4"
                >
                  <Save size={14} />
                  {saving ? "저장 중..." : "메타 저장"}
                </AdminActionButton>
                <AdminActionButton
                  type="button"
                  onClick={handleExit}
                  disabled={saving}
                  tone="ghost"
                  className="rounded-full bg-white/10 px-4 text-white hover:bg-white/15"
                >
                  <X size={14} />
                  편집 종료
                </AdminActionButton>
              </>
            ) : (
              <AdminActionButton
                type="button"
                onClick={() => setIsEditMode(true)}
                tone="primary"
                className="rounded-full px-4"
              >
                <Pencil size={14} />
                편집 모드
              </AdminActionButton>
            )}
          </>
        }
        belowBar={
          (notice || saveError) ? (
            <>
              {notice && (
                <p role="status" className="border-t border-sky-300/20 bg-sky-950/90 px-4 py-2.5 text-sm text-sky-100">
                  {notice}
                </p>
              )}
              {saveError && (
                <p role="alert" className="border-t border-red-300/30 bg-red-950 px-4 py-2.5 text-sm text-red-100">
                  {saveError}
                </p>
              )}
            </>
          ) : undefined
        }
      />

      {isEditMode && (
        <div className="border-b border-slate-200 bg-slate-50/90 px-4 py-6">
          <div className="mx-auto max-w-4xl space-y-4">
            <AdminSurface tone="white" className="rounded-2xl p-4 md:p-6">
              <div className="mb-4">
                <InlineMetaSectionHeader
                  title="페이지 메타"
                  collapsed={metaCollapsed}
                  onToggleCollapsed={() => setMetaCollapsed((v) => !v)}
                  onReset={handleReset}
                  resetLabel="되돌리기"
                />
              </div>
              {!metaCollapsed && (
                <div className="space-y-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">제목</label>
                    <input
                      value={meta.title}
                      onChange={(e) => patchMeta({ title: e.target.value })}
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">부제</label>
                    <input
                      value={meta.subtitle}
                      onChange={(e) => patchMeta({ subtitle: e.target.value })}
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">설명 (SEO meta description)</label>
                    <textarea
                      value={meta.description}
                      onChange={(e) => patchMeta({ description: e.target.value })}
                      rows={3}
                      className={`${INPUT_CLASS} resize-y`}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">허브 카드 설명</label>
                    <textarea
                      value={meta.hubSummary}
                      onChange={(e) => patchMeta({ hubSummary: e.target.value })}
                      rows={2}
                      placeholder="research 허브 목록 카드에 노출할 짧은 설명"
                      className={`${INPUT_CLASS} resize-y`}
                    />
                  </div>
                  <div className="grid gap-3 md:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">허브 하이라이트 수치</label>
                      <input
                        value={meta.hubHighlightStat}
                        onChange={(e) => patchMeta({ hubHighlightStat: e.target.value })}
                        placeholder="예: 89%"
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">허브 하이라이트 라벨</label>
                      <input
                        value={meta.hubHighlightLabel}
                        onChange={(e) => patchMeta({ hubHighlightLabel: e.target.value })}
                        placeholder="예: 시술 후 1주 내 통증 없음"
                        className={INPUT_CLASS}
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">허브 하이라이트 보조 문구</label>
                    <textarea
                      value={meta.hubHighlightContext}
                      onChange={(e) => patchMeta({ hubHighlightContext: e.target.value })}
                      rows={2}
                      placeholder="예: 통증은 대개 빠르게 줄어듭니다"
                      className={`${INPUT_CLASS} resize-y`}
                    />
                  </div>
                </div>
              )}
            </AdminSurface>

            <p className="text-center text-xs text-slate-500">
              논문 내용은 각 카드 우측 상단의 <strong>편집</strong> 버튼으로 수정하세요.
            </p>
          </div>
        </div>
      )}
    </>
  );
}

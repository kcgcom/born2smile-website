"use client";

import { Fragment, useCallback, useLayoutEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Pencil,
  Copy,
  Trash2,
  ChevronUp,
  ChevronDown,
  Plus,
  Check,
  X,
  ImageOff,
} from "lucide-react";
import { adminMutateJson } from "@/lib/admin-fetch";
import { useUnsavedChanges } from "@/hooks/useUnsavedChanges";
import type { BlogBlock, BlogCategorySlug, BlogCitation } from "@/lib/blog/types";
import { getBlogCitations } from "@/lib/blog/citations";
import { blogPostUpdateSchema } from "@/lib/blog-validation";
import {
  duplicateBlogBlockAt,
  insertBlogBlocks,
  prepareBlockConversion,
  replaceBlogBlock,
} from "@/lib/blog/block-editing";
import { computeHeadingIds, renderSingleBlock } from "./BlogPostRenderer";
import { useBlogEditContext } from "./BlogEditProvider";
import { ResearchBlockNotice } from "./ResearchBlockNotice";
import {
  BLOCK_OPTIONS,
  BlockEditorRenderer,
  makeDefaultBlock,
  trimBlockForSave,
} from "./block-editors";

export interface InlineBlocksPostMeta {
  slug: string;
  title: string;
  subtitle: string;
  excerpt: string;
  category: BlogCategorySlug;
  tags: string[];
  date: string;
}

export default function InlineBlocksEditorSession({ post }: { post: InlineBlocksPostMeta }) {
  const router = useRouter();
  const { blocks, setBlocks, researchNotices, beginSave, endSave, isSaving } = useBlogEditContext();
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  useUnsavedChanges(editingIndex !== null || saving);

  const { slug } = post;
  const inflightRef = useRef(false);

  const saveToApi = useCallback(
    async (newBlocks: BlogBlock[]) => {
      if (inflightRef.current || !beginSave()) return;
      inflightRef.current = true;
      setSaving(true);
      setSaveError(null);
      try {
        const validation = blogPostUpdateSchema.safeParse({ blocks: newBlocks });
        if (!validation.success) throw new Error(validation.error.issues[0].message);
        // Inline editing changes the body only. Preserve draft/published state,
        // dates and metadata; publication belongs to the explicit publish action.
        await adminMutateJson(
          `/api/admin/blog-posts/${slug}`,
          "PUT",
          { blocks: newBlocks },
          "저장에 실패했어요",
        );
        setBlocks(newBlocks);
        setEditingIndex(null);
        router.refresh();
      } catch (err) {
        setSaveError(err instanceof Error ? err.message : "저장에 실패했어요");
      } finally {
        setSaving(false);
        inflightRef.current = false;
        endSave();
      }
    },
    [slug, router, setBlocks, beginSave, endSave],
  );

  const headingIds = computeHeadingIds(blocks);
  const references = getBlogCitations(blocks);

  const handleSave = (index: number, updated: BlogBlock[]) => {
    try {
      return saveToApi(replaceBlogBlock(blocks, index, updated));
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "블록을 변환하지 못했습니다.");
    }
  };

  const canChangeStructure = () => {
    if (editingIndex === null && !isSaving) return true;
    setSaveError("현재 블록을 저장하거나 취소한 뒤 다른 블록을 편집·추가·이동해 주세요.");
    return false;
  };

  const handleDelete = (index: number) => {
    if (!canChangeStructure()) return;
    if (!confirm("이 블록을 삭제할까요?")) return;
    void saveToApi(blocks.filter((_, i) => i !== index));
  };

  const handleMove = (index: number, dir: "up" | "down") => {
    if (!canChangeStructure()) return;
    const target = dir === "up" ? index - 1 : index + 1;
    if (target < 0 || target >= blocks.length) return;
    const nb = [...blocks];
    [nb[index], nb[target]] = [nb[target], nb[index]];
    void saveToApi(nb);
  };

  const handleAddAfter = (afterIndex: number, newBlock: BlogBlock) => {
    if (!canChangeStructure()) return;
    try {
      return saveToApi(insertBlogBlocks(blocks, afterIndex + 1, [newBlock]));
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "블록을 추가하지 못했습니다.");
    }
  };

  return (
    <div className="space-y-10">
      {saveError && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {saveError}
        </div>
      )}

      {blocks.map((block, index) => (
        <AdminBlockWrapper
          key={`${block.type}-${index}`}
          block={block}
          post={post}
          index={index}
          totalBlocks={blocks.length}
          headingId={headingIds[index]}
          references={references}
          researchNotices={researchNotices}
          isEditing={editingIndex === index}
          saving={saving || isSaving}
          onStartEdit={() => {
            if (canChangeStructure()) setEditingIndex(index);
          }}
          onCancelEdit={() => setEditingIndex(null)}
          onSave={(updated) => handleSave(index, updated)}
          onDelete={() => handleDelete(index)}
          onDuplicate={() => {
            if (!canChangeStructure()) return;
            try {
              void saveToApi(duplicateBlogBlockAt(blocks, index));
            } catch (error) {
              setSaveError(error instanceof Error ? error.message : "블록을 복제하지 못했습니다.");
            }
          }}
          onMoveUp={() => handleMove(index, "up")}
          onMoveDown={() => handleMove(index, "down")}
          onAddAfter={(nb) => handleAddAfter(index, nb)}
        />
      ))}

      <div className="flex justify-center pt-2">
        <AddBlockButton
          onAdd={(nb) => handleAddAfter(blocks.length - 1, nb)}
          saving={saving || isSaving}
        />
      </div>
    </div>
  );
}

// ─── AdminBlockWrapper ────────────────────────────────────────────────────────

interface AdminBlockWrapperProps {
  references: BlogCitation[];
  researchNotices: Record<string, string>;
  block: BlogBlock;
  post: InlineBlocksPostMeta;
  index: number;
  totalBlocks: number;
  headingId?: string;
  isEditing: boolean;
  saving: boolean;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onSave: (updated: BlogBlock[]) => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onAddAfter: (newBlock: BlogBlock) => void;
}

function AdminBlockWrapper({
  references,
  researchNotices,
  block,
  post,
  index,
  totalBlocks,
  headingId,
  isEditing,
  saving,
  onStartEdit,
  onCancelEdit,
  onSave,
  onDelete,
  onDuplicate,
  onMoveUp,
  onMoveDown,
  onAddAfter,
}: AdminBlockWrapperProps) {
  const [hovered, setHovered] = useState(false);
  const [showAddMenu, setShowAddMenu] = useState(false);

  return (
    <div
      className="relative"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => {
        setHovered(false);
        setShowAddMenu(false);
      }}
    >
      {(hovered || isEditing) && (
        <div className="absolute -top-3 right-0 z-20 flex items-center gap-1">
          {!isEditing && (
            <>
              <button
                type="button"
                onClick={onStartEdit}
                disabled={saving}
                className="flex items-center gap-1 rounded-full bg-gray-800 px-2.5 py-1 text-xs font-medium text-white shadow hover:bg-gray-700 disabled:opacity-50"
              >
                <Pencil size={10} />
                수정
              </button>
              <button
                type="button"
                onClick={onMoveUp}
                disabled={index === 0 || saving}
                className="flex h-6 w-6 items-center justify-center rounded-full bg-white shadow hover:bg-gray-100 disabled:opacity-30"
                title="위로 이동"
              >
                <ChevronUp size={12} />
              </button>
              <button
                type="button"
                onClick={onMoveDown}
                disabled={index === totalBlocks - 1 || saving}
                className="flex h-6 w-6 items-center justify-center rounded-full bg-white shadow hover:bg-gray-100 disabled:opacity-30"
                title="아래로 이동"
              >
                <ChevronDown size={12} />
              </button>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowAddMenu((v) => !v)}
                  disabled={saving}
                  className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-gray-600 shadow hover:bg-gray-100"
                  title="아래에 블록 추가"
                >
                  <Plus size={12} />
                </button>
                {showAddMenu && (
                  <BlockTypeMenu
                    onSelect={(nb) => {
                      setShowAddMenu(false);
                      onAddAfter(nb);
                    }}
                    className="absolute right-0 top-full mt-1"
                  />
                )}
              </div>
              <button
                type="button"
                onClick={onDuplicate}
                disabled={saving}
                className="flex h-6 items-center gap-1 rounded-full bg-white px-2.5 text-gray-600 shadow hover:bg-gray-100 disabled:opacity-30"
                title="복제"
              >
                <Copy size={11} />
                <span className="text-[11px]">복제</span>
              </button>
              <button
                type="button"
                onClick={onDelete}
                disabled={saving}
                className="flex h-6 w-6 items-center justify-center rounded-full bg-red-50 text-red-500 shadow hover:bg-red-100"
                title="삭제"
              >
                <Trash2 size={11} />
              </button>
            </>
          )}
        </div>
      )}

      <ResearchBlockNotice block={block} notices={researchNotices} />
      <div
        className={`rounded-xl transition-all ${
          isEditing
            ? "ring-2 ring-blue-400 ring-offset-2"
            : hovered
              ? "ring-1 ring-gray-200 ring-offset-1"
              : ""
        }`}
      >
        {isEditing ? (
          <div className="rounded-xl bg-gray-50 p-4">
            <BlockEditSession
              index={index}
              block={block}
              post={post}
              saving={saving}
              onSave={onSave}
              onCancel={onCancelEdit}
            />
          </div>
        ) : (
          <div
            onClick={onStartEdit}
            className={hovered ? "cursor-pointer" : ""}
          >
            {block.type === "image" && block.hidden ? (
              <div className="rounded-xl border border-dashed border-amber-300 bg-amber-50 px-4 py-5 text-sm text-amber-800">
                <div className="flex items-center gap-2 font-medium">
                  <ImageOff size={16} />
                  숨김 처리된 이미지
                </div>
                <p className="mt-1 break-all text-xs text-amber-700">
                  {block.src || "이미지 경로 없음"}
                </p>
              </div>
            ) : (
              renderSingleBlock(block, headingId, references)
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── BlockEditSession ─────────────────────────────────────────────────────────

function prepareDraftBlockForSave(block: BlogBlock): BlogBlock {
  const trimmed = trimBlockForSave(block);
  if (trimmed.type === "table") {
    const expectedCols = trimmed.headers.length;
    if (
      trimmed.headers.some((header) => !header)
      || trimmed.rows.some((row) => row.length !== expectedCols || row.some((cell) => !cell))
    ) {
      throw new Error("표의 모든 헤더와 셀을 입력해 주세요.");
    }
  }
  return trimmed;
}

function BlockEditSession({
  index,
  block,
  post,
  saving,
  onSave,
  onCancel,
}: {
  index: number;
  block: BlogBlock;
  post: InlineBlocksPostMeta;
  saving: boolean;
  onSave: (blocks: BlogBlock[]) => void;
  onCancel: () => void;
}) {
  const { registerBlockDraft } = useBlogEditContext();
  const [draft, setDraft] = useState(block);
  const [prefix, setPrefix] = useState<BlogBlock[]>([]);
  const [uploading, setUploading] = useState(false);
  const [draftError, setDraftError] = useState<string | null>(null);

  useLayoutEffect(
    () =>
      registerBlockDraft(index, () => {
        if (uploading) throw new Error("이미지 업로드가 끝난 뒤 저장해 주세요.");
        return [...prefix, prepareDraftBlockForSave(draft)];
      }),
    [registerBlockDraft, index, prefix, draft, uploading],
  );

  const currentOption = BLOCK_OPTIONS.find((option) => option.type === draft.type);

  return (
    <fieldset disabled={saving} className="min-w-0 border-0 p-0">
      <p className="mb-3 text-xs font-medium text-gray-500">
        {currentOption?.label ?? draft.type} 수정 · 저장 전에는 반영되지 않습니다
      </p>
      {draftError && (
        <p role="alert" className="mb-3 text-sm text-red-700">
          {draftError}
        </p>
      )}
      {prefix.length > 0 && (
        <div className="mb-4 rounded-lg border border-blue-100 bg-white p-3">
          <p className="mb-2 text-xs text-gray-500">
            질문은 별도 소제목으로 보존됩니다. 아래 내용과 함께 저장됩니다.
          </p>
          {prefix.map((item, itemIdx) => (
            <Fragment key={itemIdx}>{renderSingleBlock(item)}</Fragment>
          ))}
        </div>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (uploading) {
            setDraftError("이미지 업로드가 끝난 뒤 저장해 주세요.");
            return;
          }
          setDraftError(null);
          try {
            onSave([...prefix, prepareDraftBlockForSave(draft)]);
          } catch (error) {
            setDraftError(error instanceof Error ? error.message : "입력 내용을 확인해 주세요.");
          }
        }}
      >
        <div className="mb-3">
          <label className="mb-1 block text-xs font-medium uppercase tracking-wide text-gray-400">
            블록 타입
          </label>
          <select
            value={draft.type}
            disabled={saving || uploading}
            aria-label="블록 타입"
            onChange={(e) => {
              const nextType = e.target.value as BlogBlock["type"];
              const result = prepareBlockConversion(draft, nextType, makeDefaultBlock);
              if (result.warning && !window.confirm(result.warning)) return;
              setDraftError(null);
              setPrefix((prev) => [...prev, ...result.blocks.slice(0, -1)]);
              setDraft(result.blocks[result.blocks.length - 1]);
            }}
            className="w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 focus:border-blue-400 focus:outline-none disabled:opacity-50"
          >
            {BLOCK_OPTIONS.map((option) => (
              <option key={option.type} value={option.type}>
                {option.label} · {option.desc}
              </option>
            ))}
          </select>
        </div>

        <BlockEditorRenderer
          block={draft}
          idx={index}
          onChange={setDraft}
          disabled={saving}
          uploadContext={{ category: post.category, slug: post.slug }}
          onUploadingChange={setUploading}
        />

        <div className="mt-4 flex items-center gap-2">
          <button
            type="submit"
            disabled={saving || uploading}
            className="flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            <Check size={14} />
            {saving ? "저장 중..." : "저장"}
          </button>
          <button
            type="button"
            onClick={onCancel}
            disabled={saving}
            className="flex items-center gap-1.5 rounded-lg bg-white px-4 py-2 text-sm font-medium text-gray-600 ring-1 ring-gray-200 hover:bg-gray-50 disabled:opacity-50"
          >
            <X size={14} />
            취소
          </button>
        </div>
      </form>
    </fieldset>
  );
}

// ─── BlockTypeMenu & AddBlockButton ───────────────────────────────────────────

function BlockTypeMenu({
  onSelect,
  className = "",
}: {
  onSelect: (block: BlogBlock) => void;
  className?: string;
}) {
  return (
    <div className={`z-30 w-44 rounded-xl border border-gray-200 bg-white py-1 shadow-lg ${className}`}>
      {BLOCK_OPTIONS.map(({ type, label, desc }) => (
        <button
          key={type}
          type="button"
          onClick={() => onSelect(makeDefaultBlock(type))}
          className="flex w-full items-center justify-between px-4 py-2.5 text-left hover:bg-gray-50"
        >
          <span className="text-sm font-medium text-gray-800">{label}</span>
          <span className="text-xs text-gray-400">{desc}</span>
        </button>
      ))}
    </div>
  );
}

function AddBlockButton({ onAdd, saving }: { onAdd: (block: BlogBlock) => void; saving: boolean }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        disabled={saving}
        className="flex items-center gap-1.5 rounded-full border border-dashed border-gray-300 px-4 py-2 text-sm text-gray-500 hover:border-gray-400 hover:text-gray-700 disabled:opacity-50"
      >
        <Plus size={14} />
        블록 추가
      </button>
      {open && (
        <BlockTypeMenu
          onSelect={(nb) => {
            setOpen(false);
            onAdd(nb);
          }}
          className="absolute left-1/2 top-full mt-1 -translate-x-1/2"
        />
      )}
    </div>
  );
}

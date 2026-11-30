"use client";

import type { BlogBlock, BlogCategorySlug } from "@/lib/blog/types";
import { inputClass } from "./shared";
import { ImageBlockEditor } from "./ImageBlockEditor";
import { TableBlockEditor } from "./TableBlockEditor";
import { RelatedLinkEditor } from "./RelatedLinkEditor";
import { CitationFields } from "@/components/blog/CitationFields";

interface BlockEditorRendererProps {
  block: BlogBlock;
  idx: number;
  onChange: (block: BlogBlock) => void;
  hasError?: boolean;
  disabled?: boolean;
  uploadContext?: { category: BlogCategorySlug; slug: string };
  onUploadingChange?: (uploading: boolean) => void;
}

export function BlockEditorRenderer({
  block,
  idx,
  onChange,
  hasError = false,
  disabled = false,
  uploadContext,
  onUploadingChange,
}: BlockEditorRendererProps) {
  switch (block.type) {
    case "heading":
      return (
        <div className="space-y-2">
          <select
            value={block.level}
            onChange={(e) => onChange({ ...block, level: Number(e.target.value) as 2 | 3 })}
            className={inputClass(false)}
            aria-label={`블록 ${idx + 1} 제목 수준`}
          >
            <option value={2}>H2</option>
            <option value={3}>H3</option>
          </select>
          <input
            type="text"
            value={block.text}
            onChange={(e) => onChange({ ...block, text: e.target.value })}
            placeholder="제목 텍스트"
            className={inputClass(hasError)}
            aria-label={`블록 ${idx + 1} 제목 텍스트`}
          />
        </div>
      );
    case "paragraph":
      return (
        <div className="space-y-2">
          <textarea
            value={block.text}
            onChange={(e) => onChange({ ...block, text: e.target.value })}
            rows={5}
            placeholder="문단 내용"
            className={`${inputClass(hasError)} resize-y`}
            aria-label={`블록 ${idx + 1} 문단 텍스트`}
          />
          <CitationFields
            text={block.text}
            citations={block.citations}
            onChange={(citations) => onChange({ ...block, citations })}
            disabled={disabled}
          />
        </div>
      );
    case "list":
      return (
        <div className="space-y-2">
          <select
            value={block.style}
            onChange={(e) => onChange({ ...block, style: e.target.value as "bullet" | "number" })}
            className={inputClass(false)}
            aria-label={`블록 ${idx + 1} 리스트 스타일`}
          >
            <option value="bullet">불릿 리스트</option>
            <option value="number">번호 리스트</option>
          </select>
          {block.items.map((item, itemIdx) => (
            <div key={itemIdx} className="flex items-center gap-2">
              <input
                type="text"
                value={item}
                onChange={(e) => {
                  const items = block.items.map((current, i) => (i === itemIdx ? e.target.value : current));
                  onChange({ ...block, items });
                }}
                placeholder={`목록 항목 ${itemIdx + 1}`}
                className={inputClass(hasError)}
                aria-label={`블록 ${idx + 1} 목록 항목 ${itemIdx + 1}`}
              />
              {block.items.length > 2 && (
                <button
                  type="button"
                  onClick={() => {
                    const items = block.items.filter((_, i) => i !== itemIdx);
                    onChange({ ...block, items });
                  }}
                  className="shrink-0 rounded px-2 py-2 text-xs text-red-500 hover:bg-red-50"
                >
                  삭제
                </button>
              )}
            </div>
          ))}
          {block.items.length < 10 && (
            <button
              type="button"
              onClick={() => onChange({ ...block, items: [...block.items, ""] })}
              className="rounded-lg border border-dashed border-[var(--border)] px-3 py-2 text-sm text-[var(--muted)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]"
            >
              + 목록 항목 추가
            </button>
          )}
        </div>
      );
    case "faq":
      return (
        <div className="space-y-2">
          <input
            type="text"
            value={block.question}
            onChange={(e) => onChange({ ...block, question: e.target.value })}
            placeholder="질문을 입력하세요"
            className={inputClass(hasError)}
            aria-label={`블록 ${idx + 1} FAQ 질문`}
          />
          <textarea
            value={block.answer}
            onChange={(e) => onChange({ ...block, answer: e.target.value })}
            rows={4}
            placeholder="답변을 입력하세요"
            className={`${inputClass(hasError)} resize-y`}
            aria-label={`블록 ${idx + 1} FAQ 답변`}
          />
          <CitationFields
            text={block.answer}
            citations={block.citations}
            onChange={(citations) => onChange({ ...block, citations })}
            disabled={disabled}
          />
        </div>
      );
    case "relatedLinks":
      return (
        <div className="space-y-3">
          {block.items.map((item, itemIdx) => (
            <RelatedLinkEditor
              key={itemIdx}
              item={item}
              canRemove={block.items.length > 1}
              onRemove={() => {
                const items = block.items.filter((_, i) => i !== itemIdx);
                onChange({ ...block, items });
              }}
              onChange={(nextItem) => {
                const items = block.items.map((current, i) => (i === itemIdx ? nextItem : current));
                onChange({ ...block, items });
              }}
            />
          ))}
          {block.items.length < 6 && (
            <button
              type="button"
              onClick={() =>
                onChange({
                  ...block,
                  items: [...block.items, { title: "", href: "", description: "" }],
                })
              }
              className="rounded-lg border border-dashed border-[var(--border)] px-3 py-2 text-sm text-[var(--muted)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]"
            >
              + 관련 링크 추가
            </button>
          )}
        </div>
      );
    case "image":
      return (
        <ImageBlockEditor
          block={block}
          idx={idx}
          onChange={onChange}
          hasError={hasError}
          disabled={disabled}
          uploadContext={uploadContext}
          onUploadingChange={onUploadingChange}
        />
      );
    case "table":
      return (
        <TableBlockEditor
          block={block}
          onChange={onChange}
          hasError={hasError}
        />
      );
    case "researchCallout":
      return (
        <div className="space-y-2">
          <input
            type="text"
            value={block.title}
            onChange={(e) => onChange({ ...block, title: e.target.value })}
            placeholder="자료 제목"
            className={inputClass(hasError)}
            aria-label={`블록 ${idx + 1} 연구 자료 제목`}
          />
          <textarea
            value={block.description}
            onChange={(e) => onChange({ ...block, description: e.target.value })}
            rows={3}
            placeholder="자료 설명"
            className={`${inputClass(hasError)} resize-y`}
            aria-label={`블록 ${idx + 1} 연구 자료 설명`}
          />
          <input
            type="text"
            value={block.href}
            onChange={(e) => onChange({ ...block, href: e.target.value })}
            placeholder="자료 URL"
            className={inputClass(hasError)}
            aria-label={`블록 ${idx + 1} 연구 자료 URL`}
          />
          <input
            type="text"
            value={block.linkText}
            onChange={(e) => onChange({ ...block, linkText: e.target.value })}
            placeholder="링크 버튼 문구"
            className={inputClass(hasError)}
            aria-label={`블록 ${idx + 1} 연구 자료 링크 문구`}
          />
        </div>
      );
    default:
      return null;
  }
}

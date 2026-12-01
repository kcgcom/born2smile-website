"use client";

import { useEffect, useRef, useState } from "react";
import type { BlogBlock, BlogCategorySlug } from "@/lib/blog/types";
import { uploadBlogImage } from "@/lib/blog/upload-image";
import { inputClass } from "./shared";

export function ImageBlockEditor({
  block,
  idx,
  onChange,
  hasError,
  disabled = false,
  uploadContext,
  onUploadingChange,
}: {
  block: Extract<BlogBlock, { type: "image" }>;
  idx: number;
  onChange: (block: BlogBlock) => void;
  hasError: boolean;
  disabled?: boolean;
  uploadContext?: { category: BlogCategorySlug; slug: string };
  onUploadingChange?: (uploading: boolean) => void;
}) {
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const blockRef = useRef(block);
  const onChangeRef = useRef(onChange);
  const onUploadingChangeRef = useRef(onUploadingChange);
  const uploadingRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    blockRef.current = block;
  }, [block]);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    onUploadingChangeRef.current = onUploadingChange;
  }, [onUploadingChange]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (uploadingRef.current) {
        uploadingRef.current = false;
        onUploadingChangeRef.current?.(false);
      }
    };
  }, []);

  const handleUpload = async (file: File) => {
    if (disabled || uploadingRef.current) return;
    uploadingRef.current = true;
    setUploading(true);
    onUploadingChangeRef.current?.(true);
    setUploadError(null);
    const result = await uploadBlogImage(file, uploadContext);
    if (!mountedRef.current) return;
    uploadingRef.current = false;
    setUploading(false);
    onUploadingChangeRef.current?.(false);
    if (!result.ok) {
      setUploadError(result.error);
      return;
    }
    onChangeRef.current({
      ...blockRef.current,
      src: result.data.url,
      width: result.data.width && result.data.height ? result.data.width : undefined,
      height: result.data.width && result.data.height ? result.data.height : undefined,
    });
  };

  return (
    <div className="space-y-2">
      <div
        onDragOver={(e) => {
          if (disabled || uploading) return;
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          if (disabled || uploading) return;
          e.preventDefault();
          setDragging(false);
          const file = e.dataTransfer.files[0];
          if (file) void handleUpload(file);
        }}
        className={[
          "flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed py-5 text-sm transition-colors",
          dragging
            ? "border-[var(--color-primary)] bg-blue-50"
            : "border-[var(--border)] bg-[var(--background)]",
        ].join(" ")}
      >
        {uploading ? (
          <span className="text-[var(--muted)]">최적화 중…</span>
        ) : (
          <>
            <span className="text-[var(--muted)]">파일을 드래그하거나</span>
            <label className="cursor-pointer rounded-md bg-[var(--color-primary)] px-3 py-1.5 text-xs font-medium text-white hover:opacity-90">
              파일 선택
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="sr-only"
                disabled={uploading || disabled}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleUpload(file);
                  e.target.value = "";
                }}
              />
            </label>
            <span className="text-xs text-[var(--muted)]">JPG · PNG · WebP는 1200×1200 WebP로 자동 최적화 · GIF는 원본 유지 · 최대 5MB</span>
          </>
        )}
        {block.src && !uploading && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={block.src}
            alt={block.alt || "미리보기"}
            className="mt-2 max-h-40 rounded object-contain"
          />
        )}
      </div>
      {uploadError && <p className="text-xs text-red-500">{uploadError}</p>}
      <input
        type="text"
        value={block.src}
        onChange={(e) => onChange({
          ...block,
          src: e.target.value,
          width: undefined,
          height: undefined,
        })}
        placeholder="또는 이미지 URL 직접 입력"
        className={inputClass(hasError)}
        aria-label={`블록 ${idx + 1} 이미지 URL`}
      />
      <input
        type="text"
        value={block.alt}
        onChange={(e) => onChange({ ...block, alt: e.target.value })}
        placeholder={block.decorative ? "장식용 이미지는 비워둡니다" : "이미지 대체 텍스트 (정보성 이미지일 때 필수)"}
        disabled={block.decorative ?? false}
        className={inputClass(hasError)}
        aria-label={`블록 ${idx + 1} 이미지 대체 텍스트`}
      />
      {!block.decorative && block.alt.trim().length < 2 && (
        <p className="text-xs text-amber-600">대체 텍스트는 선택사항이지만, 정보성 이미지라면 입력하는 편이 좋습니다.</p>
      )}
      <textarea
        value={block.caption ?? ""}
        onChange={(e) => onChange({ ...block, caption: e.target.value })}
        rows={2}
        placeholder="이미지 캡션 (선택)"
        className={`${inputClass(false)} resize-y`}
        aria-label={`블록 ${idx + 1} 이미지 캡션`}
      />
      <label className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--foreground)]">
        <input
          type="checkbox"
          checked={block.decorative ?? false}
          onChange={(e) => onChange({ ...block, decorative: e.target.checked, alt: e.target.checked ? "" : block.alt })}
          className="h-4 w-4 rounded border-[var(--border)]"
        />
        <span>장식용 이미지로 처리</span>
      </label>
      <label className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--foreground)]">
        <input
          type="checkbox"
          checked={block.hidden ?? false}
          onChange={(e) => onChange({ ...block, hidden: e.target.checked })}
          className="h-4 w-4 rounded border-[var(--border)]"
        />
        <span>이 이미지를 본문에서 숨기기</span>
      </label>
    </div>
  );
}

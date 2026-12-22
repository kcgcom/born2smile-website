"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { renderBlocks } from "@/components/blog/BlogPostRenderer";
import type { RevisionContent } from "@/lib/content-revisions";
import {
  diffBlocks,
  diffTokens,
  getMetadataDiffs,
  groupUnchangedBlocks,
  type TokenDiff,
} from "@/lib/revision-diff";
import type { BlogBlock } from "@/lib/blog/types";

function TokenHighlightedText({ tokens, mode }: { tokens: TokenDiff[]; mode: "before" | "after" }) {
  return (
    <>
      {tokens.map((token, index) => {
        if (token.kind === "equal") return <span key={index}>{token.text}</span>;
        if (mode === "before" && token.kind === "removed") {
          return (
            <mark key={index} className="rounded bg-rose-200/80 px-0.5 text-rose-950 line-through">
              {token.text}
            </mark>
          );
        }
        if (mode === "after" && token.kind === "added") {
          return (
            <mark key={index} className="rounded bg-emerald-200/80 px-0.5 font-medium text-emerald-950">
              {token.text}
            </mark>
          );
        }
        return null;
      })}
    </>
  );
}

function UnchangedBlocksRun({ blocks }: { blocks: BlogBlock[] }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded(prev => !prev)}
        className="flex min-h-11 w-full items-center justify-between gap-2 px-3.5 py-2 text-left text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-700 sm:min-h-9"
      >
        <span className="flex items-center gap-1.5">
          {expanded ? <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" /> : <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />}
          변경 없는 {blocks.length}개 블록 {expanded ? "접기" : "펼치기"}
        </span>
      </button>
      {expanded && (
        <div className="space-y-4 border-t border-slate-200 bg-white/80 p-3.5 text-slate-600 sm:p-4">
          {renderBlocks(blocks)}
        </div>
      )}
    </div>
  );
}

function ModifiedBlockCard({ before, after }: { before: BlogBlock; after: BlogBlock }) {
  const isTextPair =
    (before.type === "paragraph" && after.type === "paragraph") ||
    (before.type === "heading" && after.type === "heading");

  if (isTextPair) {
    const tokens = diffTokens(before.text, after.text);
    const headingTag = before.type === "heading" ? `소제목 (H${before.level})` : "본문";
    return (
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 bg-slate-50 px-3.5 py-1.5 text-[11px] font-semibold text-slate-600">
          수정됨 · {headingTag}
        </div>
        <div className="grid grid-cols-1 gap-2.5 p-3.5 sm:p-4 lg:grid-cols-2 lg:gap-3">
          <div className="rounded-lg border border-rose-200/80 bg-rose-50/70 px-3 py-2.5 text-sm leading-6 text-slate-800">
            <span className="mb-1 inline-block rounded bg-rose-100 px-1.5 py-0.5 text-[11px] font-semibold text-rose-900">수정 전</span>
            <p className="mt-1 break-keep">
              <TokenHighlightedText tokens={tokens} mode="before" />
            </p>
          </div>
          <div className="rounded-lg border border-emerald-200/80 bg-emerald-50/70 px-3 py-2.5 text-sm leading-6 text-slate-900">
            <span className="mb-1 inline-block rounded bg-emerald-100 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-900">수정 후</span>
            <p className="mt-1 break-keep">
              <TokenHighlightedText tokens={tokens} mode="after" />
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="border-b border-slate-200 bg-slate-50 px-3.5 py-1.5 text-[11px] font-semibold text-slate-600">
        수정됨
      </div>
      <div className="grid grid-cols-1 gap-3 p-3.5 sm:p-4 lg:grid-cols-2">
        <div className="rounded-lg border border-rose-200/80 bg-rose-50/60 p-3">
          <span className="mb-2 inline-block rounded bg-rose-100 px-1.5 py-0.5 text-[11px] font-semibold text-rose-900">수정 전</span>
          <div className="space-y-3">{renderBlocks([before])}</div>
        </div>
        <div className="rounded-lg border border-emerald-200/80 bg-emerald-50/60 p-3">
          <span className="mb-2 inline-block rounded bg-emerald-100 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-900">수정 후</span>
          <div className="space-y-3">{renderBlocks([after])}</div>
        </div>
      </div>
    </div>
  );
}

function EmptyDiffSlot({ label }: { label: string }) {
  return (
    <div className="hidden items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-4 text-xs text-slate-400 lg:flex">
      {label}
    </div>
  );
}

export function RevisionDiffView({ original, candidate }: { original: RevisionContent; candidate: RevisionContent }) {
  const metadataDiffs = getMetadataDiffs(original, candidate);
  const blockDiffs = diffBlocks(original.blocks, candidate.blocks);
  const grouped = groupUnchangedBlocks(blockDiffs);
  const hasBlockChanges = blockDiffs.some(entry => entry.kind !== "unchanged");

  if (metadataDiffs.length === 0 && !hasBlockChanges) {
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
        수정 전후에 변경된 내용이 없습니다.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="hidden grid-cols-2 gap-3 border-b border-slate-200 pb-2 text-xs font-semibold text-slate-600 lg:grid">
        <div className="px-1">수정 전</div>
        <div className="px-1">수정 후</div>
      </div>

      {metadataDiffs.length > 0 && (
        <section aria-label="기본 정보 변경점" className="space-y-3">
          <h2 className="text-sm font-bold text-slate-800">기본 정보 변경 ({metadataDiffs.length}건)</h2>
          <div className="space-y-3">
            {metadataDiffs.map(item => {
              const tokens = diffTokens(item.before, item.after);
              return (
                <div key={item.key} className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4">
                  <div className="mb-2 text-xs font-semibold text-slate-700">{item.label}</div>
                  <div className="grid grid-cols-1 gap-2 text-sm leading-6 lg:grid-cols-2 lg:gap-3">
                    <div className="rounded-lg border border-rose-200/80 bg-rose-50/70 px-3 py-2 text-slate-800">
                      <span className="mr-2 inline-block rounded bg-rose-100 px-1.5 py-0.5 text-[11px] font-semibold text-rose-900">전</span>
                      <TokenHighlightedText tokens={tokens} mode="before" />
                    </div>
                    <div className="rounded-lg border border-emerald-200/80 bg-emerald-50/70 px-3 py-2 text-slate-900">
                      <span className="mr-2 inline-block rounded bg-emerald-100 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-900">후</span>
                      <TokenHighlightedText tokens={tokens} mode="after" />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {hasBlockChanges && (
        <section aria-label="본문 변경점" className="space-y-3">
          <h2 className="text-sm font-bold text-slate-800">본문 변경점</h2>
          <div className="space-y-3">
            {grouped.map((entry, index) => {
              if (entry.kind === "unchangedRun") {
                return <UnchangedBlocksRun key={index} blocks={entry.blocks} />;
              }
              if (entry.kind === "modified") {
                return <ModifiedBlockCard key={index} before={entry.before} after={entry.after} />;
              }
              if (entry.kind === "removed") {
                return (
                  <div key={index} className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                    <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-3.5 sm:p-4">
                      <span className="mb-2 inline-block rounded bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-900">삭제됨</span>
                      <div className="space-y-3 opacity-85">{renderBlocks([entry.block])}</div>
                    </div>
                    <EmptyDiffSlot label="수정 후에서 삭제됨" />
                  </div>
                );
              }
              return (
                <div key={index} className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                  <EmptyDiffSlot label="수정 전에는 없음" />
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5 sm:p-4">
                    <span className="mb-2 inline-block rounded bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-900">추가됨</span>
                    <div className="space-y-3">{renderBlocks([entry.block])}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

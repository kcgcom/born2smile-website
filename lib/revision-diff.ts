import type { BlogBlock } from "@/lib/blog/types";
import type { RevisionContent } from "@/lib/content-revisions";

export interface TokenDiff {
  kind: "equal" | "removed" | "added";
  text: string;
}

export type BlockDiffEntry =
  | { kind: "unchanged"; block: BlogBlock }
  | { kind: "removed"; block: BlogBlock }
  | { kind: "added"; block: BlogBlock }
  | { kind: "modified"; before: BlogBlock; after: BlogBlock };

export type GroupedBlockDiffEntry =
  | { kind: "unchangedRun"; blocks: BlogBlock[] }
  | Exclude<BlockDiffEntry, { kind: "unchanged" }>;

export interface MetadataDiff {
  key: "title" | "subtitle" | "excerpt" | "category" | "tags";
  label: string;
  before: string;
  after: string;
}

function computeLcsTable<T>(a: readonly T[], b: readonly T[], equals: (x: T, y: T) => boolean): number[][] {
  const rows = a.length + 1;
  const cols = b.length + 1;
  const dp: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) {
      dp[i][j] = equals(a[i], b[j]) ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  return dp;
}

/**
 * Splits text on whitespace boundaries and computes a token-level diff.
 * Adjacent tokens of the same kind are merged for cleaner rendering.
 */
export function diffTokens(before: string, after: string): TokenDiff[] {
  if (before === after) return before ? [{ kind: "equal", text: before }] : [];
  const a = before.split(/(\s+)/).filter(Boolean);
  const b = after.split(/(\s+)/).filter(Boolean);
  const dp = computeLcsTable(a, b, (x, y) => x === y);
  const raw: TokenDiff[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      raw.push({ kind: "equal", text: a[i] });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      raw.push({ kind: "removed", text: a[i] });
      i += 1;
    } else {
      raw.push({ kind: "added", text: b[j] });
      j += 1;
    }
  }
  while (i < a.length) {
    raw.push({ kind: "removed", text: a[i] });
    i += 1;
  }
  while (j < b.length) {
    raw.push({ kind: "added", text: b[j] });
    j += 1;
  }
  const merged: TokenDiff[] = [];
  for (const item of raw) {
    const prev = merged[merged.length - 1];
    if (prev && prev.kind === item.kind) {
      prev.text += item.text;
    } else {
      merged.push({ ...item });
    }
  }
  return merged;
}

function serializeBlock(block: BlogBlock): string {
  return JSON.stringify(block);
}

/**
 * Computes a block-level diff between original and candidate BlogBlock arrays,
 * pairing adjacent removed/added blocks of the same type as modified.
 */
export function diffBlocks(original: BlogBlock[], candidate: BlogBlock[]): BlockDiffEntry[] {
  const aKeys = original.map(serializeBlock);
  const bKeys = candidate.map(serializeBlock);
  const dp = computeLcsTable(aKeys, bKeys, (x, y) => x === y);

  const raw: BlockDiffEntry[] = [];
  let i = 0;
  let j = 0;
  while (i < original.length && j < candidate.length) {
    if (aKeys[i] === bKeys[j]) {
      raw.push({ kind: "unchanged", block: candidate[j] });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      raw.push({ kind: "removed", block: original[i] });
      i += 1;
    } else {
      raw.push({ kind: "added", block: candidate[j] });
      j += 1;
    }
  }
  while (i < original.length) {
    raw.push({ kind: "removed", block: original[i] });
    i += 1;
  }
  while (j < candidate.length) {
    raw.push({ kind: "added", block: candidate[j] });
    j += 1;
  }

  // Pair consecutive removed + added runs when block types match positionally.
  const paired: BlockDiffEntry[] = [];
  let cursor = 0;
  while (cursor < raw.length) {
    if (raw[cursor].kind !== "removed") {
      paired.push(raw[cursor]);
      cursor += 1;
      continue;
    }
    const removedRun: BlogBlock[] = [];
    while (cursor < raw.length && raw[cursor].kind === "removed") {
      removedRun.push((raw[cursor] as { kind: "removed"; block: BlogBlock }).block);
      cursor += 1;
    }
    const addedRun: BlogBlock[] = [];
    while (cursor < raw.length && raw[cursor].kind === "added") {
      addedRun.push((raw[cursor] as { kind: "added"; block: BlogBlock }).block);
      cursor += 1;
    }
    const pairCount = Math.min(removedRun.length, addedRun.length);
    for (let k = 0; k < pairCount; k += 1) {
      if (removedRun[k].type === addedRun[k].type) {
        paired.push({ kind: "modified", before: removedRun[k], after: addedRun[k] });
      } else {
        paired.push({ kind: "removed", block: removedRun[k] });
        paired.push({ kind: "added", block: addedRun[k] });
      }
    }
    for (let k = pairCount; k < removedRun.length; k += 1) {
      paired.push({ kind: "removed", block: removedRun[k] });
    }
    for (let k = pairCount; k < addedRun.length; k += 1) {
      paired.push({ kind: "added", block: addedRun[k] });
    }
  }
  return paired;
}

/**
 * Groups consecutive unchanged blocks into collapsible runs so reviewers
 * can focus on changed blocks first on mobile screens.
 */
export function groupUnchangedBlocks(entries: BlockDiffEntry[]): GroupedBlockDiffEntry[] {
  const grouped: GroupedBlockDiffEntry[] = [];
  for (const entry of entries) {
    if (entry.kind === "unchanged") {
      const prev = grouped[grouped.length - 1];
      if (prev && prev.kind === "unchangedRun") {
        prev.blocks.push(entry.block);
      } else {
        grouped.push({ kind: "unchangedRun", blocks: [entry.block] });
      }
    } else {
      grouped.push(entry);
    }
  }
  return grouped;
}

/**
 * Returns only the metadata fields that changed between original and candidate.
 */
export function getMetadataDiffs(original: RevisionContent, candidate: RevisionContent): MetadataDiff[] {
  const fields: Array<{ key: MetadataDiff["key"]; label: string; before: string; after: string }> = [
    { key: "title", label: "제목", before: original.title, after: candidate.title },
    { key: "subtitle", label: "부제", before: original.subtitle, after: candidate.subtitle },
    { key: "excerpt", label: "요약", before: original.excerpt, after: candidate.excerpt },
    { key: "category", label: "카테고리", before: original.category, after: candidate.category },
    {
      key: "tags",
      label: "태그",
      before: original.tags.join(", ") || "없음",
      after: candidate.tags.join(", ") || "없음",
    },
  ];
  return fields.filter(field => field.before !== field.after);
}

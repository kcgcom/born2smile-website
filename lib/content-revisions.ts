import { z } from "zod/v4";
import { BLOG_SLUG_REGEX, blogPostSchema } from "./blog-validation";
import { normalizeBlogBlocks } from "./blog/normalize-blocks";
import { calculateBlogReadTime } from "./blog/read-time";
import { BLOG_CATEGORY_SLUGS } from "./blog/types";

export const revisionContentSchema = blogPostSchema.pick({ title: true, subtitle: true, excerpt: true, category: true, tags: true, blocks: true })
  .extend({ category: z.enum(BLOG_CATEGORY_SLUGS) }).strict();
export const createRevisionSchema = z.object({
  slug: z.string().regex(BLOG_SLUG_REGEX),
  baseRevision: z.uuid(),
  reason: z.string().trim().min(5).max(2000),
  candidate: z.preprocess(value => value && typeof value === "object" && "blocks" in value
    ? { ...value, blocks: normalizeBlogBlocks(value.blocks) } : value, revisionContentSchema),
}).strict();
export type RevisionContent = z.infer<typeof revisionContentSchema>;

export function mapRevisionSource(row: Record<string, unknown>) {
  const data = revisionContentSchema.parse({ title: row.title, subtitle: row.subtitle, excerpt: row.excerpt, category: row.category, tags: row.tags, blocks: row.content });
  return { ...data, slug: z.string().parse(row.slug), revision: z.uuid().parse(row.revision), updatedAt: z.string().parse(row.updated_at),
    published: z.boolean().parse(row.published), date: z.string().parse(row.date), dateModified: row.date_modified ?? null, source: "supabase" as const };
}

export function revisionReadTime(content: RevisionContent): string {
  return calculateBlogReadTime(content.blocks);
}

export type RevisionRiskTier = "conflict" | "draft_post" | "low_risk" | "review_required";

export interface RevisionRiskAssessment {
  tier: RevisionRiskTier;
  label: string;
  autoApplicable: boolean;
  autoDiscardable: boolean;
  summary: string;
}

const REVISION_META_KEYS = ["title", "subtitle", "excerpt", "category", "tags"] as const;

export function classifyRevisionRisk(
  original: RevisionContent,
  candidate: RevisionContent,
  context: { published: boolean; conflict: boolean },
): RevisionRiskAssessment {
  if (context.conflict) {
    return {
      tier: "conflict",
      label: "충돌",
      autoApplicable: false,
      autoDiscardable: true,
      summary: "원본 글이 이미 수정되어 폐기 대상입니다.",
    };
  }
  const metaChanged = REVISION_META_KEYS.filter(
    (key) => JSON.stringify(original[key]) !== JSON.stringify(candidate[key]),
  );
  const nonRelatedOrig = original.blocks.filter((block) => block.type !== "relatedLinks");
  const nonRelatedCand = candidate.blocks.filter((block) => block.type !== "relatedLinks");
  const blocksIdentical = JSON.stringify(original.blocks) === JSON.stringify(candidate.blocks);
  const onlyRelatedLinksChanged =
    metaChanged.length === 0 &&
    !blocksIdentical &&
    JSON.stringify(nonRelatedOrig) === JSON.stringify(nonRelatedCand);

  if (!context.published) {
    return {
      tier: "draft_post",
      label: "비공개 초안",
      autoApplicable: true,
      autoDiscardable: false,
      summary: "비공개 초안 수정안으로 자동 반영 가능합니다.",
    };
  }
  if (onlyRelatedLinksChanged) {
    return {
      tier: "low_risk",
      label: "저위험 · 관련 글",
      autoApplicable: true,
      autoDiscardable: false,
      summary: "본문 변경 없이 관련 글 링크만 정리되었습니다.",
    };
  }
  if (metaChanged.length === 1 && metaChanged[0] === "tags" && blocksIdentical) {
    return {
      tier: "low_risk",
      label: "저위험 · 태그",
      autoApplicable: true,
      autoDiscardable: false,
      summary: "본문 변경 없이 태그만 수정되었습니다.",
    };
  }
  return {
    tier: "review_required",
    label: "검토 필요",
    autoApplicable: false,
    autoDiscardable: false,
    summary: "본문 또는 주요 메타데이터가 변경되어 관리자 검토가 필요합니다.",
  };
}

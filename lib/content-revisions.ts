import { z } from "zod/v4";
import { blogPostSchema } from "./blog-validation";
import { normalizeBlogBlocks } from "./blog/normalize-blocks";
import { calculateBlogReadTime } from "./blog/read-time";
import { BLOG_CATEGORY_SLUGS } from "./blog/types";

export const revisionContentSchema = blogPostSchema.pick({ title: true, subtitle: true, excerpt: true, category: true, tags: true, blocks: true })
  .extend({ category: z.enum(BLOG_CATEGORY_SLUGS) }).strict();
export const createRevisionSchema = z.object({
  slug: z.string().regex(/^[a-z0-9][a-z0-9-]{0,200}[a-z0-9]$/),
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

import { z } from "zod/v4";
import { BLOG_SLUG_REGEX } from "@/lib/blog-validation";

export const REVALIDATE_TARGETS = ["blog", "site-config", "research", "sitemap"] as const;
export type RevalidateTarget = (typeof REVALIDATE_TARGETS)[number];

const RESEARCH_SLUG_REGEX = /^[a-z0-9][a-z0-9-]{0,120}$/;

const rawBodySchema = z.object({
  target: z.enum(REVALIDATE_TARGETS).optional(),
  slug: z.string().trim().min(1).optional(),
}).strict();

export type ParsedRevalidateRequest =
  | { ok: true; target: "blog"; slug?: string }
  | { ok: true; target: "site-config" }
  | { ok: true; target: "research"; slug?: string }
  | { ok: true; target: "sitemap" }
  | { ok: false; message: string };

export function parseRevalidateRequest(body: unknown): ParsedRevalidateRequest {
  if (body === null || body === undefined) {
    return { ok: true, target: "blog" };
  }

  const parsed = rawBodySchema.safeParse(body);
  if (!parsed.success) {
    return { ok: false, message: "허용되지 않은 캐시 갱신 대상입니다" };
  }

  const target: RevalidateTarget = parsed.data.target ?? "blog";
  const slug = parsed.data.slug;

  if (target === "site-config") {
    if (slug) {
      return { ok: false, message: "병원 설정 캐시 갱신에는 slug를 지정할 수 없습니다" };
    }
    return { ok: true, target: "site-config" };
  }

  if (target === "sitemap") {
    if (slug) {
      return { ok: false, message: "사이트맵 캐시 갱신에는 slug를 지정할 수 없습니다" };
    }
    return { ok: true, target: "sitemap" };
  }

  if (target === "research") {
    if (slug && !RESEARCH_SLUG_REGEX.test(slug)) {
      return { ok: false, message: "유효하지 않은 연구 자료 경로입니다" };
    }
    return slug ? { ok: true, target: "research", slug } : { ok: true, target: "research" };
  }

  if (slug && !BLOG_SLUG_REGEX.test(slug)) {
    return { ok: false, message: "유효하지 않은 블로그 slug입니다" };
  }

  return slug ? { ok: true, target: "blog", slug } : { ok: true, target: "blog" };
}

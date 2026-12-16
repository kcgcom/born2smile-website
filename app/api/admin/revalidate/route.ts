import { NextRequest } from "next/server";
import * as Sentry from "@sentry/nextjs";
import { ADMIN_HEADERS, verifyAdminRequest, unauthorizedResponse } from "../_lib/auth";
import { revalidateBlogCaches } from "../_lib/blog-cache";
import { revalidateResearchCaches, revalidateSiteConfigCaches, revalidateSitemapCache } from "../_lib/public-cache";
import { getCacheWebhookHealth } from "@/lib/admin-cache-health";
import { parseRevalidateRequest } from "@/lib/admin-revalidate";
import { getPostBySlugFresh } from "@/lib/blog-supabase";
import { invalidateSitemapSyncHealthCache } from "@/lib/sitemap-sync-cache";
import { isSupabaseTimeoutError } from "@/lib/supabase-errors";

const HEADERS = ADMIN_HEADERS;

/**
 * GET /api/admin/revalidate
 * DB 캐시 웹훅 트리거 활성 상태와 최근 24시간 전송 오류 요약을 조회합니다.
 */
export async function GET(request: NextRequest) {
  const auth = await verifyAdminRequest(request, { requireOwner: true });
  if (!auth.ok) return unauthorizedResponse(auth);

  try {
    const webhookHealth = await getCacheWebhookHealth(24);
    return Response.json({ data: { webhookHealth } }, { headers: HEADERS });
  } catch (error) {
    Sentry.captureException(error, {
      tags: { area: "cache-webhook", context: "admin-revalidate-status" },
    });
    const isTimeout = isSupabaseTimeoutError(error);
    return Response.json(
      {
        error: isTimeout ? "GATEWAY_TIMEOUT" : "API_ERROR",
        message: isTimeout
          ? "캐시 웹훅 상태 조회가 시간 초과되었습니다. 잠시 후 다시 시도해 주세요."
          : "캐시 웹훅 상태를 확인할 수 없습니다",
      },
      { status: isTimeout ? 504 : 500, headers: HEADERS },
    );
  }
}

/**
 * POST /api/admin/revalidate
 * 허용된 대상(blog, site-config, research)의 공개 캐시를 수동으로 즉시 무효화합니다.
 *
 * 하위 호환:
 * - 빈 본문 또는 {} → 블로그 전체 캐시 무효화
 * - { slug } → 해당 블로그 포스트 기준 정밀 무효화
 * - { target: "blog", slug? } | { target: "site-config" } | { target: "research", slug? }
 */
export async function POST(request: NextRequest) {
  const auth = await verifyAdminRequest(request, { requireOwner: true });
  if (!auth.ok) return unauthorizedResponse(auth);

  let rawBody: unknown = null;
  const text = await request.text();
  if (text.trim().length > 0) {
    try {
      rawBody = JSON.parse(text);
    } catch {
      return Response.json(
        { error: "BAD_REQUEST", message: "요청 본문을 파싱할 수 없습니다" },
        { status: 400, headers: HEADERS },
      );
    }
  }

  const parsed = parseRevalidateRequest(rawBody);
  if (!parsed.ok) {
    return Response.json(
      { error: "BAD_REQUEST", message: parsed.message },
      { status: 400, headers: HEADERS },
    );
  }

  try {
    const timestamp = new Date().toISOString();

    if (parsed.target === "site-config") {
      revalidateSiteConfigCaches();
      return Response.json(
        { data: { revalidated: true, target: "site-config", mode: "site-config", timestamp } },
        { headers: HEADERS },
      );
    }

    if (parsed.target === "sitemap") {
      revalidateSitemapCache();
      invalidateSitemapSyncHealthCache();
      return Response.json(
        { data: { revalidated: true, target: "sitemap", mode: "sitemap", timestamp } },
        { headers: HEADERS },
      );
    }

    if (parsed.target === "research") {
      revalidateResearchCaches(parsed.slug);
      invalidateSitemapSyncHealthCache();
      return Response.json(
        {
          data: {
            revalidated: true,
            target: "research",
            mode: parsed.slug ? "targeted" : "all",
            ...(parsed.slug && { slug: parsed.slug }),
            timestamp,
          },
        },
        { headers: HEADERS },
      );
    }

    if (parsed.slug) {
      const post = await getPostBySlugFresh(parsed.slug);
      if (!post) {
        return Response.json(
          { error: "NOT_FOUND", message: `포스트를 찾을 수 없습니다: ${parsed.slug}` },
          { status: 404, headers: HEADERS },
        );
      }

      revalidateBlogCaches({ slug: parsed.slug, category: post.category });
      invalidateSitemapSyncHealthCache();

      return Response.json(
        {
          data: {
            revalidated: true,
            target: "blog",
            mode: "targeted",
            slug: parsed.slug,
            category: post.category,
            timestamp,
          },
        },
        { headers: HEADERS },
      );
    }

    revalidateBlogCaches();
    invalidateSitemapSyncHealthCache();

    return Response.json(
      { data: { revalidated: true, target: "blog", mode: "all", timestamp } },
      { headers: HEADERS },
    );
  } catch (error) {
    Sentry.captureException(error, {
      tags: { area: "cache-revalidation", context: "admin-manual-revalidate", target: parsed.target },
      extra: { hasSlug: "slug" in parsed && Boolean(parsed.slug) },
    });
    return Response.json(
      { error: "REVALIDATE_ERROR", message: "공개 캐시를 갱신하지 못했습니다. 잠시 후 다시 시도해 주세요." },
      { status: 500, headers: HEADERS },
    );
  }
}

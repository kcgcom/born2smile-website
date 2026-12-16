import { after, type NextRequest } from "next/server";
import * as Sentry from "@sentry/nextjs";
import { forbidden, verifyAdminRequest, unauthorizedResponse } from "../_lib/auth";
import { tryRevalidateBlogCaches } from "../_lib/blog-cache";
import {
  getAllPostMetasFresh,
  getPostBySlug,
  createBlogPost,
  type CreateBlogPostData,
} from "@/lib/blog-supabase";
import { blogPostSchema } from "@/lib/blog-validation";
import { normalizeBlogBlocks } from "@/lib/blog/normalize-blocks";
import { submitBlogPostToIndexNow } from "@/lib/indexnow";
import { getTodayKST } from "@/lib/date";
import { CitationResearchUnavailableError, validateBlogCitationTargets } from "@/lib/blog/citation-targets-server";
import { isSupabaseTimeoutError } from "@/lib/supabase-errors";

const HEADERS = { "Cache-Control": "private, no-store" } as const;

export async function GET(request: NextRequest) {
  const auth = await verifyAdminRequest(request);
  if (!auth.ok) return unauthorizedResponse(auth);

  try {
    const posts = await getAllPostMetasFresh();
    const publishedOnly = request.nextUrl.searchParams.get("status") === "published";
    const today = getTodayKST();
    return Response.json({
      data: publishedOnly ? posts.filter((post) => post.published && post.date <= today) : posts,
    }, { headers: HEADERS });
  } catch (error) {
    Sentry.captureException(error);
    const isTimeout = isSupabaseTimeoutError(error);
    return Response.json(
      {
        error: isTimeout ? "GATEWAY_TIMEOUT" : "API_ERROR",
        message: isTimeout
          ? "블로그 포스트 목록 조회가 시간 초과되었습니다. 잠시 후 다시 시도해 주세요."
          : "블로그 포스트 목록을 불러올 수 없습니다",
      },
      { status: isTimeout ? 504 : 500, headers: HEADERS },
    );
  }
}

export async function POST(request: NextRequest) {
  const auth = await verifyAdminRequest(request);
  if (!auth.ok) return unauthorizedResponse(auth);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: "BAD_REQUEST", message: "요청 본문을 파싱할 수 없습니다" },
      { status: 400, headers: HEADERS },
    );
  }

  let data: CreateBlogPostData;
  try {
    const normalizedBody = body && typeof body === "object" && "blocks" in body
      ? { ...body, blocks: normalizeBlogBlocks((body as { blocks: unknown }).blocks) }
      : body;
    data = blogPostSchema.parse(normalizedBody) as CreateBlogPostData;
  } catch (error) {
    const issues =
      error instanceof Error && "issues" in error
        ? (error as { issues: unknown[] }).issues
        : [];
    return Response.json(
      { error: "VALIDATION_ERROR", message: (issues[0] as { message?: string } | undefined)?.message ?? "입력값이 올바르지 않습니다", issues },
      { status: 400, headers: HEADERS },
    );
  }

  if (!auth.access?.isOwner && data.published) {
    return unauthorizedResponse(forbidden("발행과 예약 발행은 원장만 확정할 수 있습니다."));
  }

  try {
    const existing = await getPostBySlug(data.slug);
    if (existing) {
      return Response.json(
        { error: "CONFLICT", message: `이미 존재하는 슬러그입니다: ${data.slug}` },
        { status: 409, headers: HEADERS },
      );
    }

    const issues = await validateBlogCitationTargets(data.blocks, data.published === true);
    if (issues.length) return Response.json({ error: "VALIDATION_ERROR", message: issues[0].message, issues }, { status: 400, headers: HEADERS });
    await createBlogPost(data, auth.email);

    let cacheRefreshPending = false;
    if (data.published && data.date <= getTodayKST()) {
      const { ok } = tryRevalidateBlogCaches({ slug: data.slug, category: data.category }, "blog-post-create");
      cacheRefreshPending = !ok;
      after(() => submitBlogPostToIndexNow(data.slug, data.category, "post_publish"));
    }

    return Response.json(
      { data: { slug: data.slug, ...(cacheRefreshPending && { cacheRefreshPending: true }) } },
      { status: 201, headers: HEADERS },
    );
  } catch (error) {
    if (error instanceof CitationResearchUnavailableError) return Response.json({ error: "RESEARCH_UNAVAILABLE", message: error.message }, { status: 503, headers: HEADERS });
    Sentry.captureException(error);
    return Response.json(
      { error: "API_ERROR", message: "블로그 포스트를 생성할 수 없습니다" },
      { status: 500, headers: HEADERS },
    );
  }
}

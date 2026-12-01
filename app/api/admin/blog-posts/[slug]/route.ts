import { after, type NextRequest } from "next/server";
import * as Sentry from "@sentry/nextjs";
import { forbidden, verifyAdminRequest, unauthorizedResponse } from "../../_lib/auth";
import { tryRevalidateBlogCaches } from "../../_lib/blog-cache";
import {
  getPostAdminBySlugFresh,
  getPostBySlugFresh,
  updateBlogPost,
  deleteBlogPost,
  DraftPublicationConflictError,
  type UpdateBlogPostData,
} from "@/lib/blog-supabase";
import { blogPostUpdateSchema } from "@/lib/blog-validation";
import { normalizeBlogBlocks } from "@/lib/blog/normalize-blocks";
import { submitBlogPostToIndexNow } from "@/lib/indexnow";
import { getTodayKST } from "@/lib/date";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { CitationResearchUnavailableError, validateBlogCitationTargets } from "@/lib/blog/citation-targets-server";
import { getResearchCalloutNotices } from "@/lib/blog/research-callout-notices";
import { getResearchPageAdmin } from "@/lib/research/papers";

const HEADERS = { "Cache-Control": "private, no-store" } as const;

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  const auth = await verifyAdminRequest(request);
  if (!auth.ok) return unauthorizedResponse(auth);

  const { slug } = await params;

  try {
    const post = await getPostAdminBySlugFresh(slug);
    if (!post) {
      return Response.json(
        { error: "NOT_FOUND", message: `포스트를 찾을 수 없습니다: ${slug}` },
        { status: 404, headers: HEADERS },
      );
    }
    const researchNotices = await getResearchCalloutNotices(post.blocks, getResearchPageAdmin);
    return Response.json({ data: post, researchNotices }, { headers: HEADERS });
  } catch (error) {
    Sentry.captureException(error);
    return Response.json(
      { error: "API_ERROR", message: "블로그 포스트를 불러올 수 없습니다" },
      { status: 500, headers: HEADERS },
    );
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  const auth = await verifyAdminRequest(request);
  if (!auth.ok) return unauthorizedResponse(auth);

  const { slug } = await params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: "BAD_REQUEST", message: "요청 본문을 파싱할 수 없습니다" },
      { status: 400, headers: HEADERS },
    );
  }

  let data: UpdateBlogPostData;
  try {
    const normalizedBody = body && typeof body === "object" && "blocks" in body
      ? { ...body, blocks: normalizeBlogBlocks((body as { blocks: unknown }).blocks) }
      : body;
    data = blogPostUpdateSchema.parse(normalizedBody) as UpdateBlogPostData;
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

  const draftOnly = !auth.access?.isOwner;
  if (draftOnly && data.published === true) {
    return unauthorizedResponse(forbidden("발행과 예약 발행은 원장만 확정할 수 있습니다."));
  }

  try {
    const existing = await getPostBySlugFresh(slug);
    if (!existing) {
      return Response.json(
        { error: "NOT_FOUND", message: `포스트를 찾을 수 없습니다: ${slug}` },
        { status: 404, headers: HEADERS },
      );
    }

    const { data: existingMeta, error: existingMetaError } = await getSupabaseAdmin()
      .from("blog_posts")
      .select("published, date, date_modified")
      .eq("slug", slug)
      .single();
    if (existingMetaError) throw existingMetaError;

    const todayKST = getTodayKST();
    const previousPublished = existingMeta?.published === true;
    if (draftOnly && previousPublished) {
      return unauthorizedResponse(forbidden("공개 또는 예약된 글은 수정안을 검토 요청해 주세요."));
    }
    const effectivePublished = data.published ?? previousPublished;
    if (data.blocks !== undefined || data.published === true) {
      const issues = await validateBlogCitationTargets(data.blocks ?? existing.blocks, effectivePublished);
      if (issues.length) return Response.json({ error: "VALIDATION_ERROR", message: issues[0].message, issues }, { status: 400, headers: HEADERS });
    }
    const effectiveDate = data.date ?? existingMeta?.date ?? existing.date;
    const contentChanged = data.title !== undefined
      || data.subtitle !== undefined
      || data.excerpt !== undefined
      || data.category !== undefined
      || data.tags !== undefined
      || data.blocks !== undefined;
    const publishedAndDatedTodayOrPast = effectivePublished === true
      && effectiveDate <= todayKST;
    let updateData: UpdateBlogPostData = data.dateModified === undefined
      && contentChanged
      && publishedAndDatedTodayOrPast
      ? { ...data, dateModified: todayKST }
      : data;

    const effectiveDateModified = updateData.dateModified === undefined
      ? existingMeta?.date_modified
      : updateData.dateModified;
    if (effectiveDateModified && effectiveDateModified <= effectiveDate) {
      updateData = { ...updateData, dateModified: null };
    }

    const wasPublic = previousPublished && existingMeta.date <= todayKST;
    const privateState = !wasPublic && !publishedAndDatedTodayOrPast
      ? { published: previousPublished, date: existingMeta.date }
      : undefined;
    const revalidatePublic = await updateBlogPost(slug, updateData, auth.email, privateState, draftOnly);

    const category = updateData.category ?? existing.category;
    let cacheRefreshPending = false;
    if (revalidatePublic) {
      const { ok } = tryRevalidateBlogCaches(
        { slug, category, previousCategory: existing.category },
        "blog-post-update",
      );
      cacheRefreshPending = !ok;
    }
    if (publishedAndDatedTodayOrPast) {
      const source = wasPublic ? "post_update" : "post_publish";
      after(() => submitBlogPostToIndexNow(slug, category, source));
    }

    return Response.json(
      { data: { slug, ...(cacheRefreshPending && { cacheRefreshPending: true }) } },
      { headers: HEADERS },
    );
  } catch (error) {
    if (error instanceof DraftPublicationConflictError) return Response.json({ error: "CONFLICT", message: "글의 발행 상태가 바뀌었습니다. 새로고침 후 다시 확인해 주세요." }, { status: 409, headers: HEADERS });
    if (error instanceof CitationResearchUnavailableError) return Response.json({ error: "RESEARCH_UNAVAILABLE", message: error.message }, { status: 503, headers: HEADERS });
    Sentry.captureException(error);
    return Response.json(
      { error: "API_ERROR", message: "블로그 포스트를 수정할 수 없습니다" },
      { status: 500, headers: HEADERS },
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  const auth = await verifyAdminRequest(request);
  if (!auth.ok) return unauthorizedResponse(auth);

  const { slug } = await params;

  try {
    const existing = await getPostAdminBySlugFresh(slug);
    if (!existing) {
      return Response.json(
        { error: "NOT_FOUND", message: `포스트를 찾을 수 없습니다: ${slug}` },
        { status: 404, headers: HEADERS },
      );
    }

    const wasPublic = existing.published && existing.date <= getTodayKST();
    await deleteBlogPost(slug, { wasPublic });

    let cacheRefreshPending = false;
    if (wasPublic) {
      const { ok } = tryRevalidateBlogCaches({ slug, category: existing.category }, "blog-post-delete");
      cacheRefreshPending = !ok;
    }

    return Response.json(
      { data: { slug, ...(cacheRefreshPending && { cacheRefreshPending: true }) } },
      { headers: HEADERS },
    );
  } catch (error) {
    Sentry.captureException(error);
    return Response.json(
      { error: "API_ERROR", message: "블로그 포스트를 삭제할 수 없습니다" },
      { status: 500, headers: HEADERS },
    );
  }
}

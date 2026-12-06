import { NextRequest } from "next/server";
import * as Sentry from "@sentry/nextjs";
import { z } from "zod/v4";
import { ADMIN_HEADERS, verifyAdminRequest, unauthorizedResponse } from "../_lib/auth";
import { BASE_URL } from "@/lib/constants";
import { BLOG_SLUG_REGEX } from "@/lib/blog-validation";
import { getBlogPostUrl, normalizeBlogCategory } from "@/lib/blog/category-slugs";
import { getTodayKST } from "@/lib/date";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { fetchExpectedSitemapRecords } from "@/lib/admin-sitemap-status";
import {
  getIndexNowStateMap,
  resolveUrlIndexNowState,
  submitManualUrlsToIndexNow,
} from "@/lib/indexnow";

const submitSchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("urls"),
    urls: z.array(z.string().trim().min(1)).min(1, "제출할 URL을 선택해 주세요.").max(500),
  }).strict(),
  z.object({
    mode: z.literal("missing"),
  }).strict(),
  z.object({
    mode: z.literal("all"),
  }).strict(),
  z.object({
    mode: z.literal("post"),
    slug: z.string().trim().regex(BLOG_SLUG_REGEX, "유효하지 않은 게시물 슬러그입니다."),
  }).strict(),
]);

export async function POST(request: NextRequest) {
  const auth = await verifyAdminRequest(request, { requireOwner: true });
  if (!auth.ok) return unauthorizedResponse(auth);

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return Response.json(
      { error: "BAD_REQUEST", message: "요청 본문을 파싱할 수 없습니다." },
      { status: 400, headers: ADMIN_HEADERS },
    );
  }

  const parsed = submitSchema.safeParse(rawBody);
  if (!parsed.success) {
    return Response.json(
      {
        error: "BAD_REQUEST",
        message: parsed.error.issues[0]?.message ?? "IndexNow 제출 요청이 올바르지 않습니다.",
      },
      { status: 400, headers: ADMIN_HEADERS },
    );
  }

  try {
    let targetUrls: string[] = [];
    let postSlugs: string[] = [];

    if (parsed.data.mode === "post") {
      const { data: post, error } = await getSupabaseAdmin()
        .from("blog_posts")
        .select("slug, category")
        .eq("slug", parsed.data.slug)
        .eq("published", true)
        .lte("date", getTodayKST())
        .maybeSingle<{ slug: string; category: string }>();
      if (error) throw error;
      if (!post) {
        return Response.json(
          { error: "NOT_FOUND", message: "공개된 게시물을 찾을 수 없습니다." },
          { status: 404, headers: ADMIN_HEADERS },
        );
      }
      const categorySlug = normalizeBlogCategory(post.category);
      if (!categorySlug) {
        return Response.json(
          { error: "BAD_REQUEST", message: "게시물 카테고리가 올바르지 않습니다." },
          { status: 400, headers: ADMIN_HEADERS },
        );
      }
      targetUrls = [
        `${BASE_URL}${getBlogPostUrl(post.slug, categorySlug)}`,
        `${BASE_URL}/blog`,
        `${BASE_URL}/sitemap.xml`,
      ];
      postSlugs = [post.slug];
    } else if (parsed.data.mode === "all") {
      const expected = await fetchExpectedSitemapRecords();
      targetUrls = [...expected.map((record) => record.url), `${BASE_URL}/sitemap.xml`];
      postSlugs = expected.filter((record) => record.slug && record.path.startsWith("/blog/")).map((record) => record.slug!);
    } else if (parsed.data.mode === "missing") {
      const [expected, indexNowState] = await Promise.all([
        fetchExpectedSitemapRecords(),
        getIndexNowStateMap(),
      ]);
      if (!indexNowState.storageReady) {
        return Response.json(
          { error: "STORAGE_NOT_READY", message: "IndexNow 기록 테이블이 준비되지 않아 미제출 대상을 확인할 수 없습니다." },
          { status: 503, headers: ADMIN_HEADERS },
        );
      }
      const pendingRecords = expected.filter((record) => {
        const postSlug = record.path.startsWith("/blog/") ? record.slug : null;
        const resolved = resolveUrlIndexNowState({
          storageReady: indexNowState.storageReady,
          path: record.path,
          postSlug,
          updatedAt: record.updatedAt,
          tracksFreshness: record.tracksFreshness,
          byPath: indexNowState.byPath,
          byPostSlug: indexNowState.byPostSlug,
        });
        return resolved.state === "needs_submission" || resolved.state === "unrecorded";
      });
      if (pendingRecords.length === 0) {
        return Response.json(
          { data: { run: null, submittedUrls: [], message: "제출이 필요한 URL이 없습니다." } },
          { headers: ADMIN_HEADERS },
        );
      }
      targetUrls = [...pendingRecords.map((record) => record.url), `${BASE_URL}/sitemap.xml`];
      postSlugs = pendingRecords
        .filter((record) => record.slug && record.path.startsWith("/blog/"))
        .map((record) => record.slug!);
    } else {
      const expected = await fetchExpectedSitemapRecords();
      const allowedUrls = new Set([...expected.map((record) => record.url), `${BASE_URL}/sitemap.xml`]);
      const uniqueRequested = [...new Set(parsed.data.urls)];
      const invalidUrl = uniqueRequested.find((url) => !allowedUrls.has(url));
      if (invalidUrl) {
        return Response.json(
          { error: "BAD_REQUEST", message: "공개 사이트맵 대상 URL만 제출할 수 있습니다." },
          { status: 400, headers: ADMIN_HEADERS },
        );
      }
      targetUrls = uniqueRequested;
    }

    const run = await submitManualUrlsToIndexNow(targetUrls, postSlugs);
    const statusCode = run.status === "missing_key" ? 503 : run.status === "failed" ? 502 : 200;
    const message = run.status === "accepted"
      ? `IndexNow에 URL ${run.url_count.toLocaleString("ko-KR")}개를 접수했습니다.`
      : run.status === "pending_validation"
        ? `IndexNow에 URL ${run.url_count.toLocaleString("ko-KR")}개를 전송했습니다 (키 검증 대기).`
        : run.status === "missing_key"
          ? "INDEXNOW_KEY 환경변수가 설정되지 않았습니다."
          : `IndexNow 제출에 실패했습니다${run.http_status ? ` (HTTP ${run.http_status})` : ""}.`;

    return Response.json(
      statusCode === 200
        ? { data: { run, submittedUrls: targetUrls, message } }
        : { error: "INDEXNOW_SUBMIT_FAILED", message, data: { run, submittedUrls: targetUrls } },
      { status: statusCode, headers: ADMIN_HEADERS },
    );
  } catch (error) {
    Sentry.captureException(error, {
      tags: { area: "indexnow-manual-submit" },
    });
    return Response.json(
      { error: "INDEXNOW_SUBMIT_ERROR", message: "IndexNow 제출을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요." },
      { status: 500, headers: ADMIN_HEADERS },
    );
  }
}

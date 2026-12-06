import { after, NextRequest } from "next/server";
import * as Sentry from "@sentry/nextjs";
import { z } from "zod/v4";
import { ADMIN_HEADERS, verifyAdminRequest, unauthorizedResponse } from "../../_lib/auth";
import { tryRevalidateResearchCaches } from "../../_lib/public-cache";
import { submitResearchPageToIndexNow } from "@/lib/indexnow";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

const HEADERS = ADMIN_HEADERS;
const RESEARCH_SLUG_REGEX = /^[a-z0-9][a-z0-9-]{0,120}$/;

const optionalText = (max: number) =>
  z.string().trim().max(max).nullish().transform((value) => (value ? value : undefined));

const keyFindingSchema = z.object({
  stat: z.string().trim().min(1, "핵심 수치를 입력해 주세요").max(200),
  label: z.string().trim().min(1, "수치 설명을 입력해 주세요").max(300),
  context: optionalText(1000),
});

const researchPaperSchema = z.object({
  id: z.string().trim().min(1).max(160),
  title: z.string().trim().min(1, "원문 제목을 입력해 주세요").max(500),
  titleKo: z.string().trim().min(1, "한국어 제목을 입력해 주세요").max(500),
  journal: z.string().trim().min(1, "저널명을 입력해 주세요").max(300),
  year: z.number().int().min(1900).max(2100),
  sampleSize: optionalText(300),
  followUpPeriod: optionalText(200),
  keyFindings: z.array(keyFindingSchema).max(20),
  summary: z.string().trim().min(1, "요약을 입력해 주세요").max(5000),
  clinicalNote: optionalText(3000),
  pubmedUrl: z.string().trim().url("유효한 논문 링크(URL)를 입력해 주세요")
    .refine((value) => /^https?:\/\//i.test(value), "http 또는 https URL만 허용됩니다")
    .max(500),
});

const relatedBlogSlugSchema = z.object({
  category: z.string().trim().min(1).max(100),
  slug: z.string().trim().min(1).max(200),
  title: z.string().trim().min(1).max(300),
});

const researchPageSchema = z.object({
  slug: z.string().regex(RESEARCH_SLUG_REGEX).optional(),
  title: z.string().trim().min(1, "페이지 제목을 입력해 주세요").max(300),
  subtitle: z.string().trim().max(500),
  description: z.string().trim().min(1, "설명을 입력해 주세요").max(1000),
  hubSummary: optionalText(500),
  hubHighlightStat: optionalText(120),
  hubHighlightLabel: optionalText(200),
  hubHighlightContext: optionalText(500),
  category: z.string().trim().min(1, "카테고리를 입력해 주세요").max(100),
  papers: z.array(researchPaperSchema).max(50),
  relatedBlogSlugs: z.array(relatedBlogSlugSchema).max(30),
});

const verifySchema = z.object({
  verified: z.boolean(),
});

function invalidSlugResponse() {
  return Response.json(
    { error: "BAD_REQUEST", message: "유효하지 않은 연구 페이지 경로입니다" },
    { status: 400, headers: HEADERS },
  );
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  const auth = await verifyAdminRequest(request);
  if (!auth.ok) return unauthorizedResponse(auth);

  const { slug } = await params;
  if (!RESEARCH_SLUG_REGEX.test(slug)) return invalidSlugResponse();

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return Response.json(
      { error: "BAD_REQUEST", message: "요청 본문을 파싱할 수 없습니다" },
      { status: 400, headers: HEADERS },
    );
  }

  const parsed = researchPageSchema.safeParse(rawBody);
  if (!parsed.success) {
    return Response.json(
      {
        error: "VALIDATION_ERROR",
        message: parsed.error.issues[0]?.message ?? "연구 페이지 입력값이 올바르지 않습니다",
        issues: parsed.error.issues,
      },
      { status: 400, headers: HEADERS },
    );
  }

  if (parsed.data.slug && parsed.data.slug !== slug) {
    return Response.json(
      { error: "BAD_REQUEST", message: "요청 경로와 본문의 slug가 일치하지 않습니다" },
      { status: 400, headers: HEADERS },
    );
  }

  const data = { ...parsed.data, slug };
  const supabase = getSupabaseAdmin();

  const { data: savedRow, error } = await supabase
    .from("research_pages")
    .upsert(
      { slug, data, updated_at: new Date().toISOString() },
      { onConflict: "slug" },
    )
    .select("verified")
    .maybeSingle<{ verified: boolean }>();

  if (error) {
    Sentry.captureException(error);
    return Response.json(
      { error: "DB_ERROR", message: "저장에 실패했습니다" },
      { status: 500, headers: HEADERS },
    );
  }

  const { ok: cacheOk } = tryRevalidateResearchCaches(slug, "research-put");
  if (savedRow?.verified) {
    after(() => submitResearchPageToIndexNow(slug));
  }

  return Response.json(
    { ok: true, ...(cacheOk ? {} : { cacheRefreshPending: true }) },
    { headers: HEADERS },
  );
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  const auth = await verifyAdminRequest(request);
  if (!auth.ok) return unauthorizedResponse(auth);

  const { slug } = await params;
  if (!RESEARCH_SLUG_REGEX.test(slug)) return invalidSlugResponse();

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return Response.json(
      { error: "BAD_REQUEST", message: "요청 본문을 파싱할 수 없습니다" },
      { status: 400, headers: HEADERS },
    );
  }

  const parsed = verifySchema.safeParse(rawBody);
  if (!parsed.success) {
    return Response.json(
      { error: "BAD_REQUEST", message: "verified 필드가 필요합니다" },
      { status: 400, headers: HEADERS },
    );
  }

  const supabase = getSupabaseAdmin();
  const { error } = await supabase
    .from("research_pages")
    .update({ verified: parsed.data.verified, updated_at: new Date().toISOString() })
    .eq("slug", slug);

  if (error) {
    Sentry.captureException(error);
    return Response.json(
      { error: "DB_ERROR", message: "저장에 실패했습니다" },
      { status: 500, headers: HEADERS },
    );
  }

  const { ok: cacheOk } = tryRevalidateResearchCaches(slug, "research-patch");
  if (parsed.data.verified) {
    after(() => submitResearchPageToIndexNow(slug));
  }

  return Response.json(
    { ok: true, verified: parsed.data.verified, ...(cacheOk ? {} : { cacheRefreshPending: true }) },
    { headers: HEADERS },
  );
}

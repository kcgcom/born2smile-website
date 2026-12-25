import * as Sentry from "@sentry/nextjs";
import { z } from "zod/v4";
import { BLOG_SLUG_REGEX } from "@/lib/blog-validation";
import { classifyRevisionRisk, revisionContentSchema } from "@/lib/content-revisions";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { isSupabaseTimeoutError } from "@/lib/supabase-errors";
import { adminJson, unauthorizedResponse, verifyAdminRequest } from "../_lib/auth";

const requestSchema = z.object({ slug: z.string().regex(BLOG_SLUG_REGEX) });

export async function GET(request: Request) {
  const auth = await verifyAdminRequest(request);
  if (!auth.ok) return unauthorizedResponse(auth);
  const db = getSupabaseAdmin();
  const [drafts, revisions] = await Promise.all([
    db.from("blog_posts").select("slug,title,category,publication_review_requested_at")
      .eq("published", false)
      .order("publication_review_requested_at", { ascending: false, nullsFirst: false })
      .order("date", { ascending: false })
      .order("slug", { ascending: true }),
    db.from("blog_content_revisions").select("id,slug,base_revision,original,candidate,reason,created_at")
      .eq("status", "draft").order("created_at", { ascending: false }),
  ]);
  if (drafts.error || revisions.error) {
    const error = drafts.error ?? revisions.error;
    Sentry.captureException(error);
    const isTimeout = isSupabaseTimeoutError(error);
    return adminJson(
      {
        error: isTimeout ? "GATEWAY_TIMEOUT" : "API_ERROR",
        message: isTimeout
          ? "검토 대기 목록 조회가 시간 초과되었습니다. 잠시 후 다시 시도해 주세요."
          : "검토 대기 목록을 불러올 수 없습니다.",
      },
      { status: isTimeout ? 504 : 500 },
    );
  }
  const revisionRows = revisions.data ?? [];
  const slugs = [...new Set(revisionRows.map((row) => row.slug))];
  const sourceBySlug = new Map<string, { revision: string; published: boolean }>();
  if (slugs.length > 0) {
    const { data: sources } = await db
      .from("blog_posts")
      .select("slug,revision,published")
      .in("slug", slugs);
    for (const src of sources ?? []) {
      sourceBySlug.set(src.slug, { revision: src.revision, published: Boolean(src.published) });
    }
  }
  const enrichedRevisions = revisionRows.map((row) => {
    const src = sourceBySlug.get(row.slug);
    const orig = revisionContentSchema.safeParse(row.original);
    const cand = revisionContentSchema.safeParse(row.candidate);
    const risk = src && orig.success && cand.success
      ? classifyRevisionRisk(orig.data, cand.data, {
          published: src.published,
          conflict: src.revision !== row.base_revision,
        })
      : {
          tier: "review_required" as const,
          label: "검토 필요",
          autoApplicable: false,
          autoDiscardable: false,
          summary: "원본 상태 확인이 필요합니다.",
        };
    return {
      id: row.id,
      slug: row.slug,
      reason: row.reason,
      created_at: row.created_at,
      risk,
    };
  });
  return adminJson({ data: { drafts: drafts.data, revisions: enrichedRevisions } });
}

export async function POST(request: Request) {
  const auth = await verifyAdminRequest(request);
  if (!auth.ok) return unauthorizedResponse(auth);
  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return adminJson({ message: "원고 주소가 올바르지 않습니다." }, { status: 400 });
  const { data, error } = await getSupabaseAdmin().from("blog_posts")
    .update({ publication_review_requested_at: new Date().toISOString() })
    .eq("slug", parsed.data.slug).eq("published", false).select("slug").maybeSingle();
  if (error) {
    Sentry.captureException(error);
    const isTimeout = isSupabaseTimeoutError(error);
    return adminJson(
      {
        error: isTimeout ? "GATEWAY_TIMEOUT" : "API_ERROR",
        message: isTimeout
          ? "검토 요청 저장이 시간 초과되었습니다. 잠시 후 다시 시도해 주세요."
          : "검토 요청을 저장할 수 없습니다.",
      },
      { status: isTimeout ? 504 : 500 },
    );
  }
  if (!data) return adminJson({ message: "미발행 초안만 검토 요청할 수 있습니다." }, { status: 409 });
  return adminJson({ data });
}

import * as Sentry from "@sentry/nextjs";
import { z } from "zod/v4";
import { BLOG_SLUG_REGEX } from "@/lib/blog-validation";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { adminJson, unauthorizedResponse, verifyAdminRequest } from "../_lib/auth";

const requestSchema = z.object({ slug: z.string().regex(BLOG_SLUG_REGEX) });

export async function GET(request: Request) {
  const auth = await verifyAdminRequest(request);
  if (!auth.ok) return unauthorizedResponse(auth);
  const db = getSupabaseAdmin();
  const [drafts, revisions] = await Promise.all([
    db.from("blog_posts").select("slug,title,publication_review_requested_at")
      .eq("published", false).not("publication_review_requested_at", "is", null)
      .order("publication_review_requested_at", { ascending: false }),
    db.from("blog_content_revisions").select("id,slug,reason,created_at")
      .eq("status", "draft").order("created_at", { ascending: false }),
  ]);
  if (drafts.error || revisions.error) {
    Sentry.captureException(drafts.error ?? revisions.error);
    return adminJson({ message: "검토 대기 목록을 불러올 수 없습니다." }, { status: 500 });
  }
  return adminJson({ data: { drafts: drafts.data, revisions: revisions.data } });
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
    return adminJson({ message: "검토 요청을 저장할 수 없습니다." }, { status: 500 });
  }
  if (!data) return adminJson({ message: "미발행 초안만 검토 요청할 수 있습니다." }, { status: 409 });
  return adminJson({ data });
}

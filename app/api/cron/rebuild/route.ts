import { isValidCronAuthorization } from "@/lib/cron-auth";
import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import * as Sentry from "@sentry/nextjs";
import { revalidateBlogCaches } from "../../admin/_lib/blog-cache";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { isMissingTableError } from "@/lib/supabase-errors";
import {
  INDEXNOW_CATCHUP_DAYS,
  runIndexNowSubmission,
  selectScheduledIndexNowPosts,
  type ScheduledIndexNowPost,
} from "@/lib/indexnow";
import { BASE_URL } from "@/lib/constants";
import { getCategorySlug } from "@/lib/blog";
import { addDaysYMD, getTodayKST } from "@/lib/date";

export async function GET(request: Request) {
  if (!isValidCronAuthorization(process.env.CRON_SECRET, request.headers.get("authorization"))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const today = getTodayKST();
  const lookbackStart = addDaysYMD(today, -INDEXNOW_CATCHUP_DAYS);
  let urls: string[] = [];
  let postSlugs: string[] = [];
  let catchupCount = 0;

  try {
    const admin = getSupabaseAdmin();
    const { data, error } = await admin
      .from("blog_posts")
      .select("slug, category, date")
      .eq("published", true)
      .gte("date", lookbackStart)
      .lte("date", today);

    if (error) throw error;
    const recentPosts = (data ?? []) as ScheduledIndexNowPost[];
    const pastCandidates = recentPosts.filter((post) => post.date < today);

    let acceptedScopes = new Set<string>();
    let allowCatchup = false;

    if (pastCandidates.length > 0) {
      const scopes = pastCandidates.map((post) => `post:${post.slug}`);
      const { data: stateRows, error: stateError } = await admin
        .from("indexnow_submission_state")
        .select("scope, latest_accepted")
        .in("scope", scopes);

      if (stateError) {
        if (!isMissingTableError(stateError)) {
          console.warn("[cron] indexnow catchup state lookup failed; skipping catchup:", stateError);
        }
      } else {
        acceptedScopes = new Set(
          (stateRows ?? [])
            .filter((row) => row.latest_accepted != null)
            .map((row) => row.scope as string),
        );
        allowCatchup = true;
      }
    }

    const selected = selectScheduledIndexNowPosts(
      allowCatchup ? recentPosts : recentPosts.filter((post) => post.date === today),
      today,
      acceptedScopes,
    );
    const posts = [...selected.todayPosts, ...selected.catchupPosts];
    catchupCount = selected.catchupPosts.length;
    postSlugs = posts.map((post) => post.slug);

    if (posts.length > 0) {
      revalidateBlogCaches(posts, { expire: 0 });
      revalidatePath("/feed.xml");
    }

    urls = posts.flatMap((post) => [
      `${BASE_URL}/blog/${getCategorySlug(post.category)}/${post.slug}`,
      `${BASE_URL}/blog/${getCategorySlug(post.category)}`,
      `${BASE_URL}/blog`,
      `${BASE_URL}/sitemap.xml`,
    ]);

  } catch (error) {
    Sentry.captureException(error);
    console.error("[cron] blog rebuild failed:", error);
    return NextResponse.json(
      {
        revalidated: false,
        indexNowOk: false,
        error: "예약 발행 캐시를 갱신할 수 없습니다",
        timestamp: new Date().toISOString(),
      },
      { status: 500 },
    );
  }

  const indexNow = await runIndexNowSubmission("scheduled", urls, postSlugs);
  return NextResponse.json({
    revalidated: postSlugs.length > 0,
    catchupCount,
    indexNowOk: indexNow.status === "accepted" || indexNow.status === "pending_validation",
    indexNow,
    ...(indexNow.status === "failed" && { warning: "캐시는 갱신했지만 IndexNow 제출에 실패했습니다" }),
    timestamp: new Date().toISOString(),
  });
}

import { isValidCronAuthorization } from "@/lib/cron-auth";
import { NextResponse } from "next/server";
import * as Sentry from "@sentry/nextjs";
import { revalidateBlogCaches } from "../../admin/_lib/blog-cache";
import {
  getCacheWebhookHealth,
  shouldAlertCacheWebhookHealth,
  type CacheWebhookHealth,
} from "@/lib/admin-cache-health";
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
import {
  syncBusinessProfileSpecialHours,
  type SpecialHoursSyncResult,
} from "@/lib/business-profile-special-hours";
import { syncKoreanHolidaysToSupabase } from "@/lib/korean-holidays-sync";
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
  let webhookHealth: CacheWebhookHealth | null = null;
  try {
    webhookHealth = await getCacheWebhookHealth(24);
    if (shouldAlertCacheWebhookHealth(webhookHealth)) {
      Sentry.captureMessage("DB 캐시 웹훅 전송 실패 또는 트리거 비활성 상태가 감지되었습니다.", {
        level: "warning",
        fingerprint: ["cache-webhook-health-alert"],
        tags: { area: "cache-webhook", source: "cron-rebuild" },
        extra: {
          blogTriggerActive: webhookHealth.blogTriggerActive,
          siteConfigTriggerActive: webhookHealth.siteConfigTriggerActive,
          totalCount: webhookHealth.totalCount,
          failedCount: webhookHealth.failedCount,
          lastFailureAt: webhookHealth.lastFailureAt,
          lastFailureStatus: webhookHealth.lastFailureStatus,
          lastFailureTimedOut: webhookHealth.lastFailureTimedOut,
        },
      });
    }
  } catch (error) {
    Sentry.captureException(error, {
      tags: { area: "cache-webhook", source: "cron-rebuild" },
    });
    console.warn("[cron] cache webhook health check failed:", error);
  }

  let holidaySync: {
    ok: boolean;
    source: string;
    count: number;
    preservedPrevious?: boolean;
    reason?: string;
    detail?: string;
  } | null = null;
  try {
    const synced = await syncKoreanHolidaysToSupabase("cron-rebuild");
    holidaySync = {
      ok: synced.ok,
      source: synced.data.source,
      count: Object.keys(synced.data.holidays).length,
      ...(synced.preservedPrevious !== undefined ? { preservedPrevious: synced.preservedPrevious } : {}),
      ...(synced.reason ? { reason: synced.reason } : {}),
      ...(synced.detail ? { detail: synced.detail } : {}),
    };
    if (!synced.ok) {
      Sentry.captureMessage("Korean holiday upstream sync unavailable; preserved previous Supabase cache", {
        level: "warning",
        tags: { area: "korean-holidays", source: "cron-rebuild" },
        extra: holidaySync,
      });
    }
  } catch (error) {
    Sentry.captureException(error, {
      tags: { area: "korean-holidays", source: "cron-rebuild" },
    });
    console.warn("[cron] korean holiday sync failed:", error);
  }

  let businessProfileSpecialHours: SpecialHoursSyncResult | { status: "error"; message: string } | null = null;
  try {
    businessProfileSpecialHours = await syncBusinessProfileSpecialHours();
    if (businessProfileSpecialHours.status === "skipped") {
      Sentry.captureMessage(businessProfileSpecialHours.message, {
        level: "warning",
        tags: { area: "business-profile-special-hours", source: "cron-rebuild" },
      });
    }
  } catch (error) {
    Sentry.captureException(error, {
      tags: { area: "business-profile-special-hours", source: "cron-rebuild" },
    });
    businessProfileSpecialHours = {
      status: "error",
      message: error instanceof Error ? error.message : "unknown",
    };
    console.warn("[cron] business profile specialHours sync failed:", error);
  }

  return NextResponse.json({
    revalidated: postSlugs.length > 0,
    catchupCount,
    indexNowOk: indexNow.status === "accepted" || indexNow.status === "pending_validation",
    indexNow,
    webhookHealth,
    holidaySync,
    businessProfileSpecialHours,
    ...(indexNow.status === "failed" && { warning: "캐시는 갱신했지만 IndexNow 제출에 실패했습니다" }),
    timestamp: new Date().toISOString(),
  });
}

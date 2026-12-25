import { isValidCronAuthorization } from "@/lib/cron-auth";
import * as Sentry from "@sentry/nextjs";
import {
  runIndexingMonitor,
  shouldAlertRunFailures,
} from "@/lib/admin-indexing-monitor";
import { isSupabaseTimeoutError } from "@/lib/supabase-errors";

export const maxDuration = 300;

export async function GET(request: Request) {
  if (!isValidCronAuthorization(process.env.CRON_SECRET, request.headers.get("authorization"))) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const data = await runIndexingMonitor();
    if (!data.skipped && shouldAlertRunFailures(data.succeeded, data.failed)) {
      Sentry.captureMessage("Search Console URL 검사가 다수 실패했습니다.", {
        level: "warning",
        tags: { job: "indexing-monitor", reason: "inspection-failures" },
        extra: { succeeded: data.succeeded, failed: data.failed },
      });
    }
    if (data.confirmedRegressions > 0 || data.confirmedCanonicalMismatches > 0) {
      Sentry.captureMessage("Search Console 색인 상태 악화가 확인되었습니다.", {
        level: "warning",
        tags: { job: "indexing-monitor", reason: "indexing-regression" },
        extra: {
          confirmedRegressions: data.confirmedRegressions,
          confirmedCanonicalMismatches: data.confirmedCanonicalMismatches,
        },
      });
    }
    if (data.confirmedRichResultsErrors > 0) {
      Sentry.captureMessage("Search Console 구조화 데이터(Rich Results) 오류가 새로 감지되었습니다.", {
        level: "warning",
        tags: { job: "indexing-monitor", reason: "rich-results-errors" },
        extra: {
          confirmedRichResultsErrors: data.confirmedRichResultsErrors,
        },
      });
    }
    return Response.json({ data });
  } catch (error) {
    Sentry.captureException(error, {
      tags: { job: "indexing-monitor", reason: "run-failed" },
    });
    const isTimeout = isSupabaseTimeoutError(error);
    const message = isTimeout
      ? "데이터베이스 응답 시간 초과로 색인 상태 검사에 실패했습니다"
      : error instanceof Error
        ? error.message
        : "색인 상태 검사에 실패했습니다";
    return Response.json(
      { error: isTimeout ? "GATEWAY_TIMEOUT" : "INDEXING_MONITOR_FAILED", message },
      { status: isTimeout ? 504 : 500 },
    );
  }
}

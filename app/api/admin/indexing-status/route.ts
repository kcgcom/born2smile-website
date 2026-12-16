import * as Sentry from "@sentry/nextjs";
import { verifyAdminRequest, unauthorizedResponse } from "../_lib/auth";
import { getIndexingMonitorData, getIndexingMonitorSummary, getSearchConsoleInspectionLink } from "@/lib/admin-indexing-monitor";
import { isSupabaseTimeoutError } from "@/lib/supabase-errors";

export async function GET(request: Request) {
  const auth = await verifyAdminRequest(request);
  if (!auth.ok) return unauthorizedResponse(auth);

  const headers = { "Cache-Control": "private, no-store" };
  const inspectionUrl = new URL(request.url).searchParams.get("inspect");
  if (inspectionUrl !== null) {
    try {
      const link = await getSearchConsoleInspectionLink(inspectionUrl);
      return link
        ? Response.json({ data: { link } }, { headers })
        : Response.json({ message: "색인 검사 대상 URL을 찾을 수 없습니다." }, { status: 404, headers });
    } catch {
      return Response.json({ message: "Search Console 검사 링크를 불러오지 못했습니다." }, { status: 502, headers });
    }
  }

  try {
    return Response.json(
      { data: new URL(request.url).searchParams.get("view") === "summary"
        ? await getIndexingMonitorSummary()
        : await getIndexingMonitorData() },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    Sentry.captureException(error);
    const isTimeout = isSupabaseTimeoutError(error);
    const message = isTimeout
      ? "데이터베이스 응답이 지연되고 있습니다. 잠시 후 다시 시도해 주세요."
      : error instanceof Error
        ? error.message
        : "색인 상태를 불러올 수 없습니다";
    return Response.json(
      { error: isTimeout ? "GATEWAY_TIMEOUT" : "INDEXING_STATUS_ERROR", message },
      { status: isTimeout ? 504 : 500, headers: { "Cache-Control": "private, no-store" } },
    );
  }
}

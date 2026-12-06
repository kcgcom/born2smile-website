import * as Sentry from "@sentry/nextjs";
import { ADMIN_HEADERS, verifyAdminRequest, unauthorizedResponse } from "../_lib/auth";
import { getSitemapStatusData, getSitemapSyncHealth } from "@/lib/admin-sitemap-status";

export async function GET(request: Request) {
  const auth = await verifyAdminRequest(request);
  if (!auth.ok) return unauthorizedResponse(auth);

  try {
    const { searchParams } = new URL(request.url);
    if (searchParams.get("view") === "health") {
      const forceRefresh = searchParams.get("refresh") === "1";
      const data = await getSitemapSyncHealth({ forceRefresh });
      return Response.json({ data }, { headers: ADMIN_HEADERS });
    }

    const data = await getSitemapStatusData();
    return Response.json({ data }, { headers: ADMIN_HEADERS });
  } catch (error) {
    Sentry.captureException(error, {
      tags: { area: "sitemap-status" },
    });
    return Response.json(
      { error: "SITEMAP_STATUS_ERROR", message: "사이트맵 상태를 불러올 수 없습니다." },
      { status: 500, headers: ADMIN_HEADERS },
    );
  }
}

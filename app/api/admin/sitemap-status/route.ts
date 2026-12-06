import * as Sentry from "@sentry/nextjs";
import { ADMIN_HEADERS, verifyAdminRequest, unauthorizedResponse } from "../_lib/auth";
import { getSitemapStatusData } from "@/lib/admin-sitemap-status";

export async function GET(request: Request) {
  const auth = await verifyAdminRequest(request);
  if (!auth.ok) return unauthorizedResponse(auth);

  try {
    const data = await getSitemapStatusData();
    return Response.json({ data }, { headers: ADMIN_HEADERS });
  } catch (error) {
    Sentry.captureException(error, {
      tags: { area: "sitemap-status" },
    });
    const message = error instanceof Error ? error.message : "사이트맵 상태를 불러올 수 없습니다.";
    return Response.json(
      { error: "SITEMAP_STATUS_ERROR", message },
      { status: 500, headers: ADMIN_HEADERS },
    );
  }
}

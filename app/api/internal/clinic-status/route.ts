import * as Sentry from "@sentry/nextjs";
import { readEmergencyNotice } from "@/lib/emergency-notice";
import { extractBearerToken, timingSafeStringEqual } from "@/lib/secret-compare";
import { getSiteHours } from "@/lib/site-config-supabase";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  const expectedToken = process.env.INTERNAL_SYNC_TOKEN?.trim();
  if (!expectedToken) {
    return Response.json(
      { error: "INTERNAL_SYNC_TOKEN is not configured" },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }

  const providedToken = extractBearerToken(request.headers.get("authorization"));
  if (!providedToken || !timingSafeStringEqual(providedToken, expectedToken)) {
    return Response.json(
      { error: "Unauthorized" },
      { status: 401, headers: NO_STORE_HEADERS },
    );
  }

  try {
    const [hours, emergencyNotice] = await Promise.all([
      getSiteHours(),
      readEmergencyNotice().catch((err) => {
        Sentry.captureException(err);
        return null;
      }),
    ]);

    return Response.json(
      {
        updatedAt: new Date().toISOString(),
        hours,
        emergencyNotice,
      },
      { headers: NO_STORE_HEADERS },
    );
  } catch (error) {
    Sentry.captureException(error);
    return Response.json(
      { error: "Failed to load clinic status" },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}

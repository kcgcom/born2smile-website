import {
  assembleBusinessProfilePerformance,
  fetchBusinessProfileRawBundle,
  getBusinessProfileConfig,
  parseBusinessProfilePeriod,
} from "@/lib/admin-business-profile";
import { BASE_URL } from "@/lib/constants";
import { getTodayKST } from "@/lib/date";
import { getSiteClinic, getSiteHours } from "@/lib/site-config-supabase";
import { unauthorizedResponse, verifyAdminRequest } from "../_lib/auth";
import { CACHE_TTL, createCachedFetcher } from "../_lib/cache";

export async function GET(request: Request) {
  const auth = await verifyAdminRequest(request);
  if (!auth.ok) return unauthorizedResponse(auth);
  const headers = { "Cache-Control": "private, no-store", Vary: "Authorization" };
  try {
    const config = getBusinessProfileConfig();
    if (!config) return Response.json({ data: { configured: false } }, { headers });

    const { searchParams } = new URL(request.url);
    const period = parseBusinessProfilePeriod(searchParams.get("period"));
    const refresh = searchParams.get("refresh") === "1";
    const today = getTodayKST();

    const bundlePromise = refresh
      ? fetchBusinessProfileRawBundle(config, today, period)
      : createCachedFetcher(
          `business-profile-v2-${config.locationId}-${config.accountId ?? "auto"}-${period}-${today}`,
          () => fetchBusinessProfileRawBundle(config, today, period),
          CACHE_TTL.BUSINESS_PROFILE,
        )();

    const [bundle, clinic, hours] = await Promise.all([
      bundlePromise,
      getSiteClinic(),
      getSiteHours(),
    ]);

    const data = assembleBusinessProfilePerformance(bundle, {
      phone: clinic.phone,
      websiteUrl: BASE_URL,
      schedule: hours.schedule,
    });

    return Response.json({ data }, { headers });
  } catch {
    return Response.json({ message: "구글 병원 프로필 성과를 불러오지 못했습니다." }, { status: 503, headers });
  }
}

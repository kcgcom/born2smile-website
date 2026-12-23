import { revalidatePath } from "next/cache";
import { after } from "next/server";
import * as Sentry from "@sentry/nextjs";
import { tryRevalidateSiteConfigCaches } from "@/app/api/admin/_lib/public-cache";
import {
  siteClinicSchema,
  siteHoursExceptionsSchema,
  siteHoursSchema,
  siteLinksSchema,
  siteRegularHoursSchema,
} from "@/lib/blog-validation";
import {
  emergencyNoticeSchema,
  publishEmergencyNotice,
  readEmergencyNotice,
} from "@/lib/emergency-notice";
import {
  insurerDirectorySchema,
  publishInsuranceInsurers,
} from "@/lib/insurance-insurers";
import { submitSiteConfigPagesToIndexNow } from "@/lib/indexnow";
import { getSyncedKoreanHolidays } from "@/lib/korean-holidays-sync";
import { extractBearerToken, timingSafeStringEqual } from "@/lib/secret-compare";
import { HOURS_EXCEPTIONS_TYPE } from "@/lib/site-hours-storage";
import {
  getSiteConfigDraftBundle,
  updateSiteClinic,
  updateSiteHours,
  updateSiteLinks,
} from "@/lib/site-config-supabase";
import { SiteGlobalConfigWriteError } from "@/lib/site-global-config";
import { isSupabaseTimeoutError } from "@/lib/supabase-errors";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

function authorizeInternal(request: Request, write = false): Response | null {
  const expectedToken = write
    ? process.env.INTERNAL_SYNC_WRITE_TOKEN?.trim() || process.env.INTERNAL_SYNC_TOKEN?.trim()
    : process.env.INTERNAL_SYNC_TOKEN?.trim();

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

  return null;
}

async function loadClinicStatusSnapshot() {
  const [bundle, emergencyNotice] = await Promise.all([
    getSiteConfigDraftBundle(),
    readEmergencyNotice().catch((err) => {
      Sentry.captureException(err);
      return null;
    }),
  ]);

  let holidays = bundle.holidays.holidays;
  if (Object.keys(holidays).length === 0) {
    const bootstrapped = await getSyncedKoreanHolidays().catch((err) => {
      Sentry.captureException(err);
      return null;
    });
    holidays = bootstrapped?.holidays ?? {};
  }

  return {
    updatedAt: new Date().toISOString(),
    hours: bundle.hours,
    emergencyNotice,
    clinic: bundle.clinic,
    links: bundle.links,
    holidays,
  };
}

export async function GET(request: Request) {
  const authError = authorizeInternal(request, false);
  if (authError) return authError;

  try {
    const snapshot = await loadClinicStatusSnapshot();
    return Response.json(snapshot, { headers: NO_STORE_HEADERS });
  } catch (error) {
    Sentry.captureException(error);
    const isTimeout = isSupabaseTimeoutError(error);
    return Response.json(
      { error: isTimeout ? "Upstream database timeout" : "Failed to load clinic status" },
      { status: isTimeout ? 504 : 500, headers: NO_STORE_HEADERS },
    );
  }
}

export async function POST(request: Request) {
  const authError = authorizeInternal(request, true);
  if (authError) return authError;

  let body: { action?: string; data?: unknown };
  try {
    body = (await request.json()) as { action?: string; data?: unknown };
  } catch {
    return Response.json(
      { error: "Invalid JSON body" },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  try {
    if (body.action === "updateHours") {
      const schema = siteHoursSchema.or(siteHoursExceptionsSchema).or(siteRegularHoursSchema);
      const parsed = schema.safeParse(body.data);
      if (!parsed.success) {
        return Response.json(
          { error: "진료시간/휴진일 형식이 올바르지 않습니다." },
          { status: 400, headers: NO_STORE_HEADERS },
        );
      }
      const syncResult = await updateSiteHours(parsed.data, "clinic-ops@internal", { skipIfUnchanged: true });
      if (syncResult !== "unchanged") {
        tryRevalidateSiteConfigCaches(["hours", HOURS_EXCEPTIONS_TYPE], "site-config-hours");
        after(() => submitSiteConfigPagesToIndexNow());
      }
    } else if (body.action === "publishNotice") {
      const parsed = emergencyNoticeSchema.safeParse(body.data);
      if (!parsed.success || Date.parse(parsed.data.expiresAt) <= Date.now()) {
        return Response.json(
          { error: "공지 문구를 240자 이내로 입력하고 미래의 종료 시각을 선택해 주세요." },
          { status: 400, headers: NO_STORE_HEADERS },
        );
      }
      await publishEmergencyNotice(parsed.data);
    } else if (body.action === "clearNotice") {
      await publishEmergencyNotice(null);
    } else if (body.action === "updateClinic") {
      const parsed = siteClinicSchema.safeParse(body.data);
      if (!parsed.success) {
        return Response.json(
          { error: "병원 기본정보 형식이 올바르지 않습니다." },
          { status: 400, headers: NO_STORE_HEADERS },
        );
      }
      const changed = await updateSiteClinic(parsed.data, "clinic-ops@internal", { skipIfUnchanged: true });
      if (changed !== false) {
        tryRevalidateSiteConfigCaches(["clinic"], "site-config-clinic");
        after(() => submitSiteConfigPagesToIndexNow());
      }
    } else if (body.action === "updateLinks") {
      const parsed = siteLinksSchema.safeParse(body.data);
      if (!parsed.success) {
        return Response.json(
          { error: "SNS 링크 형식이 올바르지 않습니다." },
          { status: 400, headers: NO_STORE_HEADERS },
        );
      }
      const changed = await updateSiteLinks(parsed.data, "clinic-ops@internal", { skipIfUnchanged: true });
      if (changed !== false) {
        tryRevalidateSiteConfigCaches(["links"], "site-config-links");
        after(() => submitSiteConfigPagesToIndexNow());
      }
    } else if (body.action === "updateInsuranceInsurers") {
      const parsed = insurerDirectorySchema.safeParse(body.data);
      if (!parsed.success) {
        return Response.json(
          { error: "보험사 양식 목록 형식이 올바르지 않습니다." },
          { status: 400, headers: NO_STORE_HEADERS },
        );
      }
      const { changed } = await publishInsuranceInsurers(parsed.data);
      if (changed) {
        revalidatePath("/insurance");
      }
    } else {
      return Response.json(
        { error: "Unsupported action" },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }

    const snapshot = await loadClinicStatusSnapshot();

    return Response.json(
      {
        ok: true,
        ...snapshot,
      },
      { headers: NO_STORE_HEADERS },
    );
  } catch (error) {
    Sentry.captureException(error);
    if (error instanceof SiteGlobalConfigWriteError && error.status === 429) {
      const headers: HeadersInit =
        error.retryAfterSeconds !== null
          ? { ...NO_STORE_HEADERS, "Retry-After": String(error.retryAfterSeconds) }
          : NO_STORE_HEADERS;
      return Response.json(
        { error: "Upstream rate limit exceeded" },
        { status: 429, headers },
      );
    }
    const isTimeout = isSupabaseTimeoutError(error);
    return Response.json(
      { error: isTimeout ? "Upstream database timeout" : "Failed to update clinic status" },
      { status: isTimeout ? 504 : 500, headers: NO_STORE_HEADERS },
    );
  }
}

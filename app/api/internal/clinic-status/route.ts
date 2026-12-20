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
  getSiteClinicDraft,
  getSiteHours,
  getSiteLinksDraft,
  updateSiteClinic,
  updateSiteHours,
  updateSiteLinks,
} from "@/lib/site-config-supabase";
import { SiteGlobalConfigWriteError } from "@/lib/site-global-config";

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

export async function GET(request: Request) {
  const authError = authorizeInternal(request, false);
  if (authError) return authError;

  try {
    const [hours, emergencyNotice, clinic, links, holidayResult] = await Promise.all([
      getSiteHours(),
      readEmergencyNotice().catch((err) => {
        Sentry.captureException(err);
        return null;
      }),
      getSiteClinicDraft(),
      getSiteLinksDraft(),
      getSyncedKoreanHolidays().catch((err) => {
        Sentry.captureException(err);
        return null;
      }),
    ]);

    return Response.json(
      {
        updatedAt: new Date().toISOString(),
        hours,
        emergencyNotice,
        clinic,
        links,
        holidays: holidayResult?.holidays ?? {},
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
      await updateSiteHours(parsed.data, "clinic-ops@internal");
      tryRevalidateSiteConfigCaches(["hours", HOURS_EXCEPTIONS_TYPE], "site-config-hours");
      after(() => submitSiteConfigPagesToIndexNow());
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
      await updateSiteClinic(parsed.data, "clinic-ops@internal");
      tryRevalidateSiteConfigCaches(["clinic"], "site-config-clinic");
      after(() => submitSiteConfigPagesToIndexNow());
    } else if (body.action === "updateLinks") {
      const parsed = siteLinksSchema.safeParse(body.data);
      if (!parsed.success) {
        return Response.json(
          { error: "SNS 링크 형식이 올바르지 않습니다." },
          { status: 400, headers: NO_STORE_HEADERS },
        );
      }
      await updateSiteLinks(parsed.data, "clinic-ops@internal");
      tryRevalidateSiteConfigCaches(["links"], "site-config-links");
      after(() => submitSiteConfigPagesToIndexNow());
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

    const [hours, emergencyNotice, clinic, links, holidayResult] = await Promise.all([
      getSiteHours(),
      readEmergencyNotice().catch((err) => {
        Sentry.captureException(err);
        return null;
      }),
      getSiteClinicDraft(),
      getSiteLinksDraft(),
      getSyncedKoreanHolidays().catch((err) => {
        Sentry.captureException(err);
        return null;
      }),
    ]);

    return Response.json(
      {
        ok: true,
        updatedAt: new Date().toISOString(),
        hours,
        emergencyNotice,
        clinic,
        links,
        holidays: holidayResult?.holidays ?? {},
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
    return Response.json(
      { error: "Failed to update clinic status" },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}

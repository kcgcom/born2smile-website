import { after, NextRequest } from "next/server";
import * as Sentry from "@sentry/nextjs";
import { verifyAdminRequest, unauthorizedResponse } from "../../_lib/auth";
import { tryRevalidateSiteConfigCaches } from "../../_lib/public-cache";
import { submitSiteConfigPagesToIndexNow } from "@/lib/indexnow";
import { HOURS_EXCEPTIONS_TYPE } from "@/lib/site-hours-storage";
import {
  getSiteLinksDraft,
  getSiteClinicDraft,
  getSiteHoursDraft,
  getSiteSchedule,
  getSiteThemeDraft,
  republishSiteHoursFallback,
  updateSiteLinks,
  updateSiteClinic,
  updateSiteHours,
  updateSiteSchedule,
  updateSiteTheme,
} from "@/lib/site-config-supabase";
import {
  siteLinksSchema,
  siteClinicSchema,
  siteHoursSchema,
  siteHoursExceptionsSchema,
  siteRegularHoursSchema,
  siteScheduleSchema,
  siteThemeSchema,
} from "@/lib/blog-validation";

const VALID_TYPES = ["links", "clinic", "hours", "schedule", "theme"] as const;
type ConfigType = (typeof VALID_TYPES)[number];

function isValidType(type: string): type is ConfigType {
  return (VALID_TYPES as readonly string[]).includes(type);
}

const CACHE_HEADERS = { "Cache-Control": "private, no-store" } as const;

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ type: string }> },
) {
  const auth = await verifyAdminRequest(request);
  if (!auth.ok) return unauthorizedResponse(auth);

  const { type } = await params;
  if (!isValidType(type)) {
    return Response.json(
      { error: "BAD_REQUEST", message: "유효하지 않은 타입입니다 (links, clinic, hours, schedule, theme)" },
      { status: 400, headers: CACHE_HEADERS },
    );
  }

  try {
    let config;
    if (type === "links") config = await getSiteLinksDraft();
    else if (type === "clinic") config = await getSiteClinicDraft();
    else if (type === "hours") config = await getSiteHoursDraft();
    else if (type === "theme") config = await getSiteThemeDraft();
    else config = await getSiteSchedule();

    return Response.json({ data: config }, { headers: CACHE_HEADERS });
  } catch (e) {
    Sentry.captureException(e);
    return Response.json(
      { error: "API_ERROR", message: "운영 설정을 불러오지 못했습니다. 다시 시도해 주세요." },
      { status: 503, headers: CACHE_HEADERS },
    );
  }
}

async function writeSetting(
  request: NextRequest,
  { params }: { params: Promise<{ type: string }> },
) {
  const auth = await verifyAdminRequest(request);
  if (!auth.ok) return unauthorizedResponse(auth);

  const { type } = await params;
  if (!isValidType(type)) {
    return Response.json(
      { error: "BAD_REQUEST", message: "유효하지 않은 타입입니다 (links, clinic, hours, schedule, theme)" },
      { status: 400, headers: CACHE_HEADERS },
    );
  }

  const isPatch = request.method === "PATCH";
  if (isPatch && type !== "hours") {
    return Response.json(
      { error: "METHOD_NOT_ALLOWED", message: "부분 수정은 진료시간 설정에서 사용할 수 있습니다" },
      { status: 405, headers: { ...CACHE_HEADERS, Allow: "GET, PUT" } },
    );
  }

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: "BAD_REQUEST", message: "요청 본문을 파싱할 수 없습니다" },
      { status: 400, headers: CACHE_HEADERS },
    );
  }

  try {
    let validated;
    let fallbackSync;
    if (type === "links") {
      validated = siteLinksSchema.parse(body);
      await updateSiteLinks(validated, auth.email);
    } else if (type === "clinic") {
      validated = siteClinicSchema.parse(body);
      await updateSiteClinic(validated, auth.email);
    } else if (type === "hours") {
      const patchSchema = auth.access?.isOwner
        ? siteHoursExceptionsSchema.or(siteRegularHoursSchema)
        : siteHoursExceptionsSchema;
      validated = (isPatch ? patchSchema : siteHoursSchema).parse(body);
      fallbackSync = await updateSiteHours(validated, auth.email);
    } else if (type === "theme") {
      validated = siteThemeSchema.parse(body);
      await updateSiteTheme(validated, auth.email);
    } else {
      validated = siteScheduleSchema.parse(body);
      await updateSiteSchedule(validated, auth.email);
    }

    let cacheRefreshPending = false;
    if (type !== "schedule") {
      // 공통 레이아웃의 병원 JSON-LD·Header/Footer·시즌 테마를 함께 갱신합니다.
      const cacheTypes = type === "hours" ? (["hours", HOURS_EXCEPTIONS_TYPE] as const) : ([type] as const);
      const { ok } = tryRevalidateSiteConfigCaches(cacheTypes, `site-config-${type}`);
      cacheRefreshPending = !ok;
      if (type !== "theme") {
        after(() => submitSiteConfigPagesToIndexNow());
      }
    }

    return Response.json(
      { data: { type, updated: true, fallbackSync, ...(cacheRefreshPending && { cacheRefreshPending: true }) } },
      { status: 200, headers: CACHE_HEADERS },
    );
  } catch (e) {
    if (e instanceof Error && e.name === "ZodError") {
      return Response.json(
        { error: "VALIDATION_ERROR", message: e.message },
        { status: 400, headers: CACHE_HEADERS },
      );
    }
    Sentry.captureException(e);
    const message = e instanceof Error ? e.message : "사이트 설정을 업데이트할 수 없습니다";
    return Response.json(
      { error: "API_ERROR", message },
      { status: 500, headers: CACHE_HEADERS },
    );
  }
}

export const PUT = writeSetting;
export const PATCH = writeSetting;

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ type: string }> },
) {
  const auth = await verifyAdminRequest(request);
  if (!auth.ok) return unauthorizedResponse(auth);

  if ((await params).type !== "hours") {
    return Response.json(
      { error: "METHOD_NOT_ALLOWED", message: "사본 갱신은 진료시간에만 사용할 수 있습니다" },
      { status: 405, headers: { ...CACHE_HEADERS, Allow: "GET, PUT" } },
    );
  }

  try {
    if (await republishSiteHoursFallback()) {
      return Response.json({ data: { synced: true } }, { headers: CACHE_HEADERS });
    }
    return Response.json(
      { error: "FALLBACK_NOT_CONFIGURED", message: "장애 대비 사본 저장소가 연결되어 있지 않습니다." },
      { status: 503, headers: CACHE_HEADERS },
    );
  } catch (error) {
    Sentry.captureException(error);
    return Response.json(
      { error: "FALLBACK_SYNC_FAILED", message: "장애 대비 사본을 갱신하지 못했습니다. 다시 시도해 주세요." },
      { status: 502, headers: CACHE_HEADERS },
    );
  }
}

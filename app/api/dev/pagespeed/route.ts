import { NextResponse } from "next/server";
import * as Sentry from "@sentry/nextjs";
import {
  verifyAdminRequest,
  unauthorizedResponse,
} from "@/app/api/admin/_lib/auth";
import { PAGESPEED_TARGETS } from "@/lib/pagespeed-targets";
import {
  PageSpeedError,
  fetchSingleStrategyPSI,
  getPageSpeedApiKey,
  measurementTarget,
} from "@/lib/pagespeed/psi-runner";

export const maxDuration = 120;

const HEADERS = { "Cache-Control": "private, no-store", Vary: "Authorization" } as const;

export async function GET(request: Request) {
  const auth = await verifyAdminRequest(request);
  if (!auth.ok) return unauthorizedResponse(auth);

  const { searchParams } = new URL(request.url);
  const cacheOnly = searchParams.get("view") === "summary";
  const force = !cacheOnly && searchParams.get("force") === "true";
  const strategy = searchParams.get("strategy");
  if (strategy !== "mobile" && strategy !== "desktop") {
    return NextResponse.json(
      { error: "INVALID_STRATEGY", message: "측정 환경을 mobile 또는 desktop으로 지정해 주세요." },
      { status: 400, headers: HEADERS },
    );
  }
  const pageId = searchParams.get("target") ?? "home";
  const page = PAGESPEED_TARGETS.find((target) => target.id === pageId);
  if (!page) {
    return NextResponse.json(
      { error: "INVALID_TARGET", message: "지원하는 측정 페이지를 선택해 주세요." },
      { status: 400, headers: HEADERS },
    );
  }

  try {
    const response = await fetchSingleStrategyPSI(
      measurementTarget(page, strategy),
      force,
      request.signal,
      cacheOnly,
    );
    const data = cacheOnly
      ? {
          fetchedAt: response.result?.fetchedAt ?? null,
          performanceScore:
            response.result?.categories.find((category) => category.id === "performance")?.score ?? null,
        }
      : response;
    return NextResponse.json({ data }, { headers: HEADERS });
  } catch (error) {
    if (error instanceof Error && error.message === "PSI_COOLDOWN") {
      return NextResponse.json(
        { error: "PSI_COOLDOWN", message: "자동 분석을 잠시 쉬고 있습니다. 새로 분석을 눌러 다시 시도할 수 있습니다." },
        { status: 503, headers: HEADERS },
      );
    }
    Sentry.captureException(error);
    const hasKey = !!getPageSpeedApiKey();
    if (error instanceof PageSpeedError) {
      if (error.code === "PSI_QUOTA") {
        return NextResponse.json(
          {
            error: "PSI_QUOTA",
            message: hasKey
              ? "PageSpeed 요청 한도에 도달했습니다. 잠시 후 다시 시도해 주세요."
              : "공용 PageSpeed 요청 한도에 도달했습니다. 서버의 PAGESPEED_API_KEY 설정을 확인해 주세요.",
          },
          { status: 429, headers: HEADERS },
        );
      }
      if (error.code === "PSI_AUTH") {
        return NextResponse.json(
          { error: "PSI_AUTH", message: "PageSpeed API 인증 또는 설정을 확인해 주세요." },
          { status: 502, headers: HEADERS },
        );
      }
      if (error.code === "PSI_TIMEOUT") {
        return NextResponse.json(
          { error: "PSI_TIMEOUT", message: "측정 시간이 75초를 초과했습니다. 잠시 후 다시 시도해 주세요." },
          { status: 504, headers: HEADERS },
        );
      }
      if (error.code === "PSI_INVALID") {
        return NextResponse.json(
          { error: "PSI_INVALID", message: "선택한 페이지의 정상적인 Lighthouse 결과를 받지 못했습니다." },
          { status: 502, headers: HEADERS },
        );
      }
    }
    const message = cacheOnly
      ? "저장된 PageSpeed 측정 결과를 조회하지 못했습니다."
      : hasKey
        ? "PageSpeed API 호출에 실패했습니다. 잠시 후 다시 시도해주세요."
        : "PageSpeed API 키가 설정되지 않았습니다. PAGESPEED_API_KEY 환경변수를 확인해주세요.";

    return NextResponse.json(
      { error: "PSI_ERROR", message },
      { status: 502, headers: HEADERS },
    );
  }
}

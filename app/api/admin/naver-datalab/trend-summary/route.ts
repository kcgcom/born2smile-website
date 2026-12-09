import { NextRequest } from "next/server";
import * as Sentry from "@sentry/nextjs";
import { verifyAdminRequest, unauthorizedResponse } from "../../_lib/auth";
import {
  getTrendOverviewWithGapData,
  VALID_PERIODS,
  type TrendDetailScope,
  type TrendOverviewMode,
} from "@/lib/naver-datalab/trend-overview";

export const maxDuration = 30;

export async function GET(request: NextRequest) {
  const auth = await verifyAdminRequest(request);
  if (!auth.ok) return unauthorizedResponse(auth);

  const requestedMode = request.nextUrl.searchParams.get("mode") ?? "volume";
  const validModes = ["volume", "trend"] as const;
  if (!validModes.includes(requestedMode as (typeof validModes)[number])) {
    return Response.json(
      { error: "BAD_REQUEST", message: "유효하지 않은 모드입니다 (volume, trend)" },
      { status: 400, headers: { "Cache-Control": "private, no-store" } },
    );
  }
  const mode = requestedMode as TrendOverviewMode;
  const period = request.nextUrl.searchParams.get("period") ?? "3m";
  const force = request.nextUrl.searchParams.get("force") === "true";
  const requestedDetail = request.nextUrl.searchParams.get("detail") ?? "both";
  const validDetails = ["both", "short", "long"] as const;
  if (!validDetails.includes(requestedDetail as (typeof validDetails)[number])) {
    return Response.json(
      { error: "BAD_REQUEST", message: "유효하지 않은 상세 범위입니다 (both, short, long)" },
      { status: 400, headers: { "Cache-Control": "private, no-store" } },
    );
  }
  const detail = requestedDetail as TrendDetailScope;

  if (!VALID_PERIODS.includes(period as (typeof VALID_PERIODS)[number])) {
    return Response.json(
      { error: "BAD_REQUEST", message: "유효하지 않은 기간입니다 (1m, 3m, 1y, 3y, 10y)" },
      { status: 400, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  if (mode === "trend" && (!process.env.NAVER_DATALAB_CLIENT_ID || !process.env.NAVER_DATALAB_CLIENT_SECRET)) {
    return Response.json({ data: null }, { headers: { "Cache-Control": "private, no-store" } });
  }

  try {
    const data = await getTrendOverviewWithGapData(mode, force, detail);

    return Response.json(
      {
        data: {
          mode: data.mode,
          period: data.period,
          categories: data.categories,
          contentGap: data.contentGap,
          shortTermDetail: data.shortTermDetail,
          longTermDetail: data.longTermDetail,
          volumeSource: data.volumeSource,
          volumeCoverage: data.volumeCoverage,
          keywordTaxonomy: data.keywordTaxonomy,
          taxonomyMeta: data.taxonomyMeta,
        },
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    Sentry.captureException(error);
    const message = error instanceof Error ? error.message : "트렌드 요약 데이터를 불러올 수 없습니다";
    return Response.json(
      { error: "API_ERROR", message },
      { status: 500, headers: { "Cache-Control": "private, no-store" } },
    );
  }
}

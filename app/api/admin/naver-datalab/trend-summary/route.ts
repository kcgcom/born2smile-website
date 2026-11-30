import { NextRequest } from "next/server";
import * as Sentry from "@sentry/nextjs";
import { verifyAdminRequest, unauthorizedResponse } from "../../_lib/auth";
import { buildPageUpdateOpportunities, deriveInsightActions, generateFaqSuggestions } from "@/lib/trend-insights";
import { generateBlogBriefSuggestions, generatePageImprovementBriefs } from "@/lib/trend-briefs";
import { evaluateOpportunities, OPPORTUNITY_MODEL_VERSION } from "@/lib/opportunity-scoring";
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
  const validModes = ["volume", "trend", "strategy"] as const;
  if (!validModes.includes(requestedMode as (typeof validModes)[number])) {
    return Response.json(
      { error: "BAD_REQUEST", message: "유효하지 않은 모드입니다 (volume, trend, strategy)" },
      { status: 400, headers: { "Cache-Control": "private, no-store" } },
    );
  }
  const strategyMode = requestedMode === "strategy";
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

  if ((mode === "strategy" || mode === "trend") && (!process.env.NAVER_DATALAB_CLIENT_ID || !process.env.NAVER_DATALAB_CLIENT_SECRET)) {
    return Response.json({ data: null }, { headers: { "Cache-Control": "private, no-store" } });
  }

  try {
    const data = await getTrendOverviewWithGapData(mode, force, detail);

    if (strategyMode) {
      const opportunityEvaluations = evaluateOpportunities(data.contentGap);
      const insightActions = deriveInsightActions(opportunityEvaluations);
      const faqSuggestions = generateFaqSuggestions(data.contentGap, opportunityEvaluations);
      const pageOpportunities = buildPageUpdateOpportunities(data.contentGap, opportunityEvaluations);

      return Response.json(
        {
          data: {
            mode: "strategy",
            period: data.period,
            meta: {
              fetchedAt: new Date().toISOString(),
              taxonomyVersion: data.taxonomyMeta.version,
              taxonomySource: data.taxonomyMeta.source,
              scoringModelVersion: OPPORTUNITY_MODEL_VERSION,
            },
            contentGap: data.contentGap,
            opportunityEvaluations,
            insightActions,
            faqSuggestions,
            pageOpportunities,
            blogBriefs: generateBlogBriefSuggestions(data.contentGap, opportunityEvaluations),
            pageBriefs: generatePageImprovementBriefs(pageOpportunities, faqSuggestions),
            volumeSource: data.volumeSource,
            volumeCoverage: data.volumeCoverage,
          },
        },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    }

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

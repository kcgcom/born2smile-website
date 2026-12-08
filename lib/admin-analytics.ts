import { BetaAnalyticsDataClient } from "@google-analytics/data";
import { getKstComparisonPeriod } from "./date";
import { resolveGoogleCredentials } from "./google-workload-identity";
import {
  GA4_SECTIONS,
  MOVING_AVG_WINDOW_DAYS,
  buildSourceDetails,
  buildTopPageDetails,
  parseGA4BaseReports,
  shiftGaDate,
  type GA4ReportTuple,
} from "./ga4/parsers";

const GA4_PROPERTY_ID = process.env.GA4_PROPERTY_ID ?? "";
const GA4_SCOPE = "https://www.googleapis.com/auth/analytics.readonly";
const PRODUCTION_HOSTS = ["www.born2smile.co.kr", "born2smile.co.kr"];

const globalForGa4 = globalThis as typeof globalThis & {
  __born2smileGa4Client?: BetaAnalyticsDataClient;
};

function getClient(): BetaAnalyticsDataClient {
  if (globalForGa4.__born2smileGa4Client) return globalForGa4.__born2smileGa4Client;
  const resolved = resolveGoogleCredentials([GA4_SCOPE]);
  let client: BetaAnalyticsDataClient;
  if (resolved.kind === "wif") {
    client = new BetaAnalyticsDataClient(resolved.config);
  } else if (resolved.kind === "service-account-key") {
    client = new BetaAnalyticsDataClient({
      credentials: {
        client_email: resolved.key.client_email,
        private_key: resolved.key.private_key,
      },
    });
  } else {
    client = new BetaAnalyticsDataClient(); // ADC
  }
  globalForGa4.__born2smileGa4Client = client;
  return client;
}

function buildInListFilter(fieldName: string, values: string[]) {
  return {
    filter: {
      fieldName,
      inListFilter: { values },
    },
  };
}

function buildPrefixFilter(prefix: string) {
  return {
    filter: {
      fieldName: "pagePath",
      stringFilter: { matchType: "BEGINS_WITH" as const, value: prefix },
    },
  };
}

/** Query a specific page directly; do not infer zero from a top-pages list. */
export async function fetchPostGA4(path: string, start: string, end: string) {
  if (!GA4_PROPERTY_ID) throw new Error("GA4 is not configured");
  const [report] = await getClient().runReport({
    property: `properties/${GA4_PROPERTY_ID}`,
    dateRanges: [{ startDate: start, endDate: end }],
    metrics: [{ name: "screenPageViews" }, { name: "sessions" }],
    dimensionFilter: {
      andGroup: {
        expressions: [
          { filter: { fieldName: "pagePath", stringFilter: { matchType: "EXACT", value: path } } },
          { filter: { fieldName: "hostName", inListFilter: { values: PRODUCTION_HOSTS } } },
        ],
      },
    },
  }, { timeout: 15000 });
  const values = report.rows?.[0]?.metricValues;
  return {
    views: Number(values?.[0]?.value ?? 0),
    sessions: Number(values?.[1]?.value ?? 0),
    timeZone: report.metadata?.timeZone ?? "속성 설정 기준",
    thresholded: Boolean(report.metadata?.subjectToThresholding),
  };
}

export function getGA4PeriodDates(period: string): {
  start: string;
  end: string;
  compareStart: string;
  compareEnd: string;
} {
  const days = period === "28d" ? 28 : period === "7d" ? 7 : period === "30d" ? 30 : period === "180d" ? 180 : 90;
  return getKstComparisonPeriod(days);
}

export async function fetchGA4BaseReports({ start, end, compareStart, compareEnd }: ReturnType<typeof getGA4PeriodDates>) {
  if (!GA4_PROPERTY_ID) throw new Error("GA4_PROPERTY_ID 환경변수가 설정되지 않았습니다");
  const client = getClient();
  const property = `properties/${GA4_PROPERTY_ID}`;
  const currentRange = [{ startDate: start, endDate: end }];
  const dailyTrendRange = [{ startDate: shiftGaDate(start, -(MOVING_AVG_WINDOW_DAYS - 1)), endDate: end }];
  const summaryMetrics = [
    { name: "sessions" },
    { name: "totalUsers" },
    { name: "screenPageViews" },
    { name: "averageSessionDuration" },
    { name: "bounceRate" },
  ];

  const reports = await Promise.all([
    client.runReport({ property, dateRanges: currentRange, metrics: summaryMetrics }),
    client.runReport({ property, dateRanges: [{ startDate: compareStart, endDate: compareEnd }], metrics: summaryMetrics }),
    client.runReport({
      property,
      dateRanges: currentRange,
      dimensions: [{ name: "pagePath" }],
      metrics: [{ name: "screenPageViews" }, { name: "sessions" }],
      orderBys: [{ metric: { metricName: "screenPageViews" }, desc: true }],
      limit: 100,
    }),
    client.runReport({
      property,
      dateRanges: currentRange,
      dimensions: [{ name: "sessionSource" }],
      metrics: [{ name: "sessions" }],
      orderBys: [{ metric: { metricName: "sessions" }, desc: true }],
      limit: 8,
    }),
    client.runReport({
      property,
      dateRanges: currentRange,
      dimensions: [{ name: "deviceCategory" }],
      metrics: [{ name: "sessions" }],
      orderBys: [{ metric: { metricName: "sessions" }, desc: true }],
    }),
    client.runReport({
      property,
      dateRanges: dailyTrendRange,
      dimensions: [{ name: "date" }],
      metrics: [{ name: "sessions" }, { name: "screenPageViews" }],
      orderBys: [{ dimension: { dimensionName: "date" }, desc: false }],
    }),
    client.runReport({
      property,
      dateRanges: currentRange,
      dimensions: [{ name: "city" }],
      metrics: [{ name: "sessions" }],
      orderBys: [{ metric: { metricName: "sessions" }, desc: true }],
      limit: 10,
    }),
    client.runReport({
      property,
      dateRanges: currentRange,
      dimensions: [{ name: "newVsReturning" }],
      metrics: [{ name: "sessions" }],
    }),
    client.runReport({
      property,
      dateRanges: currentRange,
      dimensions: [{ name: "hour" }],
      metrics: [{ name: "sessions" }],
      orderBys: [{ dimension: { dimensionName: "hour" }, desc: false }],
    }),
    client.runReport({
      property,
      dateRanges: currentRange,
      dimensions: [{ name: "dayOfWeek" }],
      metrics: [{ name: "sessions" }],
      orderBys: [{ dimension: { dimensionName: "dayOfWeek" }, desc: false }],
    }),
  ]);
  return reports.map(([report]) => [report] as const);
}

export async function fetchGA4Data(
  dates: ReturnType<typeof getGA4PeriodDates>,
  scope: "basic" | "full",
  baseReports: Awaited<ReturnType<typeof fetchGA4BaseReports>>,
) {
  const { start, end, compareStart, compareEnd } = dates;
  const periodRange = { start, end };
  const parsed = parseGA4BaseReports(baseReports, periodRange);
  const baseResult = {
    propertyId: GA4_PROPERTY_ID,
    analyticsUrl: `https://analytics.google.com/analytics/web/#/p${GA4_PROPERTY_ID}/reports/intelligenthome`,
    dataAsOf: end,
    period: { start, end },
    comparePeriod: { start: compareStart, end: compareEnd },
    summary: parsed.summary,
    topPages: parsed.topPages,
    trafficSources: parsed.trafficSources,
    devices: parsed.devices,
    dailyTrend: parsed.dailyTrend,
    cities: parsed.cities,
    newVsReturning: parsed.newVsReturning,
    hourlyPattern: parsed.hourlyPattern,
    dowPattern: parsed.dowPattern,
  };

  if (scope === "basic") {
    return {
      ...baseResult,
      topPageDetails: {} as Record<string, never>,
      sourceDetails: {} as Record<string, never>,
    };
  }

  const client = getClient();
  const property = `properties/${GA4_PROPERTY_ID}`;
  const dateRanges = [{ startDate: start, endDate: end }];
  const dailyDateRanges = [{ startDate: shiftGaDate(start, -(MOVING_AVG_WINDOW_DAYS - 1)), endDate: end }];
  const { trackedSources, topPages, nonAggregatePages, sectionBuckets, sectionAggregates, aggregatePages } = parsed;

  const trackedPagePaths = Array.from(
    new Set([
      ...nonAggregatePages
        .slice(0, 12)
        .map((page) => page.path)
        .filter((path) => topPages.some((item) => item.path === path)),
      ...GA4_SECTIONS.flatMap((section) =>
        (sectionBuckets.get(section.key) ?? []).slice(0, 10).map((page) => page.path),
      ),
    ]),
  );

  const pagePathFilter = buildInListFilter("pagePath", trackedPagePaths.length > 0 ? trackedPagePaths : ["/"]);

  const [sourceReports, pageDailyReport, pageSourceReport, ...sectionReportPairs] = await Promise.all([
    trackedSources.length > 0
      ? Promise.all([
        client.runReport({
          property,
          dateRanges,
          dimensions: [{ name: "sessionSource" }],
          metrics: [
            { name: "sessions" },
            { name: "engagedSessions" },
            { name: "engagementRate" },
            { name: "averageSessionDuration" },
            { name: "bounceRate" },
            { name: "screenPageViews" },
          ],
          dimensionFilter: buildInListFilter("sessionSource", trackedSources),
          orderBys: [{ metric: { metricName: "sessions" }, desc: true }],
          limit: trackedSources.length,
        }),
        client.runReport({
          property,
          dateRanges,
          dimensions: [{ name: "sessionSource" }, { name: "landingPagePlusQueryString" }],
          metrics: [{ name: "sessions" }, { name: "screenPageViews" }],
          dimensionFilter: buildInListFilter("sessionSource", trackedSources),
          orderBys: [{ metric: { metricName: "sessions" }, desc: true }],
          limit: 100,
        }),
        client.runReport({
          property,
          dateRanges: dailyDateRanges,
          dimensions: [{ name: "sessionSource" }, { name: "date" }],
          metrics: [{ name: "sessions" }],
          dimensionFilter: buildInListFilter("sessionSource", trackedSources),
          orderBys: [
            { dimension: { dimensionName: "sessionSource" }, desc: false },
            { dimension: { dimensionName: "date" }, desc: false },
          ],
          limit: 5000,
        }),
        client.runReport({
          property,
          dateRanges,
          dimensions: [{ name: "sessionSource" }, { name: "deviceCategory" }],
          metrics: [{ name: "sessions" }],
          dimensionFilter: buildInListFilter("sessionSource", trackedSources),
          orderBys: [{ metric: { metricName: "sessions" }, desc: true }],
          limit: 100,
        }),
      ])
      : Promise.resolve<[null, null, null, null]>([null, null, null, null]),
    client.runReport({
      property,
      dateRanges: dailyDateRanges,
      dimensions: [{ name: "pagePath" }, { name: "date" }],
      metrics: [{ name: "sessions" }, { name: "screenPageViews" }],
      dimensionFilter: pagePathFilter,
      orderBys: [
        { dimension: { dimensionName: "pagePath" }, desc: false },
        { dimension: { dimensionName: "date" }, desc: false },
      ],
      limit: 10000,
    }),
    client.runReport({
      property,
      dateRanges,
      dimensions: [{ name: "pagePath" }, { name: "sessionSource" }],
      metrics: [{ name: "sessions" }],
      dimensionFilter: pagePathFilter,
      orderBys: [{ metric: { metricName: "sessions" }, desc: true }],
      limit: 500,
    }),
    ...GA4_SECTIONS.map(async (section) => {
      if (!sectionAggregates.get(section.key)) return { key: section.key, daily: null, source: null };
      const dimensionFilter = buildPrefixFilter(section.prefix);
      const [daily, source] = await Promise.all([
        client.runReport({
          property,
          dateRanges: dailyDateRanges,
          dimensions: [{ name: "date" }],
          metrics: [{ name: "sessions" }, { name: "screenPageViews" }],
          dimensionFilter,
          orderBys: [{ dimension: { dimensionName: "date" }, desc: false }],
        }),
        client.runReport({
          property,
          dateRanges,
          dimensions: [{ name: "sessionSource" }],
          metrics: [{ name: "sessions" }],
          dimensionFilter,
          orderBys: [{ metric: { metricName: "sessions" }, desc: true }],
          limit: 12,
        }),
      ]);
      return { key: section.key, daily: [daily[0]] as GA4ReportTuple, source: [source[0]] as GA4ReportTuple };
    }),
  ]);

  const [sourceSummaryReport, sourceLandingReport, sourceDailyReport, sourceDeviceReport] = sourceReports;
  const sourceDetails = buildSourceDetails(trackedSources, {
    summary: sourceSummaryReport ? [sourceSummaryReport[0]] : null,
    landing: sourceLandingReport ? [sourceLandingReport[0]] : null,
    daily: sourceDailyReport ? [sourceDailyReport[0]] : null,
    device: sourceDeviceReport ? [sourceDeviceReport[0]] : null,
  }, periodRange);

  const sectionReports = new Map(sectionReportPairs.map((item) => [item.key, { daily: item.daily, source: item.source }]));
  const topPageDetails = buildTopPageDetails({
    topPages,
    trackedPagePaths,
    aggregatePages,
    sectionBuckets,
    sectionReports,
    pageDailyReport: [pageDailyReport[0]],
    pageSourceReport: [pageSourceReport[0]],
    period: periodRange,
  });

  return {
    ...baseResult,
    topPageDetails,
    sourceDetails,
  };
}

export async function fetchBlogPostGA4Data(period: string) {
  if (!GA4_PROPERTY_ID) {
    throw new Error("GA4_PROPERTY_ID 환경변수가 설정되지 않았습니다");
  }

  const client = getClient();
  const days = period === "30d" ? 30 : period === "90d" ? 90 : period === "180d" ? 180 : 28;
  const { start, end } = getKstComparisonPeriod(days);

  const [report] = await client.runReport({
    property: `properties/${GA4_PROPERTY_ID}`,
    dateRanges: [{ startDate: start, endDate: end }],
    dimensions: [{ name: "pagePath" }],
    metrics: [{ name: "screenPageViews" }, { name: "averageSessionDuration" }],
    dimensionFilter: buildPrefixFilter("/blog/"),
    orderBys: [{ metric: { metricName: "screenPageViews" }, desc: true }],
    limit: 100,
  });

  const blogPostStats = (report?.rows ?? []).map((row) => ({
    path: row.dimensionValues?.[0]?.value ?? "",
    pageViews: Number(row.metricValues?.[0]?.value ?? 0),
    avgDuration: Math.round(Number(row.metricValues?.[1]?.value ?? 0)),
  }));

  return { blogPostStats, dataAsOf: end };
}

import type { protos } from "@google-analytics/data";
import { calcChange } from "@/lib/admin-utils";

export type GA4Report = protos.google.analytics.data.v1beta.IRunReportResponse | null | undefined;
export type GA4ReportTuple = readonly [GA4Report];

export interface GA4PageRow {
  path: string;
  views: number;
  sessions: number;
}

export interface GA4SectionConfig {
  key: "blog" | "treatments" | "research";
  prefix: string;
  aggregatePath: string;
  aggregateLabel: string;
  isBlogAggregate: boolean;
}

export const GA4_SECTIONS: readonly GA4SectionConfig[] = [
  {
    key: "blog",
    prefix: "/blog",
    aggregatePath: "/blog (전체)",
    aggregateLabel: "블로그 전체",
    isBlogAggregate: true,
  },
  {
    key: "treatments",
    prefix: "/treatments",
    aggregatePath: "/treatments (전체)",
    aggregateLabel: "치료 페이지 전체",
    isBlogAggregate: false,
  },
  {
    key: "research",
    prefix: "/research",
    aggregatePath: "/research (전체)",
    aggregateLabel: "리서치 전체",
    isBlogAggregate: false,
  },
];

const EXCLUDED_PREFIXES = ["/admin", "/api/"];
const DOW_LABELS = ["일", "월", "화", "수", "목", "금", "토"] as const;
const DOW_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

export function normalizeGaDate(raw: string): string {
  return raw.length === 8
    ? `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`
    : raw;
}

export interface GA4DatePeriod {
  start: string;
  end: string;
}

export interface DailyTrendPoint {
  date: string;
  sessions: number;
  pageviews: number;
  movingAvg7?: number;
}

export const MOVING_AVG_WINDOW_DAYS = 7;

export function shiftGaDate(isoDate: string, offsetDays: number): string {
  const ms = Date.parse(`${isoDate}T00:00:00Z`);
  if (!Number.isFinite(ms)) return isoDate;
  return new Date(ms + offsetDays * 86_400_000).toISOString().slice(0, 10);
}

function enumerateDates(start: string, end: string): string[] {
  const startMs = Date.parse(`${start}T00:00:00Z`);
  const endMs = Date.parse(`${end}T00:00:00Z`);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || startMs > endMs) {
    return [];
  }
  const dates: string[] = [];
  for (let ms = startMs; ms <= endMs; ms += 86_400_000) {
    dates.push(new Date(ms).toISOString().slice(0, 10));
  }
  return dates;
}

export function fillDailyTrend(
  rows: Array<{ date: string; sessions: number; pageviews: number }>,
  period?: GA4DatePeriod,
): DailyTrendPoint[] {
  if (!period) return rows;
  const leadDays = MOVING_AVG_WINDOW_DAYS - 1;
  const leadStart = shiftGaDate(period.start, -leadDays);
  const extendedDates = enumerateDates(leadStart, period.end);
  if (extendedDates.length <= leadDays) return rows;

  const byDate = new Map(rows.map((row) => [row.date, row]));
  const extended = extendedDates.map(
    (date) => byDate.get(date) ?? { date, sessions: 0, pageviews: 0 },
  );

  let rollingSum = 0;
  for (let i = 0; i < leadDays; i++) {
    rollingSum += extended[i].sessions;
  }

  const result: DailyTrendPoint[] = [];
  for (let i = leadDays; i < extended.length; i++) {
    rollingSum += extended[i].sessions;
    if (i >= MOVING_AVG_WINDOW_DAYS) {
      rollingSum -= extended[i - MOVING_AVG_WINDOW_DAYS].sessions;
    }
    result.push({
      ...extended[i],
      movingAvg7: Math.round((rollingSum / MOVING_AVG_WINDOW_DAYS) * 10) / 10,
    });
  }
  return result;
}

function roundPct(part: number, total: number): number {
  return total > 0 ? Math.round((part / total) * 1000) / 10 : 0;
}

function roundRatio2(numerator: number, denominator: number): number {
  return denominator > 0 ? Math.round((numerator / denominator) * 100) / 100 : 0;
}

function createPathAggregate(pages: GA4PageRow[], aggregatePath: string): GA4PageRow | null {
  if (pages.length === 0) return null;
  return {
    path: aggregatePath,
    views: pages.reduce((sum, page) => sum + page.views, 0),
    sessions: pages.reduce((sum, page) => sum + page.sessions, 0),
  };
}

export function parseGA4BaseReports(
  baseReports: readonly GA4ReportTuple[],
  period?: GA4DatePeriod,
) {
  const [
    currentReport,
    compareReport,
    pagesReport,
    sourcesReport,
    devicesReport,
    dailyReport,
    cityReport,
    returningReport,
    hourReport,
    dayOfWeekReport,
  ] = baseReports;

  const cur = currentReport?.[0]?.rows?.[0]?.metricValues ?? [];
  const prev = compareReport?.[0]?.rows?.[0]?.metricValues ?? [];
  const getVal = (arr: typeof cur, i: number) => Number(arr[i]?.value ?? 0);

  const prevSessions = getVal(prev, 0);
  const rawBounceDiffPp = prevSessions === 0
    ? null
    : Math.round((getVal(cur, 4) - getVal(prev, 4)) * 1000) / 10;

  const summary = {
    sessions: {
      value: Math.round(getVal(cur, 0)),
      change: calcChange(getVal(cur, 0), prevSessions),
    },
    users: {
      value: Math.round(getVal(cur, 1)),
      change: calcChange(getVal(cur, 1), getVal(prev, 1)),
    },
    pageviews: {
      value: Math.round(getVal(cur, 2)),
      change: calcChange(getVal(cur, 2), getVal(prev, 2)),
    },
    avgDuration: {
      value: Math.round(getVal(cur, 3)),
      change: calcChange(getVal(cur, 3), getVal(prev, 3)),
    },
    bounceRate: {
      value: Math.round(getVal(cur, 4) * 1000) / 10,
      change: rawBounceDiffPp === 0 ? 0 : rawBounceDiffPp,
    },
  };

  const totalSessions = summary.sessions.value || 1;

  const topSourceRows = (sourcesReport?.[0]?.rows ?? [])
    .map((row) => ({
      source: row.dimensionValues?.[0]?.value ?? "(unknown)",
      sessions: Number(row.metricValues?.[0]?.value ?? 0),
    }))
    .filter((row) => row.source && row.sessions > 0);

  const trackedSources = topSourceRows.map((row) => row.source);
  const trafficSources = topSourceRows.map((row) => ({
    source: row.source,
    sessions: row.sessions,
    percentage: roundPct(row.sessions, totalSessions),
  }));

  const rawTopPages: GA4PageRow[] = (pagesReport?.[0]?.rows ?? [])
    .map((row) => ({
      path: row.dimensionValues?.[0]?.value ?? "",
      views: Number(row.metricValues?.[0]?.value ?? 0),
      sessions: Number(row.metricValues?.[1]?.value ?? 0),
    }))
    .filter((p) => !EXCLUDED_PREFIXES.some((prefix) => p.path.startsWith(prefix)));

  const sectionBuckets = new Map<GA4SectionConfig["key"], GA4PageRow[]>(
    GA4_SECTIONS.map((section) => [
      section.key,
      rawTopPages.filter((page) => page.path.startsWith(section.prefix)),
    ]),
  );

  const nonAggregatePages = rawTopPages.filter(
    (page) => !GA4_SECTIONS.some((section) => page.path.startsWith(section.prefix)),
  );

  const sectionAggregates = new Map<GA4SectionConfig["key"], GA4PageRow | null>(
    GA4_SECTIONS.map((section) => [
      section.key,
      createPathAggregate(sectionBuckets.get(section.key) ?? [], section.aggregatePath),
    ]),
  );

  const aggregatePages = GA4_SECTIONS
    .map((section) => sectionAggregates.get(section.key) ?? null)
    .filter((page): page is GA4PageRow => page !== null);

  const topPages = [...nonAggregatePages, ...aggregatePages]
    .sort((a, b) => b.views - a.views)
    .slice(0, 10);

  const devices = (devicesReport?.[0]?.rows ?? []).map((row) => {
    const sessions = Number(row.metricValues?.[0]?.value ?? 0);
    return {
      category: row.dimensionValues?.[0]?.value ?? "unknown",
      sessions,
      percentage: roundPct(sessions, totalSessions),
    };
  });

  const dailyTrend = fillDailyTrend(
    (dailyReport?.[0]?.rows ?? []).map((row) => ({
      date: normalizeGaDate(row.dimensionValues?.[0]?.value ?? ""),
      sessions: Number(row.metricValues?.[0]?.value ?? 0),
      pageviews: Number(row.metricValues?.[1]?.value ?? 0),
    })),
    period,
  );

  const cities = (cityReport?.[0]?.rows ?? [])
    .map((row) => ({
      city: row.dimensionValues?.[0]?.value ?? "(unknown)",
      sessions: Number(row.metricValues?.[0]?.value ?? 0),
    }))
    .filter((c) => c.city !== "(not set)")
    .map((c) => ({
      ...c,
      percentage: roundPct(c.sessions, totalSessions),
    }));

  const returningRaw = returningReport?.[0]?.rows ?? [];
  let newSessions = 0;
  let returningSessions = 0;
  let unclassifiedSessions = 0;
  for (const row of returningRaw) {
    const dim = row.dimensionValues?.[0]?.value ?? "";
    const sessions = Number(row.metricValues?.[0]?.value ?? 0);
    if (sessions <= 0) continue;
    if (dim === "new") newSessions += sessions;
    else if (dim === "returning") returningSessions += sessions;
    else unclassifiedSessions += sessions;
  }
  const returningTotal = newSessions + returningSessions + unclassifiedSessions;
  const newVsReturning = [
    { label: "신규", sessions: newSessions, percentage: roundPct(newSessions, returningTotal) },
    { label: "재방문", sessions: returningSessions, percentage: roundPct(returningSessions, returningTotal) },
    ...(unclassifiedSessions > 0
      ? [{ label: "미분류", sessions: unclassifiedSessions, percentage: roundPct(unclassifiedSessions, returningTotal) }]
      : []),
  ];

  const hourlyMap = new Map<number, number>();
  for (let h = 0; h < 24; h++) hourlyMap.set(h, 0);
  for (const row of hourReport?.[0]?.rows ?? []) {
    hourlyMap.set(parseInt(row.dimensionValues?.[0]?.value ?? "0", 10), Number(row.metricValues?.[0]?.value ?? 0));
  }
  const hourlyPattern = Array.from(hourlyMap.entries()).map(([hour, sessions]) => ({
    hour: `${String(hour).padStart(2, "0")}시`,
    sessions,
  }));

  const dowMap = new Map<number, number>();
  for (let d = 0; d < 7; d++) dowMap.set(d, 0);
  for (const row of dayOfWeekReport?.[0]?.rows ?? []) {
    dowMap.set(parseInt(row.dimensionValues?.[0]?.value ?? "0", 10), Number(row.metricValues?.[0]?.value ?? 0));
  }
  const dowPattern = DOW_ORDER.map((d) => ({
    day: DOW_LABELS[d],
    sessions: dowMap.get(d) ?? 0,
  }));

  return {
    summary,
    trackedSources,
    trafficSources,
    topPages,
    nonAggregatePages,
    sectionBuckets,
    sectionAggregates,
    aggregatePages,
    devices,
    dailyTrend,
    cities,
    newVsReturning,
    hourlyPattern,
    dowPattern,
  };
}

export function buildSourceDetails(
  trackedSources: string[],
  reports: {
    summary: GA4ReportTuple | null;
    landing: GA4ReportTuple | null;
    daily: GA4ReportTuple | null;
    device: GA4ReportTuple | null;
  },
  period?: GA4DatePeriod,
) {
  return Object.fromEntries(
    trackedSources.map((source) => {
      const summaryRow = (reports.summary?.[0]?.rows ?? []).find(
        (row) => row.dimensionValues?.[0]?.value === source,
      );
      const sourceSessions = Number(summaryRow?.metricValues?.[0]?.value ?? 0);
      const engagedSessions = Number(summaryRow?.metricValues?.[1]?.value ?? 0);
      const engagementRate = Number(summaryRow?.metricValues?.[2]?.value ?? 0);
      const avgDuration = Number(summaryRow?.metricValues?.[3]?.value ?? 0);
      const bounceRate = Number(summaryRow?.metricValues?.[4]?.value ?? 0);
      const pageviews = Number(summaryRow?.metricValues?.[5]?.value ?? 0);

      const topLandingPages = (reports.landing?.[0]?.rows ?? [])
        .filter((row) => row.dimensionValues?.[0]?.value === source)
        .map((row) => ({
          path: row.dimensionValues?.[1]?.value || "(landing page unknown)",
          sessions: Number(row.metricValues?.[0]?.value ?? 0),
          views: Number(row.metricValues?.[1]?.value ?? 0),
        }))
        .slice(0, 8);

      const dailyTrend = fillDailyTrend(
        (reports.daily?.[0]?.rows ?? [])
          .filter((row) => row.dimensionValues?.[0]?.value === source)
          .map((row) => ({
            date: normalizeGaDate(row.dimensionValues?.[1]?.value ?? ""),
            sessions: Number(row.metricValues?.[0]?.value ?? 0),
            pageviews: 0,
          })),
        period,
      );

      const devices = (reports.device?.[0]?.rows ?? [])
        .filter((row) => row.dimensionValues?.[0]?.value === source)
        .map((row) => {
          const sessions = Number(row.metricValues?.[0]?.value ?? 0);
          return {
            category: row.dimensionValues?.[1]?.value ?? "unknown",
            sessions,
            percentage: roundPct(sessions, sourceSessions),
          };
        });

      return [
        source,
        {
          summary: {
            sessions: sourceSessions,
            engagedSessions,
            engagementRate: Math.round(engagementRate * 1000) / 10,
            avgDuration: Math.round(avgDuration),
            bounceRate: Math.round(bounceRate * 1000) / 10,
            pageviewsPerSession: roundRatio2(pageviews, sourceSessions),
          },
          topLandingPages,
          dailyTrend,
          devices,
        },
      ];
    }),
  );
}

export function buildTopPageDetails(args: {
  topPages: GA4PageRow[];
  trackedPagePaths: string[];
  aggregatePages: GA4PageRow[];
  sectionBuckets: Map<GA4SectionConfig["key"], GA4PageRow[]>;
  sectionReports: Map<GA4SectionConfig["key"], { daily: GA4ReportTuple | null; source: GA4ReportTuple | null }>;
  pageDailyReport: GA4ReportTuple;
  pageSourceReport: GA4ReportTuple;
  period?: GA4DatePeriod;
}) {
  const {
    topPages,
    trackedPagePaths,
    aggregatePages,
    sectionBuckets,
    sectionReports,
    pageDailyReport,
    pageSourceReport,
    period,
  } = args;

  const aggregatePathSet = new Set(GA4_SECTIONS.map((section) => section.aggregatePath));
  const sectionByAggregatePath = new Map(GA4_SECTIONS.map((section) => [section.aggregatePath, section]));

  const detailPages: GA4PageRow[] = [
    ...topPages.filter((page) => !aggregatePathSet.has(page.path)),
    ...GA4_SECTIONS.flatMap((section) =>
      (sectionBuckets.get(section.key) ?? [])
        .filter((page) => trackedPagePaths.includes(page.path))
        .filter((page) => !topPages.some((item) => item.path === page.path)),
    ),
  ];

  return Object.fromEntries(
    [...aggregatePages, ...detailPages].map((page) => {
      const section = sectionByAggregatePath.get(page.path);
      if (section) {
        const reports = sectionReports.get(section.key);
        const dailyTrend = fillDailyTrend(
          (reports?.daily?.[0]?.rows ?? []).map((row) => ({
            date: normalizeGaDate(row.dimensionValues?.[0]?.value ?? ""),
            sessions: Number(row.metricValues?.[0]?.value ?? 0),
            pageviews: Number(row.metricValues?.[1]?.value ?? 0),
          })),
          period,
        );
        const sources = (reports?.source?.[0]?.rows ?? []).map((row) => {
          const sessions = Number(row.metricValues?.[0]?.value ?? 0);
          return {
            source: row.dimensionValues?.[0]?.value ?? "(unknown)",
            sessions,
            percentage: roundPct(sessions, page.sessions),
          };
        });
        const topChildPages = [...(sectionBuckets.get(section.key) ?? [])]
          .sort((a, b) => b.views - a.views)
          .slice(0, 10);

        return [
          page.path,
          {
            isBlogAggregate: section.isBlogAggregate,
            isSectionAggregate: true,
            aggregateLabel: section.aggregateLabel,
            summary: {
              views: page.views,
              sessions: page.sessions,
              pageviewsPerSession: roundRatio2(page.views, page.sessions),
            },
            dailyTrend,
            sources,
            topChildPages,
          },
        ];
      }

      const dailyTrend = fillDailyTrend(
        (pageDailyReport[0]?.rows ?? [])
          .filter((row) => row.dimensionValues?.[0]?.value === page.path)
          .map((row) => ({
            date: normalizeGaDate(row.dimensionValues?.[1]?.value ?? ""),
            sessions: Number(row.metricValues?.[0]?.value ?? 0),
            pageviews: Number(row.metricValues?.[1]?.value ?? 0),
          })),
        period,
      );
      const sources = (pageSourceReport[0]?.rows ?? [])
        .filter((row) => row.dimensionValues?.[0]?.value === page.path)
        .map((row) => {
          const sessions = Number(row.metricValues?.[0]?.value ?? 0);
          return {
            source: row.dimensionValues?.[1]?.value ?? "(unknown)",
            sessions,
            percentage: roundPct(sessions, page.sessions),
          };
        })
        .slice(0, 10);

      return [
        page.path,
        {
          isBlogAggregate: false,
          isSectionAggregate: false,
          aggregateLabel: null,
          summary: {
            views: page.views,
            sessions: page.sessions,
            pageviewsPerSession: roundRatio2(page.views, page.sessions),
          },
          dailyTrend,
          sources,
          topChildPages: [],
        },
      ];
    }),
  );
}

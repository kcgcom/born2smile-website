import assert from "node:assert/strict";
import test from "node:test";
import { buildSourceDetails, buildTopPageDetails, fillDailyTrend, type GA4ReportTuple } from "../lib/ga4/parsers";

test("fillDailyTrend pads leading, interior, and trailing zero-session dates across the period", () => {
  const result = fillDailyTrend(
    [
      { date: "2026-11-03", sessions: 4, pageviews: 10 },
      { date: "2026-11-05", sessions: 2, pageviews: 5 },
    ],
    { start: "2026-11-01", end: "2026-11-06" },
  );

  assert.deepEqual(result, [
    { date: "2026-11-01", sessions: 0, pageviews: 0 },
    { date: "2026-11-02", sessions: 0, pageviews: 0 },
    { date: "2026-11-03", sessions: 4, pageviews: 10 },
    { date: "2026-11-04", sessions: 0, pageviews: 0 },
    { date: "2026-11-05", sessions: 2, pageviews: 5 },
    { date: "2026-11-06", sessions: 0, pageviews: 0 },
  ]);
});

test("buildSourceDetails aligns every source dailyTrend to the exact configured period", () => {
  const summary: GA4ReportTuple = [{
    rows: [
      {
        dimensionValues: [{ value: "naver" }],
        metricValues: [
          { value: "10" },
          { value: "7" },
          { value: "0.7" },
          { value: "90" },
          { value: "0.3" },
          { value: "18" },
        ],
      },
    ],
  }];
  const daily: GA4ReportTuple = [{
    rows: [
      {
        dimensionValues: [{ value: "naver" }, { value: "20261102" }],
        metricValues: [{ value: "6" }],
      },
      {
        dimensionValues: [{ value: "naver" }, { value: "20261104" }],
        metricValues: [{ value: "4" }],
      },
    ],
  }];

  const details = buildSourceDetails(
    ["naver"],
    { summary, landing: null, daily, device: null },
    { start: "2026-11-01", end: "2026-11-05" },
  );

  assert.deepEqual(details.naver.dailyTrend, [
    { date: "2026-11-01", sessions: 0, pageviews: 0 },
    { date: "2026-11-02", sessions: 6, pageviews: 0 },
    { date: "2026-11-03", sessions: 0, pageviews: 0 },
    { date: "2026-11-04", sessions: 4, pageviews: 0 },
    { date: "2026-11-05", sessions: 0, pageviews: 0 },
  ]);
});

test("buildTopPageDetails aligns individual page dailyTrend to the exact configured period", () => {
  const pageDailyReport: GA4ReportTuple = [{
    rows: [
      {
        dimensionValues: [{ value: "/contact" }, { value: "20261102" }],
        metricValues: [{ value: "3" }, { value: "5" }],
      },
    ],
  }];
  const pageSourceReport: GA4ReportTuple = [{ rows: [] }];

  const details = buildTopPageDetails({
    topPages: [{ path: "/contact", views: 5, sessions: 3 }],
    trackedPagePaths: ["/contact"],
    aggregatePages: [],
    sectionBuckets: new Map(),
    sectionReports: new Map(),
    pageDailyReport,
    pageSourceReport,
    period: { start: "2026-11-01", end: "2026-11-03" },
  });

  assert.deepEqual(details["/contact"].dailyTrend, [
    { date: "2026-11-01", sessions: 0, pageviews: 0 },
    { date: "2026-11-02", sessions: 3, pageviews: 5 },
    { date: "2026-11-03", sessions: 0, pageviews: 0 },
  ]);
});

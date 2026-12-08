import assert from "node:assert/strict";
import test from "node:test";
import {
  buildSourceDetails,
  buildTopPageDetails,
  fillDailyTrend,
  parseGA4BaseReports,
  shiftGaDate,
  type GA4ReportTuple,
} from "../lib/ga4/parsers";

test("shiftGaDate shifts calendar dates accurately across month boundaries", () => {
  assert.equal(shiftGaDate("2026-11-01", -6), "2026-10-26");
  assert.equal(shiftGaDate("2026-03-02", -6), "2026-02-24");
});

test("parseGA4BaseReports converts GA4 bounceRate ratio (0..1) into percentage and %p diff", () => {
  const emptyReport: GA4ReportTuple = [{ rows: [] }];
  const currentReport: GA4ReportTuple = [{
    rows: [{
      metricValues: [
        { value: "2768" },
        { value: "2533" },
        { value: "3558" },
        { value: "107.3" },
        { value: "0.3276734" },
      ],
    }],
  }];
  const compareReport: GA4ReportTuple = [{
    rows: [{
      metricValues: [
        { value: "1633" },
        { value: "1499" },
        { value: "1988" },
        { value: "86.2" },
        { value: "0.3043478" },
      ],
    }],
  }];

  const parsed = parseGA4BaseReports(
    [
      currentReport,
      compareReport,
      emptyReport,
      emptyReport,
      emptyReport,
      emptyReport,
      emptyReport,
      emptyReport,
      emptyReport,
      emptyReport,
    ],
    { start: "2026-11-10", end: "2026-11-12" },
  );

  assert.deepEqual(parsed.summary.bounceRate, {
    value: 32.8,
    change: 2.3,
  });

  const withoutCompare = parseGA4BaseReports(
    [
      currentReport,
      emptyReport,
      emptyReport,
      emptyReport,
      emptyReport,
      emptyReport,
      emptyReport,
      emptyReport,
      emptyReport,
      emptyReport,
    ],
    { start: "2026-11-10", end: "2026-11-12" },
  );

  assert.deepEqual(withoutCompare.summary.bounceRate, {
    value: 32.8,
    change: null,
  });
});

test("parseGA4BaseReports includes unclassified newVsReturning sessions and normalizes percentages to breakdown total", () => {
  const emptyReport: GA4ReportTuple = [{ rows: [] }];
  const currentReport: GA4ReportTuple = [{
    rows: [{
      metricValues: [
        { value: "100" },
        { value: "90" },
        { value: "150" },
        { value: "60" },
        { value: "0.3" },
      ],
    }],
  }];
  const returningWithNotSet: GA4ReportTuple = [{
    rows: [
      { dimensionValues: [{ value: "new" }], metricValues: [{ value: "60" }] },
      { dimensionValues: [{ value: "returning" }], metricValues: [{ value: "25" }] },
      { dimensionValues: [{ value: "(not set)" }], metricValues: [{ value: "10" }] },
      { dimensionValues: [{ value: "" }], metricValues: [{ value: "5" }] },
    ],
  }];

  const withUnclassified = parseGA4BaseReports([
    currentReport,
    emptyReport,
    emptyReport,
    emptyReport,
    emptyReport,
    emptyReport,
    emptyReport,
    returningWithNotSet,
    emptyReport,
    emptyReport,
  ]);

  assert.deepEqual(withUnclassified.newVsReturning, [
    { label: "신규", sessions: 60, percentage: 60 },
    { label: "재방문", sessions: 25, percentage: 25 },
    { label: "미분류", sessions: 15, percentage: 15 },
  ]);

  const returningOnlyKnown: GA4ReportTuple = [{
    rows: [
      { dimensionValues: [{ value: "new" }], metricValues: [{ value: "75" }] },
      { dimensionValues: [{ value: "returning" }], metricValues: [{ value: "25" }] },
    ],
  }];

  const withoutUnclassified = parseGA4BaseReports([
    currentReport,
    emptyReport,
    emptyReport,
    emptyReport,
    emptyReport,
    emptyReport,
    emptyReport,
    returningOnlyKnown,
    emptyReport,
    emptyReport,
  ]);

  assert.deepEqual(withoutUnclassified.newVsReturning, [
    { label: "신규", sessions: 75, percentage: 75 },
    { label: "재방문", sessions: 25, percentage: 25 },
  ]);
});

test("fillDailyTrend uses 6-day lead-in rows for 7-day moving average and trims to period", () => {
  const result = fillDailyTrend(
    [
      // 6-day lead-in window (2026-10-26 ~ 2026-10-31): total 14 sessions
      { date: "2026-10-26", sessions: 7, pageviews: 10 },
      { date: "2026-10-31", sessions: 7, pageviews: 10 },
      // Display period (2026-11-01 ~ 2026-11-03)
      { date: "2026-11-01", sessions: 7, pageviews: 12 },
      { date: "2026-11-03", sessions: 14, pageviews: 20 },
    ],
    { start: "2026-11-01", end: "2026-11-03" },
  );

  // 11-01 window [10-26..11-01] = 7+0+0+0+0+7+7 = 21 -> 3.0
  // 11-02 window [10-27..11-02] = 0+0+0+0+7+7+0 = 14 -> 2.0
  // 11-03 window [10-28..11-03] = 0+0+0+7+7+0+14 = 28 -> 4.0
  assert.deepEqual(result, [
    { date: "2026-11-01", sessions: 7, pageviews: 12, movingAvg7: 3 },
    { date: "2026-11-02", sessions: 0, pageviews: 0, movingAvg7: 2 },
    { date: "2026-11-03", sessions: 14, pageviews: 20, movingAvg7: 4 },
  ]);
});

test("buildSourceDetails aligns every source dailyTrend and movingAvg7 to the exact configured period", () => {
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
        dimensionValues: [{ value: "naver" }, { value: "20261030" }],
        metricValues: [{ value: "7" }],
      },
      {
        dimensionValues: [{ value: "naver" }, { value: "20261102" }],
        metricValues: [{ value: "7" }],
      },
    ],
  }];

  const details = buildSourceDetails(
    ["naver"],
    { summary, landing: null, daily, device: null },
    { start: "2026-11-01", end: "2026-11-03" },
  );

  assert.deepEqual(details.naver.dailyTrend, [
    { date: "2026-11-01", sessions: 0, pageviews: 0, movingAvg7: 1 },
    { date: "2026-11-02", sessions: 7, pageviews: 0, movingAvg7: 2 },
    { date: "2026-11-03", sessions: 0, pageviews: 0, movingAvg7: 2 },
  ]);
});

test("buildTopPageDetails aligns individual page dailyTrend and movingAvg7 to the exact configured period", () => {
  const pageDailyReport: GA4ReportTuple = [{
    rows: [
      {
        dimensionValues: [{ value: "/contact" }, { value: "20261028" }],
        metricValues: [{ value: "7" }, { value: "9" }],
      },
      {
        dimensionValues: [{ value: "/contact" }, { value: "20261102" }],
        metricValues: [{ value: "7" }, { value: "10" }],
      },
    ],
  }];
  const pageSourceReport: GA4ReportTuple = [{ rows: [] }];

  const details = buildTopPageDetails({
    topPages: [{ path: "/contact", views: 10, sessions: 7 }],
    trackedPagePaths: ["/contact"],
    aggregatePages: [],
    sectionBuckets: new Map(),
    sectionReports: new Map(),
    pageDailyReport,
    pageSourceReport,
    period: { start: "2026-11-01", end: "2026-11-03" },
  });

  assert.deepEqual(details["/contact"].dailyTrend, [
    { date: "2026-11-01", sessions: 0, pageviews: 0, movingAvg7: 1 },
    { date: "2026-11-02", sessions: 7, pageviews: 10, movingAvg7: 2 },
    { date: "2026-11-03", sessions: 0, pageviews: 0, movingAvg7: 2 },
  ]);
});

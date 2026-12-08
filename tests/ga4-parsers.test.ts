import assert from "node:assert/strict";
import test from "node:test";
import {
  buildSourceDetails,
  buildTopPageDetails,
  fillDailyTrend,
  shiftGaDate,
  type GA4ReportTuple,
} from "../lib/ga4/parsers";

test("shiftGaDate shifts calendar dates accurately across month boundaries", () => {
  assert.equal(shiftGaDate("2026-11-01", -6), "2026-10-26");
  assert.equal(shiftGaDate("2026-03-02", -6), "2026-02-24");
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

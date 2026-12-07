import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildPerformanceAnalytics,
  compareBusinessProfileWithSite,
  normalizePhoneDigits,
  normalizeWebsiteUrl,
  parseBusinessInfoPayload,
  parseBusinessProfilePeriod,
  parseReviewsPayload,
  parseSearchKeywordsPayload,
} from "../lib/admin-business-profile";

test("기간 파라미터는 30d·90d·180d만 허용하고 기본값은 30d다", () => {
  assert.equal(parseBusinessProfilePeriod(null), "30d");
  assert.equal(parseBusinessProfilePeriod("30d"), "30d");
  assert.equal(parseBusinessProfilePeriod("90d"), "90d");
  assert.equal(parseBusinessProfilePeriod("180d"), "180d");
  assert.equal(parseBusinessProfilePeriod("365d"), "30d");
});

test("한국 전화번호와 웹사이트 주소를 일관되게 정규화한다", () => {
  assert.equal(normalizePhoneDigits("+82 1833-7552"), "18337552");
  assert.equal(normalizePhoneDigits("1833-7552"), "18337552");
  assert.equal(normalizePhoneDigits("+82 31-988-2875"), "0319882875");
  assert.equal(normalizePhoneDigits("+82 031-988-2875"), "0319882875");
  assert.equal(normalizePhoneDigits("031-988-2875"), "0319882875");

  assert.equal(normalizeWebsiteUrl("https://www.born2smile.co.kr/"), "born2smile.co.kr");
  assert.equal(normalizeWebsiteUrl("http://born2smile.co.kr"), "born2smile.co.kr");
  assert.equal(normalizeWebsiteUrl("https://www.born2smile.co.kr/treatments/"), "born2smile.co.kr/treatments");
});

test("일별 성과 시계열에서 지표·증감률·기기/채널 비중·행동률을 계산한다", () => {
  const analytics = buildPerformanceAnalytics(
    {
      multiDailyMetricTimeSeries: [
        {
          dailyMetricTimeSeries: [
            {
              dailyMetric: "BUSINESS_IMPRESSIONS_MOBILE_MAPS",
              timeSeries: {
                datedValues: [
                  { date: { year: 2026, month: 10, day: 1 }, value: 40 },
                  { date: { year: 2026, month: 10, day: 10 }, value: 60 },
                  { date: { year: 2026, month: 10, day: 11 }, value: 20 },
                ],
              },
            },
            {
              dailyMetric: "BUSINESS_IMPRESSIONS_DESKTOP_MAPS",
              timeSeries: {
                datedValues: [
                  { date: { year: 2026, month: 10, day: 1 }, value: 10 },
                  { date: { year: 2026, month: 10, day: 10 }, value: 20 },
                ],
              },
            },
            {
              dailyMetric: "BUSINESS_IMPRESSIONS_MOBILE_SEARCH",
              timeSeries: {
                datedValues: [
                  { date: { year: 2026, month: 10, day: 1 }, value: 25 },
                  { date: { year: 2026, month: 10, day: 10 }, value: 40 },
                ],
              },
            },
            {
              dailyMetric: "BUSINESS_IMPRESSIONS_DESKTOP_SEARCH",
              timeSeries: {
                datedValues: [
                  { date: { year: 2026, month: 10, day: 1 }, value: 25 },
                  { date: { year: 2026, month: 10, day: 10 }, value: 60 },
                ],
              },
            },
            {
              dailyMetric: "BUSINESS_DIRECTION_REQUESTS",
              timeSeries: {
                datedValues: [
                  { date: { year: 2026, month: 10, day: 1 }, value: 5 },
                  { date: { year: 2026, month: 10, day: 10 }, value: 10 },
                ],
              },
            },
            {
              dailyMetric: "CALL_CLICKS",
              timeSeries: {
                datedValues: [
                  { date: { year: 2026, month: 10, day: 1 }, value: 5 },
                  { date: { year: 2026, month: 10, day: 10 }, value: 5 },
                ],
              },
            },
            {
              dailyMetric: "WEBSITE_CLICKS",
              timeSeries: {
                datedValues: [
                  { date: { year: 2026, month: 10, day: 1 }, value: 10 },
                  { date: { year: 2026, month: 10, day: 11 }, value: 5 },
                ],
              },
            },
          ],
        },
      ],
    },
    "2026-10-10",
    "2026-10-11",
    "2026-10-01",
    "2026-10-09",
  );

  assert.equal(analytics.metrics[0].label, "지도 노출");
  assert.equal(analytics.metrics[0].current, 100);
  assert.equal(analytics.metrics[0].previous, 50);
  assert.equal(analytics.metrics[0].changePercent, 100);

  assert.equal(analytics.deviceBreakdown.totalImpressions, 200);
  assert.equal(analytics.deviceBreakdown.mobileShare, 60);
  assert.equal(analytics.deviceBreakdown.mapsShare, 50);

  assert.equal(analytics.actionSummary.totalActions, 20);
  assert.equal(analytics.actionSummary.actionRate, 10);

  assert.equal(analytics.dailyTrend.length, 2);
  assert.equal(analytics.dailyTrend[0].date, "2026-10-10");
  assert.equal(analytics.dailyTrend[0].mapsImpressions, 80);
  assert.equal(analytics.dailyTrend[0].totalActions, 15);
  assert.equal(analytics.dailyTrend[1].date, "2026-10-11");
  assert.equal(analytics.dailyTrend[1].websiteClicks, 5);
});

test("유입 검색어와 리뷰 응답을 안전하게 파싱하고 정렬한다", () => {
  const keywords = parseSearchKeywordsPayload(
    {
      searchKeywordsCounts: [
        { searchKeyword: "장기동 임플란트", insightsValue: { threshold: "15" } },
        { searchKeyword: "서울본치과", insightsValue: { value: "240" } },
        { searchKeyword: "김포 치과", insightsValue: { value: "95" } },
      ],
    },
    "2026.10 ~ 2026.11",
  );
  assert.equal(keywords.items[0].keyword, "서울본치과");
  assert.equal(keywords.items[0].impressions, 240);
  assert.equal(keywords.items[2].keyword, "장기동 임플란트");
  assert.equal(keywords.items[2].impressions, null);
  assert.equal(keywords.items[2].threshold, 15);

  const reviews = parseReviewsPayload({
    averageRating: 4.86,
    totalReviewCount: 42,
    reviews: [
      {
        reviewId: "r1",
        reviewer: { displayName: "김환자" },
        starRating: "FIVE",
        comment: "친절합니다",
        updateTime: "2026-11-10T01:00:00Z",
      },
      {
        reviewId: "r2",
        reviewer: { isAnonymous: true },
        starRating: "FOUR",
        reviewReply: { comment: "감사합니다", updateTime: "2026-11-11T01:00:00Z" },
      },
    ],
  });
  assert.equal(reviews.averageRating, 4.9);
  assert.equal(reviews.totalReviewCount, 42);
  assert.equal(reviews.unrepliedCount, 1);
  assert.equal(reviews.items[0].rating, 5);
  assert.equal(reviews.items[0].hasReply, false);
  assert.equal(reviews.items[1].reviewerName, "익명");
  assert.equal(reviews.items[1].hasReply, true);
});

test("구글 프로필과 사이트 설정 대조는 점심 분리 등록을 일치로 보고 불일치 요일을 감지한다", () => {
  const info = parseBusinessInfoPayload({
    title: "서울본치과의원",
    phoneNumbers: { primaryPhone: "+82 1833-7552" },
    websiteUri: "https://born2smile.co.kr/",
    regularHours: {
      periods: [
        { openDay: "MONDAY", openTime: { hours: 9, minutes: 30 }, closeDay: "MONDAY", closeTime: { hours: 13, minutes: 0 } },
        { openDay: "MONDAY", openTime: { hours: 14, minutes: 0 }, closeDay: "MONDAY", closeTime: { hours: 18, minutes: 30 } },
        { openDay: "TUESDAY", openTime: { hours: 9, minutes: 30 }, closeDay: "TUESDAY", closeTime: { hours: 18, minutes: 30 } },
      ],
    },
  });

  const result = compareBusinessProfileWithSite(info, {
    phone: "1833-7552",
    websiteUrl: "https://www.born2smile.co.kr",
    schedule: [
      { day: "월요일", time: "09:30 - 18:30", open: true },
      { day: "화요일", time: "09:30 - 20:30", open: true },
      { day: "수요일", time: "휴진", open: false },
      { day: "목요일", time: "휴진", open: false },
      { day: "금요일", time: "휴진", open: false },
      { day: "토요일", time: "휴진", open: false },
      { day: "일요일", time: "휴진", open: false },
    ],
  });

  assert.equal(result.checks.find((c) => c.field === "phone")?.matched, true);
  assert.equal(result.checks.find((c) => c.field === "website")?.matched, true);
  assert.equal(result.checks.find((c) => c.field === "hours")?.matched, false);
  assert.equal(result.mismatchCount, 1);

  const monday = result.hoursDiffs.find((d) => d.day === "월요일");
  const tuesday = result.hoursDiffs.find((d) => d.day === "화요일");
  assert.equal(monday?.matched, true);
  assert.equal(monday?.note, "점심시간 분리 등록");
  assert.equal(tuesday?.matched, false);
});

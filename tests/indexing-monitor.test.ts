import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { isValidCronAuthorization } from "../lib/cron-auth";
import { compareSitemapUrls, decideSitemapSync, parseSitemapUrls } from "../lib/gsc-index-sitemap";
import { selectFallbackSitemap, toSitemapStatus } from "../lib/admin-search-console";
import {
  classifyIndexStatus,
  classifyRichResults,
  getDailyInspectionLimit,
  getInspectionErrorStatus,
  getNextInspectionAt,
  getRunCompletionStatus,
  hasObservationChanged,
  selectInspectionBatch,
  shouldAlertRunFailures,
} from "../lib/admin-indexing-monitor";

describe("Search Console sitemap 상태", () => {
  test("정상 sitemap 응답을 관리자 상태로 변환한다", () => {
    const status = toSitemapStatus({
      path: "https://www.born2smile.co.kr/sitemap.xml",
      isPending: false,
      lastSubmitted: "2026-09-30T04:55:07.765Z",
      lastDownloaded: "2026-09-30T04:55:14.843Z",
      warnings: "0",
      errors: "0",
      contents: [{ type: "web", submitted: "124", indexed: "0" }],
    }, "2026-09-30T05:00:00.000Z");

    assert.deepEqual(status, {
      status: "healthy",
      path: "https://www.born2smile.co.kr/sitemap.xml",
      isPending: false,
      lastSubmitted: "2026-09-30T04:55:07.765Z",
      lastDownloaded: "2026-09-30T04:55:14.843Z",
      warnings: 0,
      errors: 0,
      submittedUrlCount: 124,
      checkedAt: "2026-09-30T05:00:00.000Z",
    });
  });

  test("오류, 경고, 처리 중 상태를 우선순위대로 분류한다", () => {
    assert.equal(toSitemapStatus({ errors: "2", warnings: "1", isPending: true }).status, "error");
    assert.equal(toSitemapStatus({ errors: "0", warnings: "1", isPending: true }).status, "warning");
    assert.equal(toSitemapStatus({ errors: "0", warnings: "0", isPending: true }).status, "pending");
  });

  test("대표 https 주소와 다른 사이트맵은 경고와 canonicalMismatch를 표시한다", () => {
    const status = toSitemapStatus({
      path: "http://www.born2smile.co.kr/sitemap.xml",
      isPending: false,
      warnings: "0",
      errors: "0",
      contents: [{ type: "web", submitted: "126", indexed: "0" }],
    }, "2026-12-06T05:00:00.000Z");

    assert.equal(status.status, "warning");
    assert.equal(status.canonicalMismatch, true);
    assert.equal(status.submittedUrlCount, 126);
  });

  test("대체 사이트맵 선택은 정확 일치와 https 프로토콜을 우선한다", () => {
    const httpEntry = { path: "http://www.born2smile.co.kr/sitemap.xml", lastDownloaded: "2026-12-05T00:00:00Z" };
    const apexHttps = { path: "https://born2smile.co.kr/sitemap.xml", lastDownloaded: "2026-12-04T00:00:00Z" };
    const canonical = { path: "https://www.born2smile.co.kr/sitemap.xml", lastDownloaded: "2026-12-03T00:00:00Z" };

    assert.equal(selectFallbackSitemap([httpEntry, apexHttps, canonical])?.path, canonical.path);
    assert.equal(selectFallbackSitemap([httpEntry, apexHttps])?.path, apexHttps.path);
    assert.equal(selectFallbackSitemap([httpEntry])?.path, httpEntry.path);
    assert.equal(selectFallbackSitemap([{ path: "https://other.example.com/sitemap.xml" }]), null);
  });
});

describe("색인 검사 사이트맵 동기화", () => {
  const home = "https://www.born2smile.co.kr";
  const about = `${home}/about`;
  const faq = `${home}/faq`;
  const state = { urls: [about, home], lastVerifiedAt: "2026-11-17T15:20:30Z", holdReason: null };
  const beforeWeeklyCheck = new Date("2026-11-23T15:20:00Z");
  const weeklyCheck = new Date("2026-11-24T15:20:00Z");

  test("중복을 빼고 누락 URL과 사이트맵에만 있는 URL을 구분한다", () => {
    assert.deepEqual(compareSitemapUrls([home, faq, faq], [home, about, about]), {
      missing: [about],
      extra: [faq],
    });
  });

  test("URL 순서나 중복만 달라지면 기준 목록을 조회하지 않는다", async () => {
    let checks = 0;
    const result = await decideSitemapSync(state, async () => [home, about, home], async () => {
      checks++;
      return [about, home];
    }, beforeWeeklyCheck);
    assert.deepEqual(result, { kind: "unchanged" });
    assert.equal(checks, 0);
  });

  test("KST 기준 7일째에는 같은 목록도 다시 확인한다", async () => {
    const result = await decideSitemapSync(state, async () => [home, about], async () => [about, home], weeklyCheck);
    assert.deepEqual(result, { kind: "verified", urls: [home, about] });
  });

  test("기준 데이터가 동의한 추가와 제거만 반영한다", async () => {
    const result = await decideSitemapSync(state, async () => [home, faq], async () => [faq, home], beforeWeeklyCheck);
    assert.deepEqual(result, { kind: "verified", urls: [home, faq] });

    const incomplete = await decideSitemapSync(state, async () => [home], async () => [home, about], beforeWeeklyCheck);
    assert.deepEqual(incomplete, { kind: "deferred", reason: "url_mismatch", differences: 1 });
  });

  test("사이트맵 오류와 검증 오류를 구분하고 보류 후 다시 확인한다", async () => {
    const unavailable = async () => { throw new Error("unavailable"); };
    assert.deepEqual(
      await decideSitemapSync(state, unavailable, async () => [home, about], beforeWeeklyCheck),
      { kind: "deferred", reason: "sitemap_unavailable", differences: null },
    );
    assert.deepEqual(
      await decideSitemapSync(state, async () => [home, faq], unavailable, beforeWeeklyCheck),
      { kind: "deferred", reason: "verification_unavailable", differences: null },
    );
    const held = { ...state, holdReason: "url_mismatch" as const };
    assert.deepEqual(
      await decideSitemapSync(held, async () => [about, home], async () => [home, about], beforeWeeklyCheck),
      { kind: "verified", urls: [home, about] },
    );
  });

  test("표준 XML의 실제 위치만 읽고 잘못된 사이트맵을 거부한다", () => {
    const root = '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">';
    const sitemap = `${root}<url><loc>${about}</loc></url><url><loc>${home}</loc><lastmod>2026-11-25</lastmod></url><url><loc>${about}</loc></url></urlset>`;
    assert.deepEqual(parseSitemapUrls(sitemap), [home, about]);
    assert.throws(() => parseSitemapUrls(`${root}<url><loc>${home}</loc></url>`));
    assert.throws(() => parseSitemapUrls(`${root}<url><loc>https://example.com/</loc></url></urlset>`));
    assert.throws(() => parseSitemapUrls(`${root}<url><loc>${home}</loc></url><url /></urlset>`));
    assert.throws(() => parseSitemapUrls(`${root}</urlset>`));
  });
});

describe("색인 상태 감시", () => {
  test("Search Console 결과를 운영 상태로 분류한다", () => {
    assert.equal(classifyIndexStatus({ verdict: "PASS", coverageState: "Submitted and indexed" }).status, "indexed");
    assert.equal(classifyIndexStatus({ verdict: "NEUTRAL", coverageState: "Discovered - currently not indexed" }).status, "discovered");
    assert.equal(classifyIndexStatus({ verdict: "NEUTRAL", coverageState: "Crawled - currently not indexed" }).status, "crawled-not-indexed");
    assert.equal(classifyIndexStatus({ verdict: "NEUTRAL", coverageState: "URL is unknown to Google" }).status, "unknown");
    assert.equal(classifyIndexStatus({ verdict: "NEUTRAL", coverageState: "Duplicate, Google chose different canonical" }).status, "excluded");
  });

  test("canonical의 후행 슬래시는 불일치로 보지 않는다", () => {
    assert.equal(classifyIndexStatus({
      verdict: "PASS",
      userCanonical: "https://example.com/page/",
      googleCanonical: "https://example.com/page",
    }).canonicalMismatch, false);
    assert.equal(classifyIndexStatus({
      verdict: "PASS",
      userCanonical: "https://example.com/page-a",
      googleCanonical: "https://example.com/page-b",
    }).canonicalMismatch, true);
  });

  test("미검사 URL과 가장 오래된 URL부터 배치에 넣는다", () => {
    const batch = selectInspectionBatch([
      { url: "https://example.com/b", inspectedAt: "2026-09-20T00:00:00Z" },
      { url: "https://example.com/a", inspectedAt: null },
      { url: "https://example.com/c", inspectedAt: "2026-09-10T00:00:00Z" },
    ], 2);
    assert.deepEqual(batch.map((item) => item.url), [
      "https://example.com/a",
      "https://example.com/c",
    ]);
  });

  test("검사 실패 URL과 이전 버전에서 재확인 대기 중이던 URL을 우선한다", () => {
    const batch = selectInspectionBatch([
      { url: "https://example.com/old", inspectedAt: "2026-09-01T00:00:00Z" },
      { url: "https://example.com/pending", inspectedAt: "2026-09-30T00:00:00Z", pendingCount: 1 },
      { url: "https://example.com/failed", inspectedAt: "2026-09-30T00:00:00Z", error: "timeout" },
      { url: "https://example.com/new", inspectedAt: null },
    ], 3);
    assert.deepEqual(batch.map((item) => item.url), [
      "https://example.com/failed",
      "https://example.com/pending",
      "https://example.com/new",
    ]);
  });

  test("아직 검사 시각이 되지 않은 URL은 배치에서 제외한다", () => {
    const batch = selectInspectionBatch([
      { url: "https://example.com/due", inspectedAt: "2026-09-01T00:00:00Z", nextInspectionAt: "2026-09-29T00:00:00Z" },
      { url: "https://example.com/future", inspectedAt: "2026-09-29T00:00:00Z", nextInspectionAt: "2026-10-29T00:00:00Z" },
    ], 10, "2026-09-30T00:00:00Z");
    assert.deepEqual(batch.map((item) => item.url), ["https://example.com/due"]);
  });

  test("상태별 다음 검사 주기를 계산한다", () => {
    const now = new Date("2026-09-30T00:00:00Z");
    assert.equal(getNextInspectionAt("indexed", {}, now), "2026-10-30T00:00:00.000Z");
    assert.equal(getNextInspectionAt("discovered", {}, now), "2026-10-07T00:00:00.000Z");
    assert.equal(getNextInspectionAt("indexed", { canonicalMismatch: true }, now), "2026-10-07T00:00:00.000Z");
    assert.equal(getNextInspectionAt("indexed", { richResultsError: true }, now), "2026-10-07T00:00:00.000Z");
    assert.equal(getNextInspectionAt("failed", { failed: true }, now), "2026-10-01T00:00:00.000Z");
  });

  test("사이트맵 크기에 따라 일일 검사량을 자동 조정한다", () => {
    assert.equal(getDailyInspectionLimit(124), 50);
    assert.equal(getDailyInspectionLimit(3_000), 100);
    assert.equal(getDailyInspectionLimit(10_000), 200);
  });

  test("Google API 오류 상태를 식별한다", () => {
    assert.equal(getInspectionErrorStatus({ response: { status: 429 } }), 429);
    assert.equal(getInspectionErrorStatus({ code: "403" }), 403);
    assert.equal(getInspectionErrorStatus(new Error("timeout")), null);
  });

  test("성공과 실패 개수로 작업 결과를 판정한다", () => {
    assert.equal(getRunCompletionStatus(50, 0), "completed");
    assert.equal(getRunCompletionStatus(45, 5), "completed_with_errors");
    assert.equal(getRunCompletionStatus(0, 5), "failed");
    assert.equal(shouldAlertRunFailures(6, 4), false);
    assert.equal(shouldAlertRunFailures(5, 5), true);
  });

  test("cron secret이 없거나 일치하지 않으면 인증을 거부한다", () => {
    assert.equal(isValidCronAuthorization(undefined, "Bearer undefined"), false);
    assert.equal(isValidCronAuthorization("", "Bearer "), false);
    assert.equal(isValidCronAuthorization("secret", null), false);
    assert.equal(isValidCronAuthorization("secret", "Bearer wrong"), false);
    assert.equal(isValidCronAuthorization("secret", "Bearer secret"), true);
  });

  test("첫 검사를 기준으로 저장하고 이후 상태 변화는 한 번에 확정한다", () => {
    assert.equal(hasObservationChanged(null, "indexed"), false);
    assert.equal(hasObservationChanged("indexed", "discovered"), true);
    assert.equal(hasObservationChanged("discovered", "discovered"), false);
  });

  test("Rich Results 검사 결과에서 오류와 경고만 중복 제거해 요약한다", () => {
    assert.deepEqual(classifyRichResults(null), {
      verdict: null,
      errorCount: 0,
      issues: [],
    });

    const parsed = classifyRichResults({
      verdict: "FAIL",
      detectedItems: [
        {
          richResultType: "FAQ",
          items: [
            {
              name: "FAQ item 1",
              issues: [
                { severity: "ERROR", issueMessage: "Missing field 'acceptedAnswer'" },
                { severity: "ERROR", issueMessage: "Missing field 'acceptedAnswer'" },
                { severity: "INFO", issueMessage: "Ignored info" },
              ],
            },
          ],
        },
        {
          richResultType: "Breadcrumbs",
          items: [
            {
              name: "Breadcrumb",
              issues: [{ severity: "WARNING", issueMessage: "Optional field 'item' missing" }],
            },
          ],
        },
      ],
    });

    assert.deepEqual(parsed, {
      verdict: "FAIL",
      errorCount: 1,
      issues: [
        { type: "FAQ", severity: "ERROR", message: "Missing field 'acceptedAnswer'" },
        { type: "Breadcrumbs", severity: "WARNING", message: "Optional field 'item' missing" },
      ],
    });
  });
});

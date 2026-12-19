import { expect, test, type Page } from "@playwright/test";
import { mockAdminSession } from "./helpers/admin-auth";
import { dataAgeDays, formatShareYield } from "../app/admin/(dashboard)/components/analytics-display";
import { getSearchPageIdentity, getSearchPagePath } from "../lib/search-page";
import { readingPeriodRange, type ReadingReport } from "../lib/blog/reading-report";
import { performanceRange, type PostPerformance } from "../lib/post-performance";
import { overviewContent, searchReviewCandidates } from "../lib/admin-overview";
import { performanceSource } from "../lib/admin-post-performance";
import { OWNER_ACCESS, type AdminAccess } from "../lib/admin-access";

const metric = { value: 100, change: 5 };
const path = "/blog/restorative/after-filling-care";
const post = { slug: "after-filling-care", title: "충치 치료 후 식사 안내", category: "restorative", published: false, date: "", subtitle: "", excerpt: "", tags: [], readTime: "3분" };
const detail = { isBlogAggregate: false, isSectionAggregate: false, aggregateLabel: null, summary: { views: 100, sessions: 80, pageviewsPerSession: 1.25 }, dailyTrend: [], sources: [], topChildPages: [] };
const analytics = { analyticsUrl: "", dataAsOf: "2026-11-06", period: { start: "2026-10-08", end: "2026-11-06" }, comparePeriod: { start: "2026-09-08", end: "2026-10-07" }, summary: { sessions: metric, users: metric, pageviews: metric, avgDuration: metric, bounceRate: { value: 1, change: -5 } }, topPages: [{ path, views: 100, sessions: 80 }], topPageDetails: { [path]: detail }, trafficSources: [], sourceDetails: {}, devices: [], dailyTrend: [], cities: [], newVsReturning: [], hourlyPattern: [], dowPattern: [] };
const row = { impressions: 100, clicks: 5, ctr: 5, position: 6 };
const search = { siteUrl: "sc-domain:born2smile.co.kr", configuredSiteUrl: "sc-domain:born2smile.co.kr", dataAsOf: "2026-11-09", period: { start: "2026-10-11", end: "2026-11-09" }, comparePeriod: { start: "2026-09-11", end: "2026-10-10" }, summary: { impressions: metric, clicks: metric, ctr: metric, position: { value: 6, change: -5 } }, topPages: [{ page: "https://www.born2smile.co.kr/", ...row }, { page: "http://born2smile.co.kr/", ...row }], blogPages: [{ page: `https://www.born2smile.co.kr${path}`, ...row }], blogSummary: row, topQueries: [], pageTopQueries: {}, queryTopPages: {}, blogQueryTopPages: {}, blogQueryMetrics: {}, sitemap: { status: "healthy", path: "sitemap.xml", lastDownloaded: null, lastSubmitted: null, checkedAt: "2026-11-12T00:00:00Z", warnings: 0, errors: 0, submittedUrlCount: 1 } };
const indexing = { summary: { indexed: 0, needsAttention: 1, failed: 0, unchecked: 0 }, lastRun: null, events: [], items: [{ url: `https://www.born2smile.co.kr${path}`, path, status: "discovered", coverageState: "Discovered - currently not indexed", canonicalMismatch: false, lastCrawlTime: null, inspectedAt: "2026-11-12T00:00:00Z", error: null }] };
const conversion = { configured: true, period: "30d", meta: { fetchedAt: "2026-11-12T15:00:00Z", partial: false }, warnings: [], summary: { totalCtaClicks: 28, totalPhoneClicks: 13, totalBookingClicks: 10, totalNavigationClicks: 5, contactPageViews: 43, contactToPhoneRate: 11, totalShareActions: 5, totalShareVisits: 11, shareVisitRate: 220, nativeShareActions: 5, copyShareActions: 0 }, byLocation: [], topPages: [], topBlogPosts: [], topSharedBlogPosts: [], shareSources: [] };

async function setup(page: Page, hold90?: Promise<void>, access: AdminAccess = OWNER_ACCESS) {
  await mockAdminSession(page);
  await page.route("**/api/admin/**", async route => {
    const url = new URL(route.request().url());
    if (route.request().method() !== "GET") throw new Error("UI 점검은 데이터를 변경하지 않습니다.");
    const end = url.pathname;
    if (end.endsWith("auth-check")) return route.fulfill({ json: { ok: true, access } });
    let data: unknown = {};
    if (end.endsWith("/analytics")) {
      if (url.searchParams.get("period") === "90d") {
        if (hold90) await hold90;
        data = { ...analytics, period: { start: "2026-08-15", end: "2026-11-12" }, dataAsOf: "2026-11-12", summary: { ...analytics.summary, sessions: { value: 9000, change: 9 } } };
      } else data = analytics;
    } else if (end.endsWith("/blog-analytics")) data = { blogPostStats: [], dataAsOf: "2026-11-12" };
    else if (end.endsWith("/blog-posts")) data = [post];
    else if (end.endsWith("/content-revisions")) data = [];
    else if (end.endsWith("/content-planner")) data = [];
    else if (end.endsWith("/publication-review")) data = { drafts: [], revisions: [] };
    else if (end.endsWith("/blog-cards")) data = {
      configured: true, period: url.searchParams.get("period"),
      range: readingPeriodRange("30d", new Date("2026-11-14T07:00:00Z")), impressions: 24, clicks: 0,
    };
    else if (end.endsWith("/search-console")) data = search;
    else if (end.endsWith("/indexing-status")) data = indexing;
    else if (end.endsWith("/sitemap-status")) {
      data = url.searchParams.get("view") === "health"
        ? { alert: false, status: "healthy", missingCount: 0, extraCount: 0, checkedAt: "2026-11-12T00:00:00Z" }
        : {
            checkedAt: "2026-11-12T00:00:00Z",
            sitemapUrl: "https://www.born2smile.co.kr/sitemap.xml",
            liveFetch: { ok: true, httpStatus: 200, fetchedAt: "2026-11-12T00:00:00Z", responseDate: null, cacheState: "HIT", error: null },
            sync: { status: "healthy", liveCount: 1, expectedCount: 1, missingCount: 0, extraCount: 0, latestLastModified: null },
            typeCounts: { core: 1, treatment: 0, "blog-hub": 0, "blog-post": 0, research: 0, other: 0 },
            gscSitemap: { status: "healthy", path: "https://www.born2smile.co.kr/sitemap.xml", isPending: false, lastSubmitted: null, lastDownloaded: null, warnings: 0, errors: 0, submittedUrlCount: 1, checkedAt: "2026-11-12T00:00:00Z" },
            indexingSummary: { available: true, indexed: 1, attention: 0, unchecked: 0, failed: 0 },
            indexNowSummary: { storageReady: true, latest: null, latestAccepted: null, needsSubmissionCount: 0, unrecordedCount: 0, submittableUrls: [] },
            robots: { sitemapUrl: "https://www.born2smile.co.kr/sitemap.xml", disallow: ["/admin"] },
            items: [{ url: "https://www.born2smile.co.kr", path: "/", title: "홈", type: "core", syncState: "matched", lastModified: null, changeFrequency: "weekly", priority: 1, slug: null, updatedAt: null, indexing: null, indexNow: { state: "accepted", lastAcceptedAt: "2026-11-12T00:00:00Z", source: "manual" } }],
          };
    }
    else if (end.endsWith("/sentry-issues")) data = { configured: true, items: [] };
    else if (end.endsWith("/revalidate")) data = {
      webhookHealth: {
        available: true,
        lookbackHours: 24,
        pgNetAvailable: true,
        blogTriggerActive: true,
        siteConfigTriggerActive: true,
        triggersActive: true,
        totalCount: 0,
        failedCount: 0,
        lastSuccessAt: null,
        lastFailureAt: null,
        lastFailureStatus: null,
        lastFailureTimedOut: false,
        checkedAt: "2026-11-12T00:00:00Z",
      },
    };
    else if (end.endsWith("/conversion")) data = { ...conversion, period: url.searchParams.get("period") ?? "30d" };
    else if (end.endsWith("/health")) data = { summary: { healthy: true, events24h: 201, ctaEvents24h: 5, lastEventAt: null } };
    else if (end.endsWith("/blog-feedback")) data = { feedback: {}, totalResponses: 0 };
    else if (end.endsWith("/schedule")) data = { publishDays: [1, 3, 5] };
    else if (end.endsWith("/hours")) data = { schedule: [], exceptions: [], lunchTime: "", closedDays: "", notice: "" };
    else if (end.endsWith("/search-attention")) data = { configured: true, start: "2026-10-13", end: "2026-11-11", previousStart: "2026-09-13", previousEnd: "2026-10-12", fetchedAt: "2026-11-14T00:00:00Z", truncated: false, items: [] };
    return route.fulfill({ json: { data } });
  });
  await page.route("**/api/dev/env-status", route => route.fulfill({
    json: { data: { summary: { total: 0, configured: 0, missing: 0 }, variables: [] } },
  }));
}

test("사이트맵 동기화 보류와 최근 색인 검사 결과를 구분해 표시한다", async ({ page }) => {
  await setup(page);
  await page.route("**/api/admin-presence", route => route.fulfill({ status: 204 }));
  await page.route("**/api/admin/indexing-status", route => route.fulfill({ json: { data: {
    ...indexing,
    summary: { ...indexing.summary, total: 1 },
    lastRun: { status: "completed", processed: 1, succeeded: 1, failed: 0, completedAt: null, error: null },
    sitemapHold: {
      reason: "url_mismatch",
      differences: 2,
      since: null,
      currentDifferences: {
        missing: ["https://www.born2smile.co.kr/missing"],
        extra: ["https://www.born2smile.co.kr/extra"],
      },
    },
  } } }));
  await page.goto("/admin/system/indexing");
  const hold = page.getByRole("status").filter({ hasText: "사이트맵 목록 동기화 보류" });
  await expect(hold).toContainText("공개 사이트맵과 기준 목록의 차이 2개");
  await expect(hold).toContainText("마지막으로 확인한 URL 목록을 사용합니다.");
  const missing = page.getByText("https://www.born2smile.co.kr/missing", { exact: true });
  const extra = page.getByText("https://www.born2smile.co.kr/extra", { exact: true });
  await expect(missing).toBeHidden();
  await page.getByText("사이트맵에 누락된 URL · 1개", { exact: true }).click();
  await expect(missing).toBeVisible();
  await expect(extra).toBeHidden();
  await page.getByText("사이트맵에만 있는 URL · 1개", { exact: true }).click();
  await expect(extra).toBeVisible();
  await expect(page.getByText(/최근 작업.*성공 1개/)).toBeVisible();
});

test("색인 상태 사전 조회가 401로 실패해도 화면에 들어가면 다시 조회한다", async ({ page }) => {
  await setup(page);
  await page.route(/^https:\/\/[^/]+\.sentry\.io\//, route => route.abort());
  const pageErrors: string[] = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  let requests = 0;
  await page.route("**/api/admin/indexing-status", route => {
    requests += 1;
    return requests === 1
      ? route.fulfill({ status: 401, json: { message: "유효하지 않은 인증 토큰입니다" } })
      : route.fulfill({ json: { data: indexing } });
  });

  await page.goto("/admin/system/sitemap");
  const link = page.getByRole("navigation", { name: "사이트맵·색인 세부 화면", exact: true })
    .getByRole("link", { name: "색인", exact: true });
  const rejected = page.waitForResponse(response =>
    new URL(response.url()).pathname === "/api/admin/indexing-status" && response.status() === 401,
  );
  await link.hover();
  await (await rejected).finished();

  await link.dispatchEvent("click");
  await expect(page).toHaveURL("/admin/system/indexing");
  await expect(page.getByRole("heading", { name: "색인 현황", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: `${path} (새 창)`, exact: true })).toBeVisible();
  await expect(page.getByText("유효하지 않은 인증 토큰입니다")).toHaveCount(0);
  expect(pageErrors).toEqual([]);
});

for (const workspace of ["admin", "staff"] as const) {
  test(`${workspace} 치료 후 안내에서 공개 글을 검색하고 환자용 링크를 복사한다`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await setup(page, undefined, workspace === "admin" ? OWNER_ACCESS : { isOwner: false });
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    const published = { ...post, title: "발치 후 안내", slug: "after-tooth-extraction-care", published: true, date: "2025-01-01", tags: ["치료후관리"] };
    await page.route(url => url.pathname === "/api/admin/blog-posts", route => route.fulfill({ json: { data: [
      published,
      { ...published, slug: "implant-care", title: "임플란트 수술 후 안내" },
      { ...published, slug: "other-guide", title: "다른 주제 안내", tags: ["증상가이드", "기존 태그"] },
      { ...published, slug: "scheduled", title: "예약 글", date: "2099-01-01" },
      { ...published, slug: "draft", title: "초안 글", published: false, tags: [] },
    ] } }));
    const listResponse = page.waitForResponse(response => new URL(response.url()).pathname === "/api/admin/blog-posts");
    await page.goto(workspace === "staff"
      ? `/staff/posts?status=draft&performance=${published.slug}`
      : "/admin/content/posts");
    expect(new URL((await listResponse).url()).searchParams.get("status")).toBe(workspace === "staff" ? "published" : null);
    await expect(page.getByRole("button", { name: "치료 후 안내", exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "환자용 링크 복사" })).toHaveCount(3);
    await page.getByRole("button", { name: /^필터/ }).click();
    const tag = page.getByRole("combobox", { name: "태그 필터" });
    await tag.selectOption({ label: "치료 후 관리" });
    const status = page.getByRole("combobox", { name: "상태 필터" });
    if (workspace === "admin") {
      await status.selectOption("published");
    } else {
      await expect(status).toHaveCount(0);
    }
    await expect(page.getByRole("button", { name: "환자용 링크 복사" })).toHaveCount(2);
    await expect(page.getByRole("link", { name: /다른 주제 안내|예약 글|초안 글/ })).toHaveCount(0);
    await page.getByRole("searchbox", { name: "제목 검색" }).fill("발치");
    const copy = page.getByRole("button", { name: "환자용 링크 복사" });
    await expect(copy).toHaveCount(1);
    const row = page.getByRole("listitem").filter({ has: page.getByRole("link", { name: "발치 후 안내", exact: true }) });
    await page.setViewportSize({ width: 1440, height: 900 });
    const performance = row.getByRole("button", { name: "발치 후 안내 성과 보기", exact: true });
    if (workspace === "admin") await expect(performance).toBeVisible();
    if (workspace === "staff") {
      await expect(performance).toHaveCount(0);
      await expect(page.getByRole("dialog", { name: "발치 후 안내 성과", exact: true })).toHaveCount(0);
      await expect(copy.getByText("환자용 링크 복사", { exact: true })).toBeVisible();
      for (const width of [414, 390, 360, 320]) {
        await page.setViewportSize({ width, height: 844 });
        await expect(copy.getByText("링크 복사", { exact: true })).toBeVisible();
        const actions = row.getByRole("button");
        await expect(actions).toHaveCount(3);
        const boxes = await actions.evaluateAll(buttons => buttons.map(button => {
          const { x, y, width, height } = button.getBoundingClientRect();
          return { x, y, width, height };
        }));
        const card = (await row.boundingBox())!;
        for (const box of boxes) {
          expect(box.width).toBeGreaterThanOrEqual(44);
          expect(box.height).toBeGreaterThanOrEqual(44);
          expect(box.y).toBe(boxes[0].y);
          expect(box.x + box.width).toBeLessThanOrEqual(card.x + card.width);
        }
      }
    }
    await copy.scrollIntoViewIfNeeded();
    const beforeCopy = await copy.boundingBox();
    const rowBefore = await row.boundingBox();
    await copy.click();
    const completed = page.getByRole("button", { name: "복사 완료!", exact: true });
    const publicUrl = "https://www.born2smile.co.kr/blog/restorative/after-tooth-extraction-care";
    await expect(completed).toHaveAttribute("title", publicUrl);
    await expect(row.getByText(publicUrl, { exact: true })).toHaveCount(0);
    await expect(completed.locator("..").getByRole("status")).toHaveText("환자용 링크를 복사했습니다.");
    const buttonBox = await completed.boundingBox();
    const rowAfter = await row.boundingBox();
    expect(beforeCopy).not.toBeNull();
    expect(buttonBox).not.toBeNull();
    expect(rowAfter?.height).toBe(rowBefore?.height);
    expect(Math.abs(beforeCopy!.x - buttonBox!.x)).toBeLessThan(1);
    expect(Math.abs(beforeCopy!.y - buttonBox!.y)).toBeLessThan(1);
    expect(buttonBox!.width).toBe(beforeCopy!.width);
    expect(buttonBox!.height).toBe(beforeCopy!.height);
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(publicUrl);
    await page.setViewportSize({ width: 390, height: 844 });

    await expect(tag).toHaveValue("치료후관리");
    await tag.selectOption("기존 태그");
    await page.getByRole("searchbox", { name: "제목 검색" }).fill("다른");
    await expect(page.getByRole("link", { name: "다른 주제 안내" })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("link", { name: "다른 주제 안내" })).toBeVisible();
    await page.getByRole("button", { name: /^필터/ }).click();
    await expect(tag).toHaveValue("기존 태그");
    await page.getByRole("button", { name: "초기화", exact: true }).click();
    await expect(tag).toHaveValue("");
    if (workspace === "admin") {
      await expect(page.getByRole("link", { name: "초안 글" })).toBeVisible();
    } else {
      await expect(page.getByRole("link", { name: /예약 글|초안 글/ })).toHaveCount(0);
    }
    await expect(tag.locator('optgroup[label="분류 상태"] option')).toHaveText("미분류");
    await tag.selectOption({ label: "미분류" });
    await expect(page.getByRole("button", { name: "미분류", exact: true })).toBeVisible();
    if (workspace === "admin") {
      await expect(page.getByRole("link", { name: "초안 글" })).toBeVisible();
    } else {
      await expect(page.getByText("검색 결과가 없습니다")).toBeVisible();
    }
    await expect(page.getByRole("link", { name: /발치 후 안내|임플란트 수술 후 안내|다른 주제 안내|예약 글/ })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "환자용 링크 복사" })).toHaveCount(0);
  });
}

test("기준일은 KST와 실제 지연으로 계산하고 공유량을 전환율로 표현하지 않는다", () => {
  expect(dataAgeDays("2026-11-06", new Date("2026-11-12T15:01:00Z"))).toBe(7);
  expect(dataAgeDays("2026-11-12", new Date("2026-11-12T15:01:00Z"))).toBe(1);
  expect(dataAgeDays("잘못된 날짜")).toBeNull();
  expect(formatShareYield(11, 5)).toBe("2.2회");
  expect(formatShareYield(10, 1)).toBe("10회");
  expect(formatShareYield(11, 0)).toBe("—");
  expect(getSearchPagePath("http://born2smile.co.kr/?a=1")).toBe("/");
  expect(getSearchPageIdentity("http://born2smile.co.kr/")).not.toBe(getSearchPageIdentity("https://www.born2smile.co.kr/"));
  expect(getSearchPageIdentity("https://www.born2smile.co.kr/?ref=one")).toContain("?ref=one");
});

test("새 읽기 리포트는 표본·오류·기간을 구분하고 세션 시간 순위를 없앤다", async ({ page }) => {
  await setup(page);
  const counts = { visits: 3, eligibleVisits: 3, qualified: 2, depth75: 2, time30: 2, feedbackPrompts: 3, solved: 1, unresolved: 1, shares: 1, inquiries: 1 };
  const report: ReadingReport = {
    configured: true, period: "30d", cursor: null, nextCursor: "after-filling-care", pageSize: 25, totalPosts: 26,
    meta: { ...readingPeriodRange("30d", new Date("2026-11-14T07:00:00Z")), fetchedAt: "2026-11-14T07:00:00Z", firstObservedAt: "2026-11-01T00:00:00Z", partial: false },
    warnings: [], summary: counts, rows: [{ ...counts, slug: post.slug, path }], quality: { invalidEvents: 0, orphanViews: 1, duplicateStarts: 1 },
  };
  await page.route("**/api/admin/posthog/reading?*", route => {
    const params = new URL(route.request().url()).searchParams;
    if (params.get("period") === "90d") return route.fulfill({ status: 500, json: { message: "읽기 조회 테스트 오류" } });
    return route.fulfill({ json: { data: params.has("cursor") ? { ...report, cursor: params.get("cursor"), nextCursor: null, rows: [] } : report } });
  });
  await page.goto("/admin/operations/traffic?view=blog");
  await expect(page).toHaveURL("/admin/operations/blog");
  await expect(page.getByRole("navigation", { name: "블로그 세부 화면", exact: true }).getByRole("link", { name: "읽기·방문", exact: true })).toHaveAttribute("aria-current", "page");
  const cards = page.getByRole("heading", { name: "블로그 카드 노출·클릭 · PostHog" }).locator("..");
  await expect(cards.getByText("24건", { exact: true })).toBeVisible();
  await expect(cards.getByText("0건", { exact: true })).toBeVisible();
  await expect(page.getByText("유효 읽기율 (추정)", { exact: true })).toBeVisible();
  await expect(page.getByText("표본 부족", { exact: true }).filter({ visible: true })).toBeVisible();
  await expect(page.getByText(/시작 없는 view 1건/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "오래 읽힌 글", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "다음 글 목록" }).click();
  await expect(page.getByRole("button", { name: "다음 글 목록" })).toBeDisabled();
  await page.getByRole("button", { name: "이전 글 목록" }).click();
  await expect(page.getByText("표본 부족", { exact: true }).filter({ visible: true })).toBeVisible();
  await page.getByRole("button", { name: "90일 기간 선택" }).click();
  await expect(page.getByText("읽기 조회 테스트 오류", { exact: true })).toBeVisible();
  await expect(page.getByText("표본 부족", { exact: true })).toHaveCount(0);
});

test("전체 읽기 리포트는 수집 품질이 늦어도 읽기 요약과 글별 목록을 먼저 표시한다", async ({ page }) => {
  await setup(page);
  const meta = readingPeriodRange("30d", new Date("2026-11-14T07:00:00Z"));
  await page.addInitScript(({ meta, path, slug }) => {
    const originalFetch = window.fetch.bind(window);
    let releaseQuality = () => {};
    Object.assign(window, { releaseReadingQuality: () => releaseQuality() });
    window.fetch = async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input), window.location.href);
      if (url.pathname !== "/api/admin/posthog/reading" || new Headers(init?.headers).get("accept") !== "application/x-ndjson") {
        return originalFetch(input, init);
      }
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          const encoder = new TextEncoder();
          const send = (event: object) => controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
          const summary = { visits: 4, eligibleVisits: 4, qualified: 3, depth75: 3, time30: 3, feedbackPrompts: 0, solved: 0, unresolved: 0, shares: 0, inquiries: 0 };
          send({ update: { configured: true, cursor: null, period: "30d", pageSize: 25, meta } });
          send({ update: { summary, totalPosts: 1 } });
          send({ update: { rows: [{ ...summary, path, slug }], nextCursor: null } });
          releaseQuality = () => {
            send({ update: { quality: { invalidEvents: 0, orphanViews: 2, duplicateStarts: 1 } } });
            send({ done: true });
            controller.close();
          };
        },
      });
      return new Response(body, { headers: { "Content-Type": "application/x-ndjson" } });
    };
  }, { meta, path, slug: post.slug });
  await page.goto("/admin/operations/blog");
  const reading = page.getByRole("heading", { name: "본문 읽기와 독자 반응 · PostHog" }).locator("..");
  await expect(reading.getByText("75.0%", { exact: true }).first()).toBeVisible();
  await expect(reading.getByRole("link", { name: new RegExp(post.title) }).filter({ visible: true })).toBeVisible();
  await expect(reading.getByText("수집 품질을 확인하는 중…")).toBeVisible();
  await page.evaluate(() => (window as unknown as { releaseReadingQuality(): void }).releaseReadingQuality());
  await expect(reading.getByText(/시작 없는 view 2건/)).toBeVisible();
});

test("기간 전환 중 이전 기간 수치를 숨기고 늦은 응답 후 새 기간을 표시한다", async ({ page }) => {
  let release!: () => void;
  const hold = new Promise<void>(resolve => { release = resolve; });
  await setup(page, hold);
  await page.goto("/admin/operations/traffic");
  await expect(page.getByText("집계 기간: 2026-10-08 ~ 2026-11-06", { exact: true })).toBeVisible();
  await expect(page.getByText("데이터 반영 지연 · 기준일 확인 필요", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "90일 기간 선택" }).click();
  await expect(page.getByText("집계 기간: 2026-10-08 ~ 2026-11-06", { exact: true })).toHaveCount(0);
  release();
  await expect(page.getByText("9,000", { exact: true })).toBeVisible();
  await expect(page.getByText("집계 기간: 2026-08-15 ~ 2026-11-12", { exact: true })).toBeVisible();
  const searchRequest = page.waitForRequest(request => new URL(request.url()).searchParams.get("period") === "90d"
    && new URL(request.url()).pathname.endsWith("/search-console"));
  await page.getByRole("navigation", { name: "관리자 메뉴", exact: true }).getByRole("link", { name: "검색·프로필", exact: true }).click();
  await searchRequest;
  await expect(page.getByRole("button", { name: "90일 기간 선택" })).toHaveAttribute("aria-pressed", "true");
});

for (const width of [360, 390]) {
  test(`${width}px 관리자 메뉴는 모든 하위 화면을 가리지 않고 터치 영역을 확보한다`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await setup(page);
    for (const [path, activeGroup, tabNavName, tabCount] of [
      ["/admin/content/tasks", "콘텐츠", null, 0],
      ["/admin/content/posts", "콘텐츠", "포스트 세부 화면", 3],
      ["/admin/operations/search", "분석", "검색·프로필 세부 화면", 2],
      ["/admin/system/sitemap", "점검", "사이트맵·색인 세부 화면", 2],
      ["/admin/operations/settings", null, "설정 세부 화면", 2],
    ] as const) {
      await page.goto(path);
      const nav = page.getByRole("navigation", { name: "관리자 메뉴", exact: true });
      const groupBar = nav.getByRole("group", { name: "관리자 메뉴 구분", exact: true });
      const homeLink = groupBar.getByRole("link", { name: "홈", exact: true });
      const settingsLink = groupBar.getByRole("link", { name: "설정", exact: true });
      const groupButtons = groupBar.getByRole("button");
      await expect(groupButtons).toHaveText(["분석", "콘텐츠", "점검"]);

      const topControls = [homeLink, ...(await groupButtons.all()), settingsLink];
      const topBoxes = await Promise.all(topControls.map(control => control.boundingBox()));
      expect(new Set(topBoxes.map(box => box!.y)).size).toBe(1);
      for (const box of topBoxes) {
        expect(box!.x).toBeGreaterThanOrEqual(0);
        expect(box!.x + box!.width).toBeLessThanOrEqual(width);
        expect(box!.height).toBeGreaterThanOrEqual(44);
      }
      expect((await settingsLink.boundingBox())!.width).toBeGreaterThanOrEqual(44);

      if (activeGroup) {
        await expect(groupBar.getByRole("button", { name: activeGroup, exact: true })).toHaveAttribute("aria-current", "location");
        const activeTrigger = groupBar.getByRole("button", { name: activeGroup, exact: true });
        await activeTrigger.click();
        await expect(activeTrigger).toHaveAttribute("aria-expanded", "true");
        const dropdownLinks = await nav.getByRole("list", { name: activeGroup, exact: true }).getByRole("link").all();
        expect(dropdownLinks.length).toBeGreaterThanOrEqual(2);
        for (const link of dropdownLinks) {
          const box = await link.boundingBox();
          expect(box!.x).toBeGreaterThanOrEqual(0);
          expect(box!.x + box!.width).toBeLessThanOrEqual(width);
          expect(box!.height).toBeGreaterThanOrEqual(44);
        }
        await page.keyboard.press("Escape");
        await expect(activeTrigger).toHaveAttribute("aria-expanded", "false");
        await expect(activeTrigger).toBeFocused();

        await activeTrigger.click();
        await expect(activeTrigger).toHaveAttribute("aria-expanded", "true");
        await nav.getByRole("list", { name: activeGroup, exact: true }).locator('[aria-current="page"]').click();
        await expect(activeTrigger).toHaveAttribute("aria-expanded", "false");
      } else {
        await expect(settingsLink).toHaveAttribute("aria-current", "page");
      }

      if (tabNavName) {
        const tabLinks = page.getByRole("navigation", { name: tabNavName, exact: true }).getByRole("link");
        await expect(tabLinks).toHaveCount(tabCount);
        for (const link of await tabLinks.all()) {
          const box = await link.boundingBox();
          expect(box!.x).toBeGreaterThanOrEqual(0);
          expect(box!.x + box!.width).toBeLessThanOrEqual(width);
          expect(box!.height).toBeGreaterThanOrEqual(44);
        }
      }
      expect((await nav.boundingBox())!.y).toBeLessThan(120);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    }
  });
}

test("성과 기준일은 바로 보이고 화면별 해석 도움말은 펼쳐 확인한다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await setup(page);
  await page.goto("/admin/operations/traffic");
  await expect(page.getByText("집계 기간: 2026-10-08 ~ 2026-11-06", { exact: true })).toBeVisible();
  await expect(page.getByText("직전 기간: 2026-09-08 ~ 2026-10-07", { exact: true })).toBeVisible();
  await expect(page.getByText(/증감률은 직전 기간/)).toBeHidden();
  await page.getByText("집계·해석 기준", { exact: true }).click();
  await expect(page.getByText(/증감률은 직전 기간/)).toBeVisible();
  await expect(page.getByText(/CTR의 %p/)).toHaveCount(0);
  await page.goto("/admin/operations/search");
  await expect(page.getByText(/CTR의 %p/)).toBeHidden();
  await page.getByText("집계·해석 기준", { exact: true }).click();
  await expect(page.getByText(/CTR의 %p/)).toBeVisible();
});

test("모바일 일정은 예약을 먼저 표시하고 문의 성과는 정상 계측 상세보다 먼저 표시한다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await setup(page);
  await page.goto("/admin/content/schedule");
  const schedule = await page.getByRole("heading", { name: "일정 현황", exact: true }).boundingBox();
  const policy = await page.getByRole("heading", { name: "발행 요일 정책", exact: true }).boundingBox();
  expect(schedule!.y).toBeLessThan(policy!.y);
  await page.goto("/admin/operations/conversion");
  const health = page.locator("details").filter({ has: page.locator("summary", { hasText: "계측 상태" }) });
  await expect(health).not.toHaveAttribute("open", "");
  await expect(page.getByText("24시간 이벤트", { exact: true })).toBeHidden();
  expect((await page.getByText("30일 전화 클릭", { exact: true }).boundingBox())!.y).toBeLessThan((await health.boundingBox())!.y);
  await health.locator("summary").click();
  await expect(page.getByText("24시간 이벤트", { exact: true })).toBeVisible();
});

test("사이트 방문은 GA4 기본→상세 순으로 불러오고 블로그 성과 이동 시 블로그 리포트를 조회한다", async ({ page }) => {
  await setup(page);
  const requests: string[] = [];
  let releaseBasic!: () => void;
  const basicResponse = new Promise<void>(resolve => { releaseBasic = resolve; });
  let releaseBlog!: () => void;
  const blogResponse = new Promise<void>(resolve => { releaseBlog = resolve; });
  await page.route("**/api/admin/analytics?*", async route => {
    const basic = new URL(route.request().url()).searchParams.get("scope") === "basic";
    requests.push(basic ? "basic" : "full");
    if (basic) await basicResponse;
    await route.fulfill({ json: { data: analytics } });
  });
  await page.route("**/api/admin/blog-analytics?*", async route => {
    await blogResponse;
    await route.fulfill({ json: { data: { blogPostStats: [], dataAsOf: analytics.dataAsOf } } });
  });
  await page.route("**/api/admin/posthog/blog-cards?*", async route => {
    await blogResponse;
    const period = new URL(route.request().url()).searchParams.get("period");
    const range = readingPeriodRange("30d", new Date("2026-11-14T07:00:00Z"));
    await route.fulfill({ json: { data: { configured: true, period, range, impressions: 24, clicks: 3 } } });
  });
  page.on("request", request => {
    const path = new URL(request.url()).pathname;
    if (path.endsWith("/blog-analytics") || path.includes("/posthog/")) requests.push(path);
  });
  await page.goto("/admin/operations/traffic");
  await expect.poll(() => requests).toEqual(["basic"]);
  releaseBasic();
  await expect.poll(() => [...requests].sort()).toEqual(["basic", "full"]);
  await page.getByRole("navigation", { name: "관리자 메뉴", exact: true }).getByRole("link", { name: "블로그", exact: true }).click();
  await expect(page).toHaveURL("/admin/operations/blog");
  await expect.poll(() => [...new Set(requests)].sort()).toEqual([
    "/api/admin/blog-analytics",
    "/api/admin/posthog/blog-cards",
    "/api/admin/posthog/reading",
    "basic",
    "full",
  ]);
  releaseBlog();
  await expect(page.getByText("24건", { exact: true })).toBeVisible();
  expect(requests.filter(path => path === "/api/admin/posthog/blog-cards")).toHaveLength(1);
});

test("사이트 방문은 표의 버튼으로 상세 모달을 열고 Escape로 포커스를 복귀한다", async ({ page }) => {
  await setup(page);
  await page.goto("/admin/operations/traffic");
  await page.getByText("수치 및 상세 표 보기", { exact: true }).first().click();
  const opener = page.getByRole("button", { name: `${path} 상세 보기`, exact: true });
  await opener.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(opener).toBeFocused();
});

test("검색 성과와 블로그 검색은 한글 제목·원본 URL·정렬 방향을 제공한다", async ({ page }) => {
  await setup(page);
  await page.goto("/admin/operations/search");
  await expect(page.getByText(/페이지��/)).toHaveCount(0);
  await page.getByRole("region").filter({ has: page.getByRole("heading", { name: "일반 페이지별 검색 성과", exact: true }) }).getByRole("button", { name: "상세 보기", exact: true }).click();
  await expect(page.getByRole("button", { name: "홈페이지 https://www.born2smile.co.kr/", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "홈페이지 http://born2smile.co.kr/", exact: true })).toBeVisible();
  await expect(page.getByLabel("5% 감소 · 낮을수록 좋음")).toHaveText("▼ 5%");
  await page.goto("/admin/operations/blog/search");
  await expect(page.getByRole("button", { name: post.title, exact: true })).toBeVisible();
});

test("개요는 검토 후보를 오류와 구분하고 초안 목록으로 연결한다", async ({ page }, testInfo) => {
  await setup(page);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/admin/operations/overview");
  const tasksCard = page.getByRole("region", { name: "작업함 확인", exact: true });
  const healthCard = page.getByRole("region", { name: "운영·색인 점검", exact: true });
  await expect(tasksCard.getByRole("link", { name: "검토 대기 수정안", exact: true })).toBeVisible();
  await expect(tasksCard.getByText(/색인 확인 필요/)).toHaveCount(0);
  await expect(healthCard.getByRole("list", { name: "운영 경고 요약" })).toHaveCount(0);
  await expect(healthCard.getByText("색인 확인 필요 1개", { exact: true })).toHaveCount(1);
  const indexingLink = healthCard.getByRole("link", { name: "색인 상세 보기" });
  const errorsLink = healthCard.getByRole("link", { name: "전체 오류 보기" });
  await expect(indexingLink).toHaveAttribute("href", "/admin/system/indexing");
  await expect(errorsLink).toHaveAttribute("href", "/admin/system/overview");
  const indexingBox = (await indexingLink.boundingBox())!;
  const errorsBox = (await errorsLink.boundingBox())!;
  expect(indexingBox.x + indexingBox.width).toBeCloseTo(errorsBox.x + errorsBox.width);
  expect(indexingBox.height).toBe(errorsBox.height);
  await expect(healthCard.getByText("조회된 자료에서 즉시 처리할 오류는 없습니다.", { exact: true })).toHaveCount(0);
  await expect(healthCard.getByText("미해결 운영 오류가 없습니다.", { exact: true })).toBeVisible();
  await expect(healthCard.getByRole("link", { name: "검토 대기 수정안", exact: true })).toHaveCount(0);
  await expect(page.getByText(/미발행 초안 1건/)).toBeVisible();
  await expect(page.getByText("현재 검토 후보 없음", { exact: true })).toHaveCount(2);
  await expect(page.getByRole("heading", { name: "선정 기준", exact: true })).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath("operations-status-rows-320.png") });
  await page.getByRole("link", { name: "초안 검토하기", exact: true }).click();
  await expect(page.getByRole("combobox", { name: "상태 필터" })).toHaveValue("draft");
});

test("관리자 홈의 콘텐츠가 비어 있으면 안내 한 줄을 표시한다", async ({ page }, testInfo) => {
  await setup(page);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.route("**/api/admin/blog-posts", route => route.fulfill({ json: { data: [] } }));
  await page.goto("/admin/operations/overview");

  const review = page.getByRole("region", { name: "검토할 콘텐츠", exact: true });
  await expect(review.getByText("현재 검토할 콘텐츠가 없습니다.", { exact: true })).toBeVisible();
  await expect(review.getByRole("heading")).toHaveCount(1);
  await expect(review.getByRole("link")).toHaveCount(0);
  await expect(review.getByText("Search Console PT 기준")).toHaveCount(0);

  const quickHeading = page.getByRole("heading", { name: "빠른 링크", exact: true });
  const reviewHeading = review.getByRole("heading", { name: "검토할 콘텐츠", exact: true });
  const titleLayout = (heading: HTMLElement) => ({ x: heading.getBoundingClientRect().x, size: getComputedStyle(heading).fontSize });
  expect(await quickHeading.evaluate(titleLayout)).toEqual(await reviewHeading.evaluate(titleLayout));
  const quickLinks = quickHeading.locator("../..").getByRole("link");
  await expect(quickLinks).toHaveCount(6);
  const labelLineCounts = await quickLinks.evaluateAll(links => links.map(link => {
    const label = link.lastElementChild!;
    return label.getBoundingClientRect().height / Number.parseFloat(getComputedStyle(label).lineHeight);
  }));
  expect(Math.max(...labelLineCounts)).toBeLessThanOrEqual(2);
  await page.screenshot({ path: testInfo.outputPath("operations-empty-content-320.png"), fullPage: true });

  await page.route("**/api/admin/search-attention", route => route.fulfill({
    status: 503,
    json: { message: "검색 변화 조회 실패" },
  }));
  await page.reload();
  await expect(review.getByText("검색 자료를 불러오지 못했습니다.")).toBeVisible();
  await expect(review.getByText("현재 검토할 콘텐츠가 없습니다.", { exact: true })).toHaveCount(0);
});

test("개요는 Sentry 조회 실패를 알리고 다시 시도하면 미해결 오류로 연결한다", async ({ page, request }) => {
  expect((await request.get("/api/admin/sentry-issues")).status()).toBe(401);
  await setup(page);
  const href = "https://clinic.sentry.io/issues/123/";
  let fail = true;
  await page.route("**/api/admin/sentry-issues", route => fail
    ? route.fulfill({ status: 503, json: { message: "Sentry 이슈를 불러오지 못했습니다." } })
    : route.fulfill({ json: { data: { configured: true, items: [
      { id: "123", shortId: "WEBSITE-1", label: "블로그 관리 오류", lastSeen: "2026-11-14T00:30:00Z", href },
    ] } } }));

  await page.goto("/admin/operations/overview");
  const issues = page.getByRole("region", { name: "미해결 운영 오류" });
  await expect(issues.getByRole("alert")).toContainText("Sentry 이슈를 불러오지 못했습니다.");
  const warningSummary = page.getByRole("list", { name: "운영 경고 요약" });
  await expect(warningSummary).toContainText("자료 조회 실패 1건");
  fail = false;
  await issues.getByRole("button", { name: "다시 시도" }).click();
  await expect(issues.getByText("블로그 관리 오류")).toBeVisible();
  await expect(issues.locator("time")).toContainText("09:30");
  await expect(issues.getByRole("link", { name: "Sentry에서 WEBSITE-1 보기 (새 탭)" })).toHaveAttribute("href", href);
  await expect(issues.getByRole("link", { name: "전체 오류 보기" })).toHaveAttribute("href", "/admin/system/overview");
  await expect(warningSummary).toContainText("최근 운영 오류 1건");
  await expect(warningSummary.getByText(/자료 조회 실패/)).toHaveCount(0);
});

test("시스템 오류 기록은 미해결 오류와 발생 횟수를 표시하고 앞뒤 페이지를 연다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await setup(page);
  const cursor = "1763000000:0:0";
  const previousCursor = "1763000100:0:1";
  await page.route("**/api/admin/sentry-issues?*", route => {
    const params = new URL(route.request().url()).searchParams;
    expect(params.get("view")).toBe("history");
    const nextPage = params.get("cursor") === cursor;
    const id = nextPage ? "456" : "123";
    return route.fulfill({ json: { data: {
      configured: true,
      previousCursor: nextPage ? previousCursor : null,
      nextCursor: nextPage ? null : cursor,
      items: [{
        id,
        shortId: `WEBSITE-${id}`,
        label: nextPage ? "이미지 관리 오류" : "블로그 관리 오류",
        lastSeen: "2026-11-14T00:30:00Z",
        href: `https://clinic.sentry.io/issues/${id}/`,
        occurrences: { count: nextPage ? 4 : 1234, lifetime: nextPage },
      }],
    } } });
  });

  await page.goto("/admin/operations/settings");
  const menu = page.getByRole("navigation", { name: "관리자 메뉴", exact: true });
  await menu.getByRole("button", { name: "점검", exact: true }).click();
  await menu.getByRole("link", { name: "시스템", exact: true }).click();
  await expect(page).toHaveURL("/admin/system/overview");
  await expect(page.getByRole("navigation", { name: "시스템 세부 화면" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "시스템 상태", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "오류 기록", level: 2 })).toBeVisible();
  const items = page.getByRole("list", { name: "미해결 이슈" });
  await expect(items.getByText("블로그 관리 오류")).toBeVisible();
  await expect(items.locator("time")).toContainText("9:30");
  await expect(items.getByText("1,234회", { exact: true })).toBeVisible();
  await expect(items.getByRole("link", { name: "Sentry에서 WEBSITE-123 보기 (새 탭)" }))
    .toHaveAttribute("href", "https://clinic.sentry.io/issues/123/");

  await page.getByRole("link", { name: "다음 페이지" }).click();
  await expect(items.getByText("이미지 관리 오류")).toBeVisible();
  await expect(items.getByText("이슈 누적 발생", { exact: true })).toBeVisible();
  await expect(items.getByText("4회", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "다음 페이지" })).toHaveCount(0);
  await page.getByRole("link", { name: "이전 페이지" }).click();
  await expect(items.getByText("블로그 관리 오류")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test("개요 검토 기준과 공통 날짜 범위는 표본·예약·KST 경계를 구분한다", async () => {
  const rows = [
    { ...post, slug: "published", published: true, date: "2026-11-01" },
    { ...post, slug: "small-sample", published: true, date: "2026-11-01" },
    { ...post, slug: "tomorrow", published: true, date: "2026-11-15" },
    { ...post, slug: "draft", published: false, date: "" },
  ];
  const model = overviewContent(rows, {
    published: { solved: 2, unresolved: 3, total: 5 },
    "small-sample": { solved: 0, unresolved: 2, total: 2 },
    tomorrow: { solved: 0, unresolved: 8, total: 8 },
    draft: { solved: 0, unresolved: 8, total: 8 },
  }, "2026-11-14");
  expect(model.review.map(item => item.slug)).toEqual(["published"]);
  expect(model.drafts.map(item => item.slug)).toEqual(["draft"]);
  const range = performanceRange("30d", new Date("2026-11-13T15:01:00Z"));
  expect(range.start).toBe("2026-10-13");
  expect(range.end).toBe("2026-11-11");
  expect(range.periodEndExclusive).toBe("2026-11-11T15:00:00.000Z");
  let called = false;
  expect((await performanceSource(false, "검색", async () => { called = true; return 0; })).status).toBe("unconfigured");
  expect(called).toBe(false);
  expect((await performanceSource(true, "검색", async () => { throw new Error("provider unavailable"); })).status).toBe("error");
  expect(await performanceSource(true, "검색", async () => ({ clicks: 0 }))).toEqual({ status: "ready", data: { clicks: 0 } });
  const changes = searchReviewCandidates([
    { page: "known", clicks: 12, impressions: 100 }, { page: "small", clicks: 1, impressions: 20 },
  ], [
    { page: "known", clicks: 20, impressions: 150 }, { page: "small", clicks: 3, impressions: 20 },
    { page: "absent-in-current", clicks: 100, impressions: 1000 },
  ]);
  expect(changes).toEqual([{ page: "known", clicks: 12, previousClicks: 20, drop: 8, changePercent: -40 }]);
});

test("포스트 성과 API는 비인증 조회를 차단한다", async ({ request }) => {
  const result = await request.get(`/api/admin/blog-posts/${post.slug}/performance?period=30d`, {
    headers: { Accept: "application/x-ndjson" },
  });
  expect(result.status()).toBe(401);
});

test("포스트 성과는 한 요청에서 먼저 도착한 지표를 표시하고 실패한 출처만 다시 조회한다", async ({ page }) => {
  await setup(page);
  const now = new Date("2026-11-14T00:00:00Z");
  await page.clock.setFixedTime(now);
  const published = { ...post, category: "restorative" as const, date: "2026-11-01", published: true };
  await page.route("**/api/admin/blog-posts", route => route.fulfill({ json: { data: [published] } }));
  await page.addInitScript(({ published, range, fetchedAt }) => {
    const originalFetch = window.fetch.bind(window);
    const sources: string[] = [];
    let release = () => {};
    Object.assign(window, { performanceSources: sources, releasePerformance: () => release() });
    window.fetch = async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input), window.location.href);
      if (!url.pathname.endsWith("/performance") || new Headers(init?.headers).get("accept") !== "application/x-ndjson") {
        return originalFetch(input, init);
      }
      const source = url.searchParams.get("source");
      sources.push(source ?? "all");
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          const encoder = new TextEncoder();
          const send = (event: object) => controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
          const finish = () => { send({ done: true }); controller.close(); };
          send({ update: { post: published, period: "30d", range } });
          if (source === "search") {
            send({ update: { search: { status: "ready", data: { clicks: 7, impressions: 11, queries: [], queriesAvailable: true } }, sourceTimes: { search: fetchedAt } } });
            finish();
            return;
          }
          send({ update: { feedback: { status: "ready", data: { solved: 2, unresolved: 3, total: 5 } }, sourceTimes: { feedback: fetchedAt } } });
          send({ update: { reading: { status: "ready", data: { counts: { eligibleVisits: 4, qualified: 2, shares: 1, inquiries: 0 } } } } });
          release = () => {
            send({ update: { search: { status: "error", data: null, message: "검색 데이터를 불러오지 못했습니다." } } });
            send({ update: { traffic: { status: "ready", data: { views: 42, sessions: 30, timeZone: "Asia/Seoul" } } } });
            send({ update: { readingFirstObserved: { status: "ready", data: { firstObservedAt: null } } } });
            finish();
          };
        },
      });
      return new Response(body, { headers: { "Content-Type": "application/x-ndjson" } });
    };
  }, { published, range: performanceRange("30d", now), fetchedAt: now.toISOString() });
  await page.goto("/admin/content/posts");
  await page.getByRole("button", { name: `${post.title} 성과 보기`, exact: true }).click();
  const panel = page.getByRole("dialog", { name: `${post.title} 성과`, exact: true });
  await expect(panel.getByText("5건", { exact: true })).toBeVisible();
  const reading = panel.getByRole("region", { name: "읽기·후속 행동 · PostHog" });
  await expect(reading.getByText("50.0%", { exact: true })).toBeVisible();
  await expect(reading.getByText("읽기 수집 시작 시각 확인 중…")).toBeVisible();
  await expect(panel.getByText("42회", { exact: true })).toHaveCount(0);
  await expect(panel.getByRole("region", { name: "방문 · GA4" }).getByText("불러오는 중…")).toBeVisible();
  await page.evaluate(() => (window as unknown as { releasePerformance(): void }).releasePerformance());
  await expect(panel.getByText("42회", { exact: true })).toBeVisible();
  await expect(reading.getByText("이 글의 읽기 측정 전 또는 수집 미확인입니다.")).toBeVisible();
  await panel.getByRole("button", { name: "검색 유입 · Search Console 다시 조회" }).click();
  await expect(panel.getByText("7회", { exact: true })).toBeVisible();
  await expect(panel.getByText("5건", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { performanceSources: string[] }).performanceSources)).toEqual(["all", "search"]);
});

test("포스트 성과는 선택한 글만 조회하고 오류·누적 응답·기간 전환을 구분한다", async ({ page }, testInfo) => {
  await setup(page);
  await page.clock.setFixedTime(new Date("2026-11-14T09:00:00+09:00"));
  const published = { ...post, category: "restorative" as const, date: "2026-11-01", published: true };
  await page.route("**/api/admin/blog-posts", route => route.fulfill({ json: { data: [published] } }));
  const response: PostPerformance = {
    post: { ...published, dateModified: null, updatedAt: "2026-11-01T00:00:00Z" }, path, period: "30d",
    range: performanceRange("30d", new Date("2026-11-14T00:00:00Z")), fetchedAt: "2026-11-14T00:00:00Z", partial: true,
    feedback: { status: "ready", data: { solved: 2, unresolved: 3, total: 5 } },
    search: { status: "error", data: null, message: "검색 데이터를 불러오지 못했습니다." },
    traffic: { status: "ready", data: { views: 42, sessions: 30, timeZone: "Asia/Seoul", thresholded: false } },
    reading: { status: "ready", data: { counts: { visits: 4, eligibleVisits: 4, qualified: 2, depth75: 2, time30: 2, feedbackPrompts: 2, solved: 1, unresolved: 1, shares: 1, inquiries: 0 }, firstObservedAt: "2026-11-01T00:00:00Z", warnings: [] } },
  };
  let requests = 0;
  let release!: () => void;
  const hold = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/api/admin/blog-posts/*/performance?*", async route => {
    requests++;
    const period = new URL(route.request().url()).searchParams.get("period");
    if (period === "90d") await hold;
    return route.fulfill({ json: { data: period === "90d" ? { ...response, period, range: performanceRange("90d", new Date("2026-11-14T00:00:00Z")), traffic: { status: "ready", data: { views: 900, sessions: 600, timeZone: "Asia/Seoul", thresholded: false } } } : response } });
  });
  await page.goto("/admin/content/posts");
  const opener = page.getByRole("button", { name: `${post.title} 성과 보기`, exact: true });
  await expect(opener).toBeVisible();
  expect(requests).toBe(0);
  await opener.click();
  const panel = page.getByRole("dialog", { name: `${post.title} 성과`, exact: true });
  await expect(panel.getByText("42회", { exact: true })).toBeVisible();
  await expect(panel.getByText("40.0%", { exact: true })).toBeVisible();
  await expect(panel.getByText("검색 데이터를 불러오지 못했습니다.", { exact: true })).toBeVisible();
  await expect(panel.getByText(/읽기 표본 부족/)).toBeVisible();
  await panel.getByRole("combobox", { name: "포스트 성과 조회 기간" }).selectOption("90d");
  await expect(panel.getByText("42회", { exact: true })).toHaveCount(0);
  release();
  await expect(panel.getByText("900회", { exact: true })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await panel.screenshot({ path: testInfo.outputPath("post-performance-mobile.png") });
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(opener).toBeFocused();
});

test("초안 성과 패널은 외부 성과 조회 없이 공개 전 상태를 안내한다", async ({ page }) => {
  await setup(page);
  let requests = 0;
  await page.route("**/api/admin/blog-posts/*/performance?*", route => { requests++; return route.fulfill({ json: {} }); });
  await page.goto(`/admin/content/posts?performance=${post.slug}`);
  const panel = page.getByRole("dialog", { name: `${post.title} 성과`, exact: true });
  await expect(panel.getByText(/공개 발행 후 성과를 확인/)).toBeVisible();
  expect(requests).toBe(0);
  await expect(panel.getByRole("link", { name: "미리보기 열기" })).toHaveAttribute("href", `/admin/preview/${post.category}/${post.slug}`);
  await panel.getByRole("button", { name: "닫기", exact: true }).click();
  await expect(page).not.toHaveURL(/performance=/);
});

test("운영 개요는 반복 미해결과 조회 실패를 표시하며 일정 카드를 숨긴다", async ({ page }, testInfo) => {
  await setup(page);
  await page.clock.setFixedTime(new Date("2026-11-14T09:00:00+09:00"));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/api/admin/blog-posts", route => route.fulfill({ json: { data: [
    { ...post, published: true, date: "2026-11-01" },
    { ...post, slug: "scheduled", title: "곧 발행할 글", published: true, date: "2026-11-16" },
  ] } }));
  await page.route("**/api/admin/blog-feedback", route => route.fulfill({ json: { data: { feedback: { [post.slug]: { solved: 2, unresolved: 3, total: 5 } }, totalResponses: 5 } } }));
  await page.route("**/api/admin/search-attention", route => route.fulfill({ json: { data: { configured: true, start: "2026-10-13", end: "2026-11-11", previousStart: "2026-09-13", previousEnd: "2026-10-12", truncated: false, items: [{ page: `https://www.born2smile.co.kr${path}`, clicks: 12, previousClicks: 20, drop: 8, changePercent: -40 }] } } }));
  await page.route("**/api/admin/indexing-status?view=summary", route => route.fulfill({ status: 503, json: { message: "색인 상태 조회 테스트 오류" } }));
  const hoursRequests: string[] = [];
  page.on("request", request => {
    const pathname = new URL(request.url()).pathname;
    if (pathname === "/api/admin/site-config/hours") hoursRequests.push(pathname);
  });
  await page.goto("/admin/operations/overview");
  await expect(page.getByRole("heading", { name: "오늘 할 일", exact: true })).toBeVisible();
  await expect(page.getByText("색인 상태 조회 테스트 오류", { exact: true })).toBeVisible();
  await expect(page.getByRole("list", { name: "운영 경고 요약" })).toContainText("자료 조회 실패 1건");
  await expect(page.getByText("총 응답 5건 · 해결 2 · 미해결 3", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "근거와 성과 보기" })).toHaveAttribute("href", `/admin/content/posts?performance=${post.slug}`);
  await expect(page.getByRole("heading", { name: "가까운 일정", exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "곧 발행할 글", exact: true })).toHaveCount(0);
  await expect(page.getByText("상세 분석으로 이동", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "빠른 링크", exact: true })).toBeVisible();
  await expect(page.getByText("검색 클릭 20 → 12회 (-40%)", { exact: true })).toBeVisible();
  await expect(page.getByText("최근 2026-10-13 ~ 2026-11-11", { exact: true })).toBeVisible();
  await expect(page.getByText("이전 2026-09-13 ~ 2026-10-12", { exact: true })).toBeVisible();
  const criteria = page.getByRole("region", { name: "선정 기준", exact: true });
  await expect(criteria.getByText(/^미해결 응답:/)).toBeVisible();
  await expect(criteria.getByText(/^검색 유입 감소:/)).toBeVisible();
  await expect(page.getByRole("link", { name: "검색과 글 성과 보기" })).toHaveAttribute(
    "href", `/admin/content/posts?performance=${post.slug}&performanceEnd=2026-11-11`,
  );
  await expect(page.getByRole("heading", { name: "구글 지도·병원 프로필" })).toHaveCount(0);
  expect(hoursRequests).toHaveLength(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath("operations-overview-mobile.png"), fullPage: true });
  await page.route("**/api/admin/blog-posts/*/performance?*", route => {
    const end = new URL(route.request().url()).searchParams.get("end");
    expect(end).toBe("2026-11-11");
    const unconfigured = { status: "unconfigured", data: null, message: "연결 필요" } as const;
    return route.fulfill({ json: { data: {
      post: { ...post, published: true, date: "2026-11-01" },
      period: "30d",
      range: performanceRange("30d", new Date(), end!),
      fetchedAt: "2026-11-14T00:00:00Z",
      previousSearch: { start: "2026-09-13", end: "2026-10-12", clicks: 20 },
      search: { status: "ready", data: { clicks: 12, impressions: 100, queries: [], queriesAvailable: true } },
      traffic: unconfigured, reading: unconfigured, feedback: unconfigured,
    } } });
  });
  await page.getByRole("link", { name: "검색과 글 성과 보기" }).click();
  const report = page.getByRole("dialog", { name: `${post.title} 성과` });
  await expect(report.getByText(/기간별 성과: 2026-10-13 ~ 2026-11-11/)).toBeVisible();
  await expect(report.getByText("직전 기간 2026-09-13 ~ 2026-10-12 · 검색 클릭 20회 → 12회")).toBeVisible();
});

test("구글 지도·병원 프로필 성과는 통계의 독립 화면에서 본다", async ({ page }) => {
  await setup(page);
  await page.route("**/api/admin/business-profile", route => route.fulfill({ json: { data: {
    configured: true,
    start: "2026-10-15",
    end: "2026-11-11",
    previousStart: "2026-09-17",
    previousEnd: "2026-10-14",
    metrics: [
      { label: "지도 노출", current: 1234, previous: 1000 },
      { label: "전화 버튼 클릭", current: 0, previous: null },
    ],
  } } }));
  await page.goto("/admin/operations/search");
  await expect(page.getByRole("heading", { name: "구글 지도·병원 프로필" })).toHaveCount(0);
  const profile = page.getByRole("navigation", { name: "검색·프로필 세부 화면", exact: true }).getByRole("link", { name: "프로필", exact: true });
  await profile.click();
  await expect(page).toHaveURL("/admin/operations/business-profile");
  await expect(profile).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { name: "구글 지도·병원 프로필", level: 1 })).toBeVisible();
  await expect(page.getByText("1,234", { exact: true })).toBeVisible();
  await expect(page.getByText("직전 1,000 · 증감 +234", { exact: true })).toBeVisible();
  await expect(page.getByText("직전 데이터 없음", { exact: true })).toBeVisible();
});

test("구글 지도·병원 프로필은 기간 전환·일별 추이·검색어·리뷰·일치 점검을 표시한다", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await setup(page);
  const requestedPeriods: Array<string | null> = [];
  await page.route("**/api/admin/business-profile*", route => {
    const period = new URL(route.request().url()).searchParams.get("period");
    requestedPeriods.push(period);
    const is90 = period === "90d";
    return route.fulfill({
      json: {
        data: {
          configured: true,
          period: is90 ? "90d" : "30d",
          start: is90 ? "2026-08-14" : "2026-10-13",
          end: "2026-11-11",
          previousStart: is90 ? "2026-05-16" : "2026-09-13",
          previousEnd: is90 ? "2026-08-13" : "2026-10-12",
          metrics: [
            { label: "지도 노출", current: is90 ? 3600 : 1200, previous: is90 ? 3000 : 1000, changePercent: 20 },
            { label: "검색 노출", current: 800, previous: 800, changePercent: 0 },
            { label: "길찾기 요청", current: 90, previous: 80, changePercent: 12.5 },
            { label: "전화 버튼 클릭", current: 45, previous: 50, changePercent: -10 },
            { label: "웹사이트 클릭", current: 65, previous: 50, changePercent: 30 },
          ],
          deviceBreakdown: {
            mapsMobile: 960,
            mapsDesktop: 240,
            searchMobile: 540,
            searchDesktop: 260,
            totalImpressions: 2000,
            mobileShare: 75,
            mapsShare: 60,
          },
          actionSummary: {
            totalImpressions: 2000,
            totalActions: 200,
            actionRate: 10,
          },
          dailyTrend: [
            { date: "2026-11-10", mapsImpressions: 42, searchImpressions: 30, totalImpressions: 72, directionRequests: 3, callClicks: 2, websiteClicks: 2, totalActions: 7 },
            { date: "2026-11-11", mapsImpressions: 51, searchImpressions: 28, totalImpressions: 79, directionRequests: 4, callClicks: 1, websiteClicks: 3, totalActions: 8 },
          ],
          keywords: {
            status: "ok",
            periodLabel: "2026.10 ~ 2026.11",
            items: [
              { keyword: "서울본치과", impressions: 320, threshold: null },
              { keyword: "장기동 임플란트", impressions: null, threshold: 15 },
            ],
          },
          reviews: {
            status: "ok",
            averageRating: 4.9,
            totalReviewCount: 54,
            unrepliedCount: 1,
            recentCount: 2,
            items: [
              { id: "r1", reviewerName: "김환자", rating: 5, comment: "설명이 꼼꼼합니다.", createTime: "2026-11-10T01:00:00Z", updateTime: "2026-11-10T01:00:00Z", hasReply: false, replyComment: null, replyUpdateTime: null },
              { id: "r2", reviewerName: "이환자", rating: 5, comment: "진료가 편했어요.", createTime: "2026-11-08T01:00:00Z", updateTime: "2026-11-08T01:00:00Z", hasReply: true, replyComment: "감사합니다.", replyUpdateTime: "2026-11-09T01:00:00Z" },
            ],
          },
          profileCheck: {
            status: "ok",
            title: "서울본치과의원",
            mapsUri: "https://maps.google.com/?cid=123",
            newReviewUri: null,
            mismatchCount: 1,
            checks: [
              { field: "phone", label: "전화번호", matched: true, googleValue: "+82 1833-7552", siteValue: "1833-7552" },
              { field: "website", label: "웹사이트 주소", matched: true, googleValue: "https://www.born2smile.co.kr", siteValue: "https://www.born2smile.co.kr" },
              { field: "hours", label: "정기 진료시간", matched: false, googleValue: "화요일 불일치", siteValue: "사이트 기본 진료시간 기준" },
            ],
            hoursDiffs: [
              { day: "월요일", googleTime: "09:30 - 18:30", siteTime: "09:30 - 18:30", matched: true },
              { day: "화요일", googleTime: "09:30 - 18:30", siteTime: "09:30 - 20:30", matched: false },
            ],
          },
        },
      },
    });
  });

  await page.goto("/admin/operations/business-profile");
  await expect(page.getByRole("heading", { name: "구글 지도·병원 프로필", level: 1 })).toBeVisible();
  await expect(page.getByText("모바일 75% · 데스크톱 25%")).toBeVisible();
  await expect(page.getByText("200회 (10%)")).toBeVisible();
  await expect(page.locator("ol").getByText("서울본치과", { exact: true })).toBeVisible();
  await expect(page.getByText("15회 미만", { exact: true })).toBeVisible();
  await expect(page.getByText("4.9", { exact: true })).toBeVisible();
  await expect(page.getByText("확인 필요 1건", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "병원 설정 보기" })).toHaveAttribute("href", "/admin/operations/settings");

  await page.getByRole("button", { name: "미답변 (1)" }).click();
  await expect(page.getByText("김환자")).toBeVisible();
  await expect(page.getByText("이환자")).toHaveCount(0);

  await page.getByRole("button", { name: "고객 행동", exact: true }).click();
  await expect(page.getByRole("img", { name: "구글 프로필 일별 고객 행동 추이 차트" })).toBeVisible();

  await page.getByRole("button", { name: "90일 기간 선택" }).click();
  await expect(page.getByText("3,600", { exact: true })).toBeVisible();
  expect(requestedPeriods).toEqual([null, "90d"]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("관리자 진입 주소는 쿠키 유무에 따라 렌더링 전에 이동한다", async ({ page }) => {
  const anonymous = await page.request.get("/admin", { maxRedirects: 0 });
  expect(anonymous.status()).toBe(307);
  expect(new URL(anonymous.headers().location, anonymous.url()).pathname).toBe("/admin/login");

  await setup(page);
  const authenticated = await page.request.get("/admin", { maxRedirects: 0 });
  expect(authenticated.status()).toBe(307);
  expect(new URL(authenticated.headers().location, authenticated.url()).pathname).toBe("/admin/operations/overview");
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto("/admin");
  await expect(page.getByRole("navigation", { name: "관리자 메뉴", exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test("원장은 작업함에서 콘텐츠 기획 도구에 접근할 수 있다", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await setup(page);
  await page.route(/\/api\/admin\/(naver-datalab|naver-searchad|keyword-taxonomy)\//, route =>
    route.fulfill({ status: 503, json: { message: "메뉴 검증용 조회 차단" } }));
  await page.goto("/admin/content/posts/new");
  const menu = page.getByRole("navigation", { name: "관리자 메뉴", exact: true });
  const contentBtn = menu.getByRole("button", { name: "콘텐츠", exact: true });
  const analyticsBtn = menu.getByRole("button", { name: "분석", exact: true });
  await expect(contentBtn).toHaveAttribute("aria-current", "location");
  const postManageNav = page.getByRole("navigation", { name: "포스트 세부 화면", exact: true });
  await expect(postManageNav.getByRole("link")).toHaveText(["목록", "발행 일정", "이미지"]);
  await expect(postManageNav.getByRole("link", { name: "목록", exact: true })).toHaveAttribute("aria-current", "page");

  await contentBtn.click();
  const contentList = menu.getByRole("list", { name: "콘텐츠", exact: true });
  await expect(contentList.getByRole("link")).toHaveText(["트렌드", "작업함", "포스트"]);
  await expect(contentList.getByRole("link", { name: "포스트", exact: true })).toHaveAttribute("aria-current", "location");
  await contentList.getByRole("link", { name: "작업함", exact: true }).click();
  await expect(page).toHaveURL("/admin/content/tasks");
  await expect(page.getByRole("navigation", { name: "작업함 세부 화면" })).toHaveCount(0);

  await page.getByRole("button", { name: /^검토 필요/ }).click();
  await page.getByRole("searchbox", { name: "작업 검색" }).fill("임플란트");
  await page.getByRole("combobox", { name: "작업 유형" }).selectOption("blog");

  await contentBtn.click();
  await menu.getByRole("list", { name: "콘텐츠", exact: true }).getByRole("link", { name: "트렌드", exact: true }).click();
  await expect(page).toHaveURL("/admin/content/trends");
  await expect(contentBtn).toHaveAttribute("aria-current", "location");
  await expect(analyticsBtn).not.toHaveAttribute("aria-current", /.+/);
  await expect(page.getByRole("navigation", { name: "트렌드 세부 화면" })).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "기획 세부 화면" })).toHaveCount(0);

  await contentBtn.click();
  await menu.getByRole("list", { name: "콘텐츠", exact: true }).getByRole("link", { name: "작업함", exact: true }).click();
  await expect(page).toHaveURL("/admin/content/tasks");
  await expect(page.getByRole("searchbox", { name: "작업 검색" })).toHaveValue("");
  await expect(page.getByRole("combobox", { name: "작업 유형" })).toHaveValue("all");
});

test("게시물 관리에서 발행된 글을 먼저 보고 초안과 예약 글도 찾는다", async ({ page }) => {
  await setup(page);
  const published = { ...post, slug: "published", title: "발행한 글", published: true, date: "2020-01-01" };
  const scheduled = { ...post, slug: "scheduled", title: "예약한 글", published: true, date: "2099-01-01" };
  await page.route("**/api/admin/blog-posts", route => route.fulfill({ json: { data: [post, published, scheduled] } }));
  await page.route("**/api/admin/images", route => route.fulfill({ json: { data: [] } }));
  await page.goto("/admin/content/tasks");

  const content = page.getByRole("navigation", { name: "관리자 메뉴", exact: true }).getByRole("list", { name: "콘텐츠", exact: true });
  await expect(content.getByRole("link")).toHaveText(["트렌드", "작업함", "포스트"]);
  const postsLink = content.getByRole("link", { name: "포스트", exact: true });
  await postsLink.click();
  await expect(page).toHaveURL("/admin/content/posts?status=published");
  await expect(postsLink).toHaveAttribute("aria-current", "page");

  const postTabs = page.getByRole("navigation", { name: "포스트 세부 화면", exact: true });
  const listTab = postTabs.getByRole("link", { name: "목록", exact: true });
  await expect(postTabs.getByRole("link")).toHaveText(["목록", "발행 일정", "이미지"]);
  await expect(listTab).toHaveAttribute("aria-current", "page");

  const status = page.getByRole("combobox", { name: "상태 필터", exact: true });
  await expect(status).toHaveValue("published");
  await expect(page.getByRole("link", { name: published.title, exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: post.title, exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: scheduled.title, exact: true })).toHaveCount(0);
  for (const [filter, title] of [["draft", post.title], ["scheduled", scheduled.title]]) {
    await status.selectOption(filter);
    await expect(page.getByRole("link", { name: title, exact: true })).toBeVisible();
    await expect(listTab).toHaveAttribute("aria-current", "page");
  }

  for (const [name, href] of [["발행 일정", "/admin/content/schedule"], ["이미지", "/admin/content/images"]]) {
    const tab = postTabs.getByRole("link", { name, exact: true });
    await tab.click();
    await expect(page).toHaveURL(href);
    await expect(tab).toHaveAttribute("aria-current", "page");
    await expect(postsLink).toHaveAttribute("aria-current", "location");
  }
  await listTab.click();
  await expect(status).toHaveValue("published");
});

test("원장은 운영과 시스템의 세부 화면을 전환할 수 있다", async ({ page }) => {
  await setup(page);
  await page.route("**/api/admin/site-config/*", route => route.fulfill({ status: 503, json: { message: "메뉴 검증용 조회 차단" } }));
  await page.goto("/admin/operations/overview");
  const menu = page.getByRole("navigation", { name: "관리자 메뉴", exact: true });
  await expect(page).toHaveURL("/admin/operations/overview");
  await expect(menu.getByRole("link", { name: "홈", exact: true })).toHaveAttribute("aria-current", "page");

  const analytics = menu.getByRole("list", { name: "분석", exact: true });
  await expect(analytics.getByRole("link")).toHaveText(["검색·프로필", "방문·전환", "블로그"]);
  await analytics.getByRole("link", { name: "방문·전환", exact: true }).click();
  await expect(page).toHaveURL("/admin/operations/traffic");
  const trafficTabs = page.getByRole("navigation", { name: "방문·전환 세부 화면", exact: true });
  await expect(trafficTabs.getByRole("link")).toHaveText(["방문", "전환"]);
  await expect(trafficTabs.getByRole("link", { name: "방문", exact: true })).toHaveAttribute("aria-current", "page");
  await trafficTabs.getByRole("link", { name: "전환", exact: true }).click();
  await expect(page).toHaveURL("/admin/operations/conversion");
  await expect(trafficTabs.getByRole("link", { name: "전환", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(analytics.getByRole("link", { name: "방문·전환", exact: true })).toHaveAttribute("aria-current", "location");

  await analytics.getByRole("link", { name: "블로그", exact: true }).click();
  await expect(page).toHaveURL("/admin/operations/blog");
  const blogTabs = page.getByRole("navigation", { name: "블로그 세부 화면", exact: true });
  await expect(blogTabs.getByRole("link")).toHaveText(["읽기·방문", "공유", "검색"]);
  await expect(blogTabs.getByRole("link", { name: "읽기·방문", exact: true })).toHaveAttribute("aria-current", "page");
  await blogTabs.getByRole("link", { name: "공유", exact: true }).click();
  await expect(page).toHaveURL("/admin/operations/blog/sharing");
  await expect(blogTabs.getByRole("link", { name: "공유", exact: true })).toHaveAttribute("aria-current", "page");
  await blogTabs.getByRole("link", { name: "검색", exact: true }).click();
  await expect(page).toHaveURL("/admin/operations/blog/search");
  await expect(blogTabs.getByRole("link", { name: "검색", exact: true })).toHaveAttribute("aria-current", "page");

  await analytics.getByRole("link", { name: "검색·프로필", exact: true }).click();
  await expect(page).toHaveURL("/admin/operations/search");
  const searchTabs = page.getByRole("navigation", { name: "검색·프로필 세부 화면", exact: true });
  await expect(searchTabs.getByRole("link")).toHaveText(["검색", "프로필"]);
  await expect(searchTabs.getByRole("link", { name: "검색", exact: true })).toHaveAttribute("aria-current", "page");

  const settingsLink = menu.getByRole("link", { name: "설정", exact: true });
  await settingsLink.click();
  await expect(page).toHaveURL("/admin/operations/settings");
  await expect(searchTabs).toHaveCount(0);
  await expect(settingsLink).toHaveAttribute("aria-current", "page");
  const settingsTabs = page.getByRole("navigation", { name: "설정 세부 화면", exact: true });
  await expect(settingsTabs.getByRole("link")).toHaveText(["병원 정보", "계정 관리"]);
  await expect(settingsTabs.getByRole("link", { name: "병원 정보", exact: true })).toHaveAttribute("aria-current", "page");

  const health = menu.getByRole("list", { name: "점검", exact: true });
  await expect(health.getByRole("link")).toHaveText(["사이트맵·색인", "성능", "시스템"]);
  await health.getByRole("link", { name: "시스템", exact: true }).click();
  await expect(page).toHaveURL("/admin/system/overview");
  await expect(health.getByRole("link", { name: "시스템", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("navigation", { name: "시스템 세부 화면" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "시스템 상태", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "오류 기록", level: 2 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "공개 캐시 관리", level: 2 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "환경변수 상태", level: 2 })).toBeVisible();
});

test("작업함은 목록을 불러오는 동안 상태 탭과 검색창의 위치를 유지한다", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await setup(page);
  const tasks = Promise.withResolvers<void>();
  await page.route("**/api/admin/content-planner", async route => {
    await tasks.promise;
    return route.fulfill({ json: { data: [] } });
  });

  await page.goto("/admin/content/tasks");
  await expect(page.getByText("작업 목록을 불러오는 중…", { exact: true })).toBeAttached();
  const stages = page.getByRole("group", { name: "콘텐츠 작업 상태", exact: true });
  const search = page.getByRole("searchbox", { name: "작업 검색", exact: true });
  const before = await Promise.all([stages.boundingBox(), search.boundingBox()]);
  expect(before.every(Boolean)).toBe(true);
  tasks.resolve();
  await expect(page.getByText("이 상태의 작업이 없습니다.", { exact: true })).toBeVisible();
  expect(await Promise.all([stages.boundingBox(), search.boundingBox()])).toEqual(before);
});

test("TODAY는 작업과 초안 로딩 전후에 검토 버튼의 위치를 유지한다", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await setup(page);
  const indexingRequests: string[] = [];
  await page.route("**/api/admin/indexing-status*", route => {
    const view = new URL(route.request().url()).searchParams.get("view");
    indexingRequests.push(view ?? "detail");
    return route.fulfill({ json: { data: { summary: indexing.summary, lastRun: null } } });
  });
  const requests = Promise.withResolvers<void>();
  await page.route("**/api/admin/content-planner", async route => {
    await requests.promise;
    return route.fulfill({ json: { data: [] } });
  });
  await page.route("**/api/admin/blog-posts", async route => {
    await requests.promise;
    return route.fulfill({ json: { data: [{ ...post, title: "검토할 초안" }] } });
  });

  await page.goto("/admin/operations/overview");
  await expect(page.getByText("초안 목록을 불러오는 중…", { exact: true })).toBeAttached();
  await expect(page.getByText("미해결 운영 오류가 없습니다.", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "색인 상세 보기", exact: true })).toBeVisible();
  expect(indexingRequests).toEqual(["summary"]);
  const revision = page.getByRole("link", { name: "검토 대기 수정안", exact: true });
  const draft = page.getByRole("link", { name: "초안 검토하기", exact: true });
  const before = await Promise.all([revision.boundingBox(), draft.boundingBox()]);
  expect(before.every(Boolean)).toBe(true);
  requests.resolve();
  await expect(page.getByRole("link", { name: "검토할 초안", exact: true })).toBeVisible();
  await expect(page.getByText("승인 대기·막힌 작업 없음", { exact: true })).toBeVisible();
  expect(await Promise.all([revision.boundingBox(), draft.boundingBox()])).toEqual(before);
});

test("시스템 상태는 오류 기록과 DB 캐시 웹훅 정상 상태를 한 화면에 보여준다", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await setup(page);
  const unwantedRequests: string[] = [];
  await page.route("**/api/admin/indexing-status*", route => {
    unwantedRequests.push(route.request().url());
    return route.fulfill({ json: { data: indexing } });
  });
  await page.route("**/api/dev/pagespeed?*", route => {
    unwantedRequests.push(route.request().url());
    return route.fulfill({ json: { data: { fetchedAt: null, performanceScore: null } } });
  });
  await page.route("**/api/admin/revalidate", route => route.fulfill({
    json: {
      data: {
        webhookHealth: {
          available: true,
          lookbackHours: 24,
          pgNetAvailable: true,
          blogTriggerActive: true,
          siteConfigTriggerActive: true,
          triggersActive: true,
          totalCount: 2,
          failedCount: 0,
          lastSuccessAt: "2026-11-29T01:00:00Z",
          lastFailureAt: null,
          lastFailureStatus: null,
          lastFailureTimedOut: null,
          checkedAt: "2026-11-29T02:00:00Z",
        },
      },
    },
  }));
  await page.goto("/admin/system/overview");
  await expect(page.getByRole("heading", { name: "시스템 상태", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "오류 기록", level: 2 })).toBeVisible();
  await expect(page.getByText("미해결 운영 오류가 없습니다.", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "공개 캐시 관리", level: 2 })).toBeVisible();
  await expect(page.getByText(/DB 캐시 웹훅 정상 · 최근 24시간 오류 없음/)).toBeVisible();
  // 정상 상태에서는 수동 캐시 갱신 버튼이 접혀 있다
  await expect(page.getByRole("button", { name: "블로그 캐시 갱신", exact: true })).toBeHidden();
  await page.locator("summary").filter({ hasText: "수동 캐시 갱신" }).click();
  await expect(page.getByRole("button", { name: "블로그 캐시 갱신", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "환경변수 상태", level: 2 })).toBeVisible();
  expect(unwantedRequests).toEqual([]);
});

test("시스템 상태에서 웹훅 실패 경고 확인과 대상별 수동 캐시 갱신을 실행한다", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await setup(page);
  const postedTargets: unknown[] = [];
  await page.route("**/api/admin/revalidate", async route => {
    if (route.request().method() === "GET") {
      return route.fulfill({
        json: {
          data: {
            webhookHealth: {
              available: true,
              lookbackHours: 24,
              pgNetAvailable: true,
              blogTriggerActive: true,
              siteConfigTriggerActive: true,
              triggersActive: true,
              totalCount: 4,
              failedCount: 2,
              lastSuccessAt: "2026-11-29T00:00:00Z",
              lastFailureAt: "2026-11-29T01:00:00Z",
              lastFailureStatus: 500,
              lastFailureTimedOut: false,
              checkedAt: "2026-11-29T02:00:00Z",
            },
          },
        },
      });
    }
    postedTargets.push(route.request().postDataJSON());
    return route.fulfill({
      json: {
        data: {
          revalidated: true,
          target: "site-config",
          timestamp: "2026-11-29T02:05:00Z",
        },
      },
    });
  });
  await page.goto("/admin/system/overview");
  await expect(page.getByRole("alert").filter({ hasText: "최근 24시간 DB 캐시 웹훅 실패 2건 (HTTP 500)" })).toBeVisible();
  await page.getByRole("button", { name: "병원 설정·진료시간 갱신", exact: true }).click();
  await expect(page.getByText(/병원 설정·진료시간 갱신 요청을 완료했습니다/)).toBeVisible();
  expect(postedTargets).toEqual([{ target: "site-config" }]);

  await page.setViewportSize({ width: 320, height: 568 });
  await page.route("**/api/admin/indexing-status?view=summary", route => route.fulfill({
    json: { data: { summary: { indexed: 0, needsAttention: 2, failed: 1, unchecked: 0 }, lastRun: null } },
  }));
  await page.route("**/api/admin/sentry-issues", route => route.fulfill({
    json: { data: { configured: true, items: [1, 2, 3].map(id => ({
      id: String(id),
      shortId: `WEBSITE-${id}`,
      label: `테스트 운영 오류 ${id}`,
      lastSeen: `2026-11-${30 - id}T02:00:00Z`,
      href: `https://example.invalid/issues/${id}`,
    })) } },
  }));
  await page.goto("/admin/operations/overview");
  const healthCard = page.getByRole("region", { name: "운영·색인 점검", exact: true });
  const warningSummary = healthCard.getByRole("list", { name: "운영 경고 요약" });
  await expect(warningSummary.getByRole("listitem")).toHaveText([
    "최근 운영 오류 3건", "색인 검사 실패 1건", "캐시 반영 경고",
  ]);
  const issues = healthCard.getByRole("region", { name: "미해결 운영 오류" });
  await expect(issues.getByRole("listitem")).toHaveCount(2);
  await expect(issues.getByRole("listitem").nth(0)).toContainText("테스트 운영 오류 1");
  await expect(issues.getByRole("listitem").nth(1)).toContainText("테스트 운영 오류 2");
  await expect(issues.getByRole("link", { name: "전체 오류 보기" })).toHaveAttribute("href", "/admin/system/overview");
  await expect(healthCard.getByText("색인 확인 필요 2개")).toHaveCount(1);
  await expect(healthCard.getByRole("link", { name: "색인 상세 보기" })).toHaveAttribute("href", "/admin/system/indexing");
  await expect(warningSummary).toBeInViewport({ ratio: 1 });
  await expect(healthCard.getByRole("alert").filter({ hasText: "최근 24시간 DB 캐시 웹훅 실패 2건이 감지되었습니다." })).toBeVisible();
  await expect(healthCard.getByRole("link", { name: "시스템 상태 확인하기", exact: true })).toHaveAttribute("href", "/admin/system/overview");
  await page.screenshot({ path: testInfo.outputPath("operations-warning-summary-320.png") });
});

test("직원은 원장 화면에 접근하면 직원 홈으로 돌아간다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await setup(page, undefined, { isOwner: false });
  await page.goto("/admin/system/monitoring");
  await expect(page).toHaveURL("/staff");
  await expect(page.getByRole("navigation", { name: "관리자 메뉴" })).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "관리자 보조 도구" })).toHaveCount(0);
  await page.getByRole("button", { name: "메뉴 열기", exact: true }).click();
  await expect(page.getByRole("navigation", { name: "업무 화면 전환" }).getByRole("link", { name: "Admin", exact: true })).toHaveCount(0);
  await page.goto("/staff/posts");
  await expect(page).toHaveURL("/staff/posts");
  await expect(page.getByRole("button", { name: "새 글 작성", exact: true })).toHaveCount(0);
});

test("직원은 홈과 블로그 공유를 한 줄 메뉴에서 전환한다", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await setup(page, undefined, { isOwner: false });
  await page.goto("/staff/login");
  await expect(page).toHaveURL("/staff");
  const nav = page.getByRole("navigation", { name: "직원 업무 메뉴" });
  const links = nav.getByRole("link");
  await expect(links).toHaveText(["홈", "휴진일 설정", "환자안내", "블로그 공유", "보험 양식"]);
  const boxes = await Promise.all((await links.all()).map(link => link.boundingBox()));
  expect(new Set(boxes.map(box => box?.y)).size).toBe(1);
  const home = nav.getByRole("link", { name: "홈", exact: true });
  const blog = nav.getByRole("link", { name: "블로그 공유", exact: true });
  await expect(home).toHaveAttribute("aria-current", "page");
  await blog.click();
  await expect(page).toHaveURL("/staff/posts");
  await expect(blog).toHaveAttribute("aria-current", "page");
  await expect(home).not.toHaveAttribute("aria-current", /.+/);
  await home.click();
  await expect(page).toHaveURL("/staff");
});

test("직원은 공개 글 수정안을 보내고 블로그 공유에서 처리 상태를 확인한다", async ({ page }) => {
  await setup(page, undefined, { isOwner: false });
  const published = { ...post, published: true, date: "2026-01-01", subtitle: "치료 후 식사 방법", excerpt: "치료 후 식사 방법을 안내하는 공개 글입니다.", blocks: [{ type: "paragraph", text: "치료 후에는 마취가 풀린 다음 식사하세요." }] };
  const baseRevision = "00000000-0000-4000-8000-000000000001";
  const createdAt = "2026-11-22T16:00:00.000Z";
  await page.route("**/api/admin/blog-posts?status=published", route => route.fulfill({ json: { data: [published] } }));
  await page.route(`**/api/admin/blog-posts/${post.slug}`, route => route.fulfill({ json: { data: published } }));
  await page.route(`**/api/admin/blog-posts/${post.slug}/source`, route => route.fulfill({
    json: { data: { ...published, revision: baseRevision, source: "supabase" } },
  }));
  let submitted = false;
  await page.route("**/api/admin/content-revisions", async route => {
    expect(route.request().method()).toBe("POST");
    expect(route.request().postDataJSON()).toMatchObject({ slug: post.slug, baseRevision });
    submitted = true;
    await route.fulfill({ status: 201, json: { data: { id: "new-revision", status: "created" } } });
  });
  await page.route("**/api/admin/content-revisions?scope=mine", route => route.fulfill({
    json: { data: submitted ? [
      { id: "new-revision", slug: post.slug, title: published.title, status: "draft", created_at: createdAt },
      { id: "old-revision", slug: "older-post", title: "이미 반영한 글", status: "applied", created_at: createdAt },
    ] : [] },
  }));

  await page.goto("/staff/posts");
  const revisions = page.getByRole("region", { name: "내 수정안" });
  await expect(revisions.getByText("보낸 수정안이 없습니다.")).toBeVisible();
  await page.getByRole("button", { name: `${published.title} 수정` }).click();
  await page.getByRole("button", { name: "수정안 검토 요청", exact: true }).click();
  await expect(page).toHaveURL("/staff/posts#my-revisions");
  const pending = revisions.getByRole("listitem").filter({ hasText: published.title });
  await expect(pending.getByText("검토 대기")).toBeVisible();
  await expect(pending.getByText("2026-11-23", { exact: true })).toBeVisible();
  await expect(revisions.getByRole("listitem").filter({ hasText: "이미 반영한 글" }).getByText("반영 완료")).toBeVisible();
});

test("직원은 리뷰 안내에서 환자용 주소와 안내 문구를 복사한다", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  const path = "/staff/first-visit/review";
  const unauthenticated = await page.request.get(path, { maxRedirects: 0 });
  expect(unauthenticated.status()).toBe(307);
  expect(new URL(unauthenticated.headers().location, unauthenticated.url()).pathname).toBe("/staff/login");

  await setup(page, undefined, { isOwner: false });
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/staff");
  const guide = page.getByRole("navigation", { name: "직원 업무 메뉴" })
    .getByRole("link", { name: "환자안내", exact: true });
  await expect(guide).toHaveAttribute("href", path);
  await guide.press("Enter");
  await expect(page).toHaveURL(path, { timeout: 15_000 });
  await expect(guide).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { name: "리뷰 안내", exact: true })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "환자안내" })).toHaveCount(0);

  const url = "https://www.born2smile.co.kr/review";
  await expect(page.getByRole("region", { name: "환자용 리뷰 링크" })).toHaveCount(0);
  const messageSection = page.getByRole("region", { name: "문자·카카오톡 문구" });

  const preview = await messageSection.getByText(/안녕하세요, 서울본치과입니다/).textContent();
  await messageSection.getByRole("button", { name: "안내 문구 복사" }).click();
  await expect(messageSection.getByRole("status")).toHaveText("안내 문구를 복사했습니다.");
  const copied = (await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, "\n");
  expect(copied).toBe(preview);
  expect(copied).toContain("네이버와 구글 중 편한 곳");
  expect(copied).toMatch(/\n\nhttps:\/\/www\.born2smile\.co\.kr\/review$/);

  await expect(messageSection.getByRole("link", { name: /환자 화면 열기/ })).toHaveAttribute("href", url);
  await messageSection.getByRole("button", { name: "링크만 복사" }).click();
  await expect(messageSection.getByRole("status")).toHaveText("리뷰 링크를 복사했습니다.");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(url);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test("원장은 같은 직원 업무 메뉴를 사용하고 관리자 화면으로 돌아갈 수 있다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await setup(page);
  await page.addInitScript(() => {
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (keyframes, options) {
      if (this.hasAttribute("data-workspace-indicator")) {
        this.setAttribute("data-test-slide", JSON.stringify(keyframes));
        this.setAttribute("data-test-slide-duration", String(typeof options === "number" ? options : options?.duration));
      }
      return animate.call(this, keyframes, options);
    };
  });
  await page.goto("/admin/operations/overview");
  const switcher = page.getByRole("navigation", { name: "업무 화면 전환" });
  const indicator = switcher.locator("[data-workspace-indicator]");
  const clinicName = page.getByRole("link", { name: /서울대학교 엠블럼/ }).locator("span");
  const admin = switcher.getByRole("link", { name: "Admin", exact: true });
  const staff = switcher.getByRole("link", { name: "Staff", exact: true });
  await expect(admin).toHaveAttribute("aria-current", "location");
  await expect(admin).toHaveCSS("text-decoration-line", "none");
  await expect(admin).toHaveCSS("font-weight", "700");
  await expect(indicator).toHaveCSS("background-image", "none");
  await expect(indicator).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(switcher).toHaveCSS("box-shadow", /inset/);
  await expect(indicator).toHaveCSS("box-shadow", /inset/);
  await expect(indicator).not.toHaveAttribute("data-test-slide", /.+/);
  for (const width of [320, 1280, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(page.locator("html")).toHaveCSS("scrollbar-gutter", "auto");
    await expect(page.locator("[data-workspace-scroll]")).toHaveCSS("scrollbar-gutter", width === 1280 ? "stable" : "auto");
    if (width === 1280) {
      const headerBar = (await page.locator("[data-workspace-header-bar]").boundingBox())!;
      expect(headerBar.width).toBe(1280);
    }
    const adminBox = (await admin.boundingBox())!;
    const staffBox = (await staff.boundingBox())!;
    expect(adminBox.y).toBe(staffBox.y);
    expect(adminBox.width).toBe(staffBox.width);
    expect(adminBox.width).toBeGreaterThanOrEqual(44);
    expect(staffBox.width).toBeGreaterThanOrEqual(44);
    expect(adminBox.height).toBeGreaterThanOrEqual(44);
    expect(staffBox.height).toBeGreaterThanOrEqual(44);
    expect(staffBox.x + staffBox.width).toBeLessThanOrEqual(width);
    expect(await clinicName.evaluate((name) => name.scrollWidth <= name.clientWidth)).toBe(true);
  }
  await staff.click();
  await expect(page).toHaveURL("/staff", { timeout: 15_000 });
  await expect(staff).toHaveAttribute("aria-current", "location");
  await expect(admin).not.toHaveAttribute("aria-current", "location");
  await expect(indicator).toHaveAttribute("data-test-slide", /translateX\(calc\(-100%/);
  await expect(indicator).toHaveAttribute("data-test-slide-duration", "280");
  const account = page.getByRole("button", { name: /^메뉴 (열기|닫기)$/ });
  const logout = page.getByRole("button", { name: "로그아웃", exact: true });
  await expect(logout).toBeHidden();
  await account.click();
  const mobileMenu = page.getByRole("navigation", { name: "모바일 메뉴", exact: true });
  await expect(mobileMenu.getByRole("link")).toHaveText(["홈", "병원 소개", "진료 안내", "건강칼럼", "문의·예약"]);
  const panel = await mobileMenu.boundingBox();
  expect(panel?.x).toBe(0);
  expect(panel?.width).toBe(390);
  await expect.poll(() => page.evaluate(() => document.body.style.overflow)).toBe("hidden");
  await expect(logout).toBeVisible();
  await expect(page).toHaveURL("/staff");
  await logout.press("Escape");
  await expect(logout).toBeHidden();
  await expect(account).toBeFocused();
  await expect.poll(() => page.evaluate(() => document.body.style.overflow)).not.toBe("hidden");
  await page.setViewportSize({ width: 1280, height: 844 });
  await expect(page.locator("html")).toHaveCSS("scrollbar-gutter", "auto");
  await expect(page.locator("[data-workspace-scroll]")).toHaveCSS("scrollbar-gutter", "stable");
  const staffHeaderWidth = (await page.locator("[data-workspace-header-bar]").boundingBox())!.width;
  expect(staffHeaderWidth).toBe(1280);
  const staffViewportWidth = await page.evaluate(() => document.documentElement.clientWidth);
  const staffScrollWidth = await page.locator("[data-workspace-scroll]").evaluate((el) => el.clientWidth);
  const menu = page.getByRole("navigation", { name: "직원 업무 메뉴" });
  await expect(menu.getByRole("link")).toHaveText(["홈", "휴진일 설정", "환자안내", "블로그 공유", "보험 양식"]);
  await expect(page.getByRole("navigation", { name: "관리자 메뉴" })).toHaveCount(0);
  await admin.press("Enter");
  await expect(page).toHaveURL("/admin/operations/overview");
  await expect(admin).toHaveAttribute("aria-current", "location");
  await expect(indicator).toHaveAttribute("data-test-slide", /translateX\(calc\(100%/);
  await expect.poll(() => page.evaluate(() => document.documentElement.clientWidth)).toBe(staffViewportWidth);
  await expect.poll(() => page.locator("[data-workspace-scroll]").evaluate((el) => el.clientWidth)).toBe(staffScrollWidth);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await staff.click();
  await expect(staff).toHaveAttribute("aria-current", "location");
  await expect(indicator).not.toHaveAttribute("data-test-slide", /.+/);
});

test("원장은 계정 목록과 접속 기록을 보고 설정에서 직원 접근을 중지한다", async ({ page }) => {
  await setup(page);
  await page.route("**/api/admin/site-config/*", route => route.fulfill({ status: 503, json: { message: "메뉴 검증용 조회 차단" } }));
  const email = "desk@example.invalid";
  let enabled = true;
  await page.route("**/api/admin/accounts", async (route) => {
    if (route.request().method() === "PUT") {
      const body = route.request().postDataJSON();
      expect(body).toEqual({ email, enabled: false });
      enabled = body.enabled;
      return route.fulfill({ json: { data: { email } } });
    }
    return route.fulfill({ json: { data: {
      accounts: [{ email, isOwner: false, enabled }],
      presence: [{ email, browser_id: "desk-browser", device_name: "데스크", public_ip: "192.0.2.1", last_seen_at: new Date().toISOString() }],
      checkedAt: Date.now(),
    } } });
  });
  await page.goto("/admin/operations/settings");
  const settingsTabs = page.getByRole("navigation", { name: "설정 세부 화면", exact: true });
  const accounts = settingsTabs.getByRole("link", { name: "계정 관리", exact: true });
  await accounts.click();
  await expect(page).toHaveURL("/admin/operations/accounts");
  await expect(accounts).toHaveAttribute("aria-current", "page");
  await expect(settingsTabs.getByRole("link", { name: "병원 정보", exact: true })).not.toHaveAttribute("aria-current", /.+/);
  await expect(page.getByRole("navigation", { name: "관리자 메뉴", exact: true }).getByRole("link", { name: "설정", exact: true })).toHaveAttribute("aria-current", "location");
  await expect(page.getByText("192.0.2.1")).toBeVisible();
  await expect(page.getByRole("button", { name: "사용 상태 변경" })).toHaveCount(0);
  await page.getByRole("button", { name: "계정 설정" }).click();
  await page.getByRole("button", { name: "사용 상태 변경" }).click();
  await page.getByRole("checkbox", { name: "사용 허용" }).uncheck();
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect(page.getByText("직원 · 중지", { exact: false })).toBeVisible();
});

test("원장은 작업함 검토 필요에서 공개·예약 글 수정안을 확인한다", async ({ page }) => {
  await setup(page);
  await page.route("**/api/admin/publication-review", route => route.fulfill({
    json: {
      data: {
        drafts: [{ slug: "pending-post", title: "발행 검토를 요청한 초안" }],
        revisions: [{ id: "revision-id", slug: "published-post", reason: "본문 보완" }],
      },
    },
  }));
  const content = { ...post, blocks: [] };
  await page.route(url => url.pathname === "/api/admin/content-revisions/revision-id", route => route.fulfill({
    json: { data: { id: "revision-id", slug: post.slug, reason: "본문 보완", status: "draft", base_revision: "v1", original: content, candidate: content } },
  }));

  await page.goto("/admin/content/posts");
  await expect(page.getByRole("heading", { name: "검토 대기 수정안" })).toHaveCount(0);
  await page.goto("/admin/content/tasks");
  const overview = page.getByRole("navigation", { name: "우선 확인할 콘텐츠 작업", exact: true });
  await overview.getByRole("link", { name: "검토할 수정안 1건" }).click();
  await expect(page.getByRole("heading", { name: "검토 대기 수정안" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "발행 요청", exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "발행 검토를 요청한 초안" })).toHaveCount(0);
  await page.getByRole("searchbox", { name: "작업 검색" }).fill("보완");
  await page.getByRole("combobox", { name: "작업 유형" }).selectOption("blog");
  await page.getByRole("link", { name: "본문 보완 · published-post" }).click();
  await expect(page.getByRole("heading", { name: "콘텐츠 수정안 검토" })).toBeVisible();
  await page.getByRole("link", { name: "작업 목록으로 돌아가기" }).click();
  await expect(page).toHaveURL(/#pending-revisions$/);
  await expect(page.getByRole("button", { name: /^검토 필요/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("searchbox", { name: "작업 검색" })).toHaveValue("보완");
  await expect(page.getByRole("combobox", { name: "작업 유형" })).toHaveValue("blog");
});

test("콘텐츠 관리자는 초안을 저장해 원장에게 검토를 요청할 수 있다", async ({ page }) => {
  await setup(page, undefined, { isOwner: false });
  const draft = { ...post, subtitle: "치료 후 관리", excerpt: "치료 후 식사 방법을 안내하는 초안입니다.", date: "2026-11-22", blocks: [{ type: "paragraph", text: "치료 후에는 마취가 풀린 다음 식사하세요." }] };
  const actions: string[] = [];
  await page.route(`**/api/admin/blog-posts/${post.slug}`, async (route) => {
    if (route.request().method() === "PUT") {
      expect(route.request().postDataJSON().published).toBe(false);
      actions.push("save");
      return route.fulfill({ json: { data: { slug: post.slug } } });
    }
    return route.fulfill({ json: { data: draft } });
  });
  await page.route("**/api/admin/publication-review", async (route) => {
    if (route.request().method() === "POST") {
      expect(route.request().postDataJSON()).toEqual({ slug: post.slug });
      actions.push("review");
      return route.fulfill({ json: { data: { slug: post.slug } } });
    }
    return route.fulfill({ json: { data: { drafts: [draft], revisions: [] } } });
  });
  await page.goto(`/staff/posts/${post.slug}`);
  await expect(page.getByRole("button", { name: "저장 후 발행", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "저장 후 검토 요청", exact: true }).click();
  await expect(page).toHaveURL("/staff/posts", { timeout: 15_000 });
  expect(actions).toEqual(["save", "review"]);
});

test("모바일에서 시스템 상태 직접 진입 시 환경변수 상태를 포함해 단일 화면을 표시한다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await setup(page);
  await page.route("**/api/dev/**", route => route.fulfill({ status: 503, json: { message: "메뉴 검증용 조회 차단" } }));
  await page.goto("/admin/system/overview");
  const menu = page.getByRole("navigation", { name: "관리자 메뉴", exact: true });
  const healthBtn = menu.getByRole("button", { name: "점검", exact: true });
  await expect(healthBtn).toHaveAttribute("aria-current", "location");
  await healthBtn.click();
  const healthList = menu.getByRole("list", { name: "점검", exact: true });
  const systemStatus = healthList.getByRole("link", { name: "시스템", exact: true });
  await expect(systemStatus).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { name: "환경변수 상태", level: 2 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "SNS 링크 상태" })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("모바일은 메뉴를 압축하고 검색과 목록을 차트보다 먼저 제공한다", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await setup(page);
  await page.goto("/admin/content/posts");
  const filters = page.getByRole("searchbox", { name: "제목 검색", exact: true });
  await expect(filters).toBeVisible();
  const filterY = await filters.evaluate(node => node.getBoundingClientRect().top + window.scrollY);
  expect(filterY).toBeLessThan(1000);
  const distribution = page.getByText("카테고리별 분포 보기", { exact: true });
  expect(await distribution.evaluate(node => node.getBoundingClientRect().top + window.scrollY)).toBeGreaterThan(filterY);
  const menu = page.getByRole("navigation", { name: "관리자 메뉴", exact: true });
  expect(await menu.evaluate(node => node.getBoundingClientRect().height)).toBeLessThan(70);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath("mobile-posts.png") });
  const active = menu.getByRole("button", { name: "콘텐츠", exact: true });
  expect(await active.evaluate(node => parseFloat(getComputedStyle(node).fontSize))).toBeGreaterThanOrEqual(14);
  const ratio = await active.evaluate(node => {
    const style = getComputedStyle(node), canvas = document.createElement("canvas"); canvas.width = canvas.height = 1;
    const ctx = canvas.getContext("2d")!;
    const luminance = (color: string) => { ctx.fillStyle = color; ctx.fillRect(0, 0, 1, 1); const values = Array.from(ctx.getImageData(0, 0, 1, 1).data).slice(0, 3).map(n => { n /= 255; return n <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4; }); return values[0] * .2126 + values[1] * .7152 + values[2] * .0722; };
    const fg = luminance(style.color), bg = luminance(style.backgroundColor); return (Math.max(fg, bg) + .05) / (Math.min(fg, bg) + .05);
  });
  expect(ratio).toBeGreaterThanOrEqual(4.5);
});

test("사이트맵 점검 탭에서 정합성·색인·IndexNow 상태를 조회하고 캐시 갱신과 수동 제출을 실행한다", async ({ page }) => {
  await setup(page);
  let revalidateBody: unknown = null;
  const submitBodies: unknown[] = [];
  const sitemapData = {
    checkedAt: "2026-12-06T00:00:00.000Z",
    sitemapUrl: "https://www.born2smile.co.kr/sitemap.xml",
    liveFetch: {
      ok: true,
      httpStatus: 200,
      fetchedAt: "2026-12-06T00:00:00.000Z",
      responseDate: "Sat, 05 Dec 2026 23:00:00 GMT",
      cacheState: "HIT",
      error: null,
    },
    sync: {
      status: "mismatch",
      liveCount: 2,
      expectedCount: 3,
      missingCount: 1,
      extraCount: 0,
      latestLastModified: "2026-11-23T00:00:00.000Z",
    },
    typeCounts: {
      core: 1,
      treatment: 1,
      "blog-hub": 0,
      "blog-post": 1,
      research: 0,
      other: 0,
    },
    gscSitemap: {
      status: "healthy",
      path: "https://www.born2smile.co.kr/sitemap.xml",
      isPending: false,
      lastSubmitted: "2026-10-01T00:00:00.000Z",
      lastDownloaded: "2026-12-05T00:00:00.000Z",
      warnings: 0,
      errors: 0,
      submittedUrlCount: 2,
      checkedAt: "2026-12-06T00:00:00.000Z",
    },
    indexingSummary: {
      available: true,
      indexed: 1,
      attention: 1,
      unchecked: 0,
      failed: 0,
    },
    indexNowSummary: {
      storageReady: true,
      latest: {
        status: "failed",
        source: "scheduled",
        url_count: 2,
        http_status: 429,
        started_at: "2026-12-05T15:05:00.000Z",
        ran_at: "2026-12-05T15:05:01.000Z",
      },
      latestAccepted: {
        status: "accepted",
        source: "post_publish",
        url_count: 3,
        http_status: 200,
        started_at: "2026-11-20T01:00:00.000Z",
        ran_at: "2026-11-20T01:00:01.000Z",
      },
      needsSubmissionCount: 1,
      unrecordedCount: 1,
      submittableUrls: [
        "https://www.born2smile.co.kr/treatments/implant",
        "https://www.born2smile.co.kr/blog/implant/care",
      ],
    },
    robots: {
      sitemapUrl: "https://www.born2smile.co.kr/sitemap.xml",
      disallow: ["/admin", "/staff", "/api/", "/review"],
    },
    items: [
      {
        url: "https://www.born2smile.co.kr",
        path: "/",
        title: "홈",
        type: "core",
        syncState: "matched",
        lastModified: null,
        changeFrequency: "weekly",
        priority: 1,
        slug: null,
        updatedAt: null,
        indexing: {
          status: "indexed",
          canonicalMismatch: false,
          lastCrawlTime: "2026-12-01T00:00:00.000Z",
          inspectedAt: "2026-12-02T00:00:00.000Z",
          inspectionResultLink: null,
          coverageState: "Submitted and indexed",
          error: null,
        },
        indexNow: {
          state: "accepted",
          lastAcceptedAt: "2026-11-20T01:00:01.000Z",
          source: "site_config_update",
        },
      },
      {
        url: "https://www.born2smile.co.kr/treatments/implant",
        path: "/treatments/implant",
        title: "임플란트",
        type: "treatment",
        syncState: "matched",
        lastModified: null,
        changeFrequency: "monthly",
        priority: 0.7,
        slug: null,
        updatedAt: null,
        indexing: null,
        indexNow: {
          state: "unrecorded",
          lastAcceptedAt: null,
          source: null,
        },
      },
      {
        url: "https://www.born2smile.co.kr/blog/implant/care",
        path: "/blog/implant/care",
        title: "임플란트 사후관리",
        type: "blog-post",
        syncState: "missing",
        lastModified: null,
        changeFrequency: null,
        priority: null,
        slug: "care",
        updatedAt: "2026-11-24T01:00:00.000Z",
        indexing: {
          status: "unknown",
          canonicalMismatch: false,
          lastCrawlTime: null,
          inspectedAt: "2026-12-02T00:00:00.000Z",
          inspectionResultLink: null,
          coverageState: "URL is unknown to Google",
          error: null,
        },
        indexNow: {
          state: "needs_submission",
          lastAcceptedAt: null,
          source: null,
        },
      },
    ],
  };

  let revalidated = false;
  await page.route("**/api/admin/sitemap-status**", (route) => {
    const reqUrl = new URL(route.request().url());
    if (reqUrl.searchParams.get("view") === "health") {
      return route.fulfill({
        json: {
          data: {
            alert: !revalidated,
            status: revalidated ? "healthy" : "mismatch",
            missingCount: revalidated ? 0 : 1,
            extraCount: 0,
            checkedAt: "2026-12-06T00:05:00.000Z",
          },
        },
      });
    }
    const responseData = revalidated
      ? {
          ...sitemapData,
          sync: { ...sitemapData.sync, status: "healthy", liveCount: 5, expectedCount: 5, missingCount: 0, extraCount: 0 },
          items: sitemapData.items.map((item) => ({ ...item, syncState: "matched" })),
        }
      : sitemapData;
    return route.fulfill({ json: { data: responseData } });
  });
  await page.route("**/api/admin/revalidate", async (route) => {
    revalidateBody = route.request().postDataJSON();
    revalidated = true;
    await route.fulfill({ json: { data: { revalidated: true, target: "sitemap", timestamp: "2026-12-06T00:05:00.000Z" } } });
  });
  await page.route("**/api/admin/indexnow-submit", async (route) => {
    const body = route.request().postDataJSON() as { mode: string; urls?: string[] };
    submitBodies.push(body);
    const submittedUrls = body.mode === "urls"
      ? (body.urls ?? [])
      : body.mode === "missing"
        ? ["https://www.born2smile.co.kr/treatments/implant"]
        : [
            "https://www.born2smile.co.kr",
            "https://www.born2smile.co.kr/treatments/implant",
            "https://www.born2smile.co.kr/blog/implant/care",
          ];
    await route.fulfill({
      json: {
        data: {
          run: {
            status: "accepted",
            source: "manual",
            url_count: submittedUrls.length,
            http_status: 200,
            started_at: "2026-12-06T03:30:00.000Z",
            ran_at: "2026-12-06T03:30:01.000Z",
          },
          submittedUrls,
          message: `IndexNow에 URL ${submittedUrls.length}개를 접수했습니다.`,
        },
      },
    });
  });

  await page.goto("/admin/system/indexing");
  const navigation = page.getByRole("navigation", { name: "사이트맵·색인 세부 화면", exact: true });
  await expect(navigation.getByRole("link")).toHaveText(["사이트맵", "색인"]);
  await navigation.getByRole("link", { name: "사이트맵", exact: true }).click();
  await expect(page).toHaveURL("/admin/system/sitemap");
  await expect(page.getByRole("navigation", { name: "관리자 메뉴", exact: true }).getByRole("link", { name: "사이트맵·색인", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { name: "사이트맵 점검", level: 1 })).toBeVisible();
  await expect(page.getByText("최근 실행: 제출 실패 (HTTP 429)")).toBeVisible();
  await expect(page.getByRole("list", { name: "사이트맵 구조 트리" })).toBeVisible();
  await expect(page.getByText("사이트맵에 누락된 URL · 1개")).toBeVisible();
  // /admin/system/sitemap에서는 상단 공통 배너가 숨겨지고 경고 카드 안에 캐시 갱신 버튼이 표시된다
  await expect(page.getByRole("alert").filter({ hasText: "사이트맵 불일치 감지" })).toHaveCount(0);

  await page.getByRole("button", { name: "사이트맵 캐시 갱신" }).click();
  await expect(page.getByText("사이트맵 캐시를 갱신해 정상 일치를 확인했습니다.")).toBeVisible();
  expect(revalidateBody).toEqual({ target: "sitemap" });
  // 정상 일치 후에는 경고 카드와 사이트맵 캐시 갱신 버튼이 숨겨진다
  await expect(page.getByRole("button", { name: "사이트맵 캐시 갱신" })).toHaveCount(0);

  // 최상위 루트(진료 안내)에는 하위 일괄 제출 버튼이 없고, 하위 카테고리(임플란트)에만 표시된다
  await expect(page.getByRole("button", { name: "하위 1개 제출", exact: true })).toHaveCount(1);
  await Promise.all([
    page.waitForResponse((response) => response.url().includes("/api/admin/indexnow-submit")),
    page.getByRole("button", { name: "하위 1개 제출", exact: true }).click(),
  ]);
  expect(submitBodies[0]).toEqual({
    mode: "urls",
    urls: ["https://www.born2smile.co.kr/blog/implant/care"],
  });
  await expect(page.getByRole("button", { name: "하위 1개 제출", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "미제출 URL IndexNow 제출 (1개)" })).toBeVisible();

  await page.getByRole("button", { name: "진료 안내 펼치기" }).click();
  await expect(page.getByRole("link", { name: /임플란트/ })).toBeVisible();

  await page.getByRole("button", { name: /^IndexNow 미제출/ }).click();
  await expect(page.getByText("1개 URL 표시")).toBeVisible();

  await page.getByRole("button", { name: "미제출 URL IndexNow 제출 (1개)" }).click();
  await expect(page.getByText("IndexNow에 URL 1개를 접수했습니다.")).toBeVisible();
  expect(submitBodies[1]).toEqual({ mode: "missing" });
  await expect(page.getByText("0개 URL 표시")).toBeVisible();
  await expect(page.getByRole("button", { name: /^미제출 URL IndexNow 제출/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "전체 재제출" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "다시 확인" })).toHaveCount(0);
});

test("사이트맵 불일치 상단 경고 배너는 타 화면에서 노출되고 캐시 갱신 후 결과에 따라 분기한다", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await setup(page);

  let resolvedAfterRefresh = true;
  let healthRequests = 0;
  let refreshRequests = 0;
  let revalidateCalls = 0;

  await page.route("**/api/admin/sitemap-status**", (route) => {
    const reqUrl = new URL(route.request().url());
    if (reqUrl.searchParams.get("view") === "health") {
      healthRequests += 1;
      const isRefresh = reqUrl.searchParams.get("refresh") === "1";
      if (isRefresh) refreshRequests += 1;
      const resolved = isRefresh && resolvedAfterRefresh;
      return route.fulfill({
        json: {
          data: {
            alert: !resolved,
            status: resolved ? "healthy" : "mismatch",
            missingCount: resolved ? 0 : 2,
            extraCount: resolved ? 0 : 1,
            checkedAt: "2026-12-06T08:00:00.000Z",
          },
        },
      });
    }
    return route.fallback();
  });

  await page.route("**/api/admin/revalidate", (route) => {
    revalidateCalls += 1;
    return route.fulfill({ json: { data: { revalidated: true, target: "sitemap", timestamp: "2026-12-06T08:00:01.000Z" } } });
  });

  // 1) 타 화면에서 배너 노출 + 375px 모바일 터치 영역/줄바꿈 확인
  await page.goto("/admin/system/indexing");
  const alertBanner = page.getByRole("alert").filter({ hasText: "사이트맵 불일치 감지 (누락 2 · 초과 1)" });
  await expect(alertBanner).toBeVisible();

  const revalidateBtn = alertBanner.getByRole("button", { name: "사이트맵 캐시 갱신" });
  const inspectLink = alertBanner.getByRole("link", { name: "사이트맵 점검 →" });
  await expect(inspectLink).toHaveAttribute("href", "/admin/system/sitemap");
  const btnBox = await revalidateBtn.boundingBox();
  const linkBox = await inspectLink.boundingBox();
  expect(btnBox!.height).toBeGreaterThanOrEqual(44);
  expect(linkBox!.height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  // 2) 캐시 갱신 → 재확인 alert: false → 초록색 완료 배너 노출 및 닫기 동작
  await revalidateBtn.click();
  const doneBanner = page.getByRole("status").filter({ hasText: "사이트맵 캐시를 갱신해 정상 일치를 확인했습니다." });
  await expect(doneBanner).toBeVisible();
  await expect(alertBanner).toHaveCount(0);
  expect(revalidateCalls).toBe(1);
  expect(refreshRequests).toBe(1);

  await doneBanner.getByRole("button", { name: "완료 안내 닫기" }).click();
  await expect(doneBanner).toHaveCount(0);

  // 3) 데스크톱(1280px)에서 재확인 후에도 alert: true 유지 시 완료 배너 미표시 + 지속 불일치 안내 + 무한 요청 없음
  resolvedAfterRefresh = false;
  healthRequests = 0;
  refreshRequests = 0;
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/admin/system/overview");
  await expect(alertBanner).toBeVisible();
  await alertBanner.getByRole("button", { name: "사이트맵 캐시 갱신" }).click();
  await expect(alertBanner.getByText("캐시를 갱신했지만 아직 불일치가 남아 있습니다. 잠시 후 다시 확인하거나 사이트맵 점검에서 확인해 주세요.")).toBeVisible();
  await expect(doneBanner).toHaveCount(0);
  expect(healthRequests).toBe(2);
  expect(refreshRequests).toBe(1);

  // 4) /admin/system/sitemap으로 이동하면 상단 공통 배너는 숨겨진다
  await alertBanner.getByRole("link", { name: "사이트맵 점검 →" }).click();
  await expect(page).toHaveURL("/admin/system/sitemap");
  await expect(page.getByRole("alert").filter({ hasText: "사이트맵 불일치 감지" })).toHaveCount(0);
});

test("미발견 URL에서 해당 Search Console 검사 화면을 연다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await setup(page);
  const [item] = indexing.items;
  const link = "https://search.google.com/search-console/inspect?resource_id=sc-domain%3Aborn2smile.co.kr&id=test-inspection";
  await page.route("**/api/admin/indexing-status", route => route.fulfill({
    json: { data: { ...indexing, items: [{ ...item, status: "unknown" }] } },
  }));
  let requestedUrl: string | null = null;
  await page.route("**/api/admin/indexing-status?inspect=*", route => {
    requestedUrl = new URL(route.request().url()).searchParams.get("inspect");
    return route.fulfill({ json: { data: { link } } });
  });
  await page.context().route(link, route => route.fulfill({ body: "Search Console" }));

  await page.goto("/admin/system/indexing");
  await expect(page.getByRole("heading", { name: "색인 요청 필요 · 미발견 1개" })).toBeVisible();
  await expect(page.getByRole("heading", { name: /결과 기다리기/ })).toHaveCount(0);
  const inspect = page.getByRole("button", { name: "검사요청", exact: true });
  const urlLink = page.getByRole("link", { name: `${item.path} (새 창)`, exact: true });
  await expect(inspect).toBeVisible();
  const buttonBox = await inspect.boundingBox();
  const linkBox = await urlLink.boundingBox();
  const timeBox = await page.getByRole("list", { name: "색인 URL 요약" }).locator("time").boundingBox();
  expect(buttonBox!.x).toBeGreaterThanOrEqual(linkBox!.x + linkBox!.width);
  expect(buttonBox!.x).toBeGreaterThanOrEqual(timeBox!.x + timeBox!.width);
  const [inspectionTab] = await Promise.all([page.context().waitForEvent("page"), inspect.click()]);
  await expect(inspectionTab).toHaveURL(link);
  await expect(page).toHaveURL(/\/admin\/system\/indexing$/);
  expect(requestedUrl).toBe(item.url);
});

test("미발견 URL에 저장된 검사 링크는 바로 연다", async ({ page }) => {
  await setup(page);
  const [item] = indexing.items;
  const link = "https://search.google.com/search-console/inspect?resource_id=sc-domain%3Aborn2smile.co.kr&id=saved-inspection";
  await page.route("**/api/admin/indexing-status", route => route.fulfill({
    json: { data: { ...indexing, items: [{ ...item, status: "unknown", inspectionResultLink: link }] } },
  }));
  await page.context().route(link, route => route.fulfill({ body: "Search Console" }));
  await page.goto("/admin/system/indexing");
  const [inspectionTab] = await Promise.all([
    page.context().waitForEvent("page"),
    page.getByRole("link", { name: "검사요청", exact: true }).click(),
  ]);
  await expect(inspectionTab).toHaveURL(link);
  await expect(page).toHaveURL(/\/admin\/system\/indexing$/);
});

test("모바일 색인은 상태별로 묶고 네 카드로 필터링한다", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await setup(page);
  const [discovered] = indexing.items;
  const additionalItems = [
    { status: "indexed", path: "/indexed", coverageState: "Indexed", error: null },
    { status: "unchecked", path: "/unchecked", coverageState: null, error: null },
    { status: "indexed", path: "/failed", coverageState: "Indexed", error: "검사 오류" },
  ].map((item) => ({ ...discovered, ...item, url: `https://www.born2smile.co.kr${item.path}` }));
  await page.route("**/api/admin/indexing-status", route => route.fulfill({
    json: { data: { ...indexing, items: [discovered, ...additionalItems] } },
  }));
  await page.goto("/admin/system/indexing");
  const filters = page.getByRole("group", { name: "색인 상태 필터" });
  const indexed = page.getByRole("region", { name: "색인됨 · 1개" });
  const attention = page.getByRole("region", { name: "확인 필요 · 1개" });
  const waiting = page.getByRole("region", { name: "검사 대기 · 1개" });
  const failed = page.getByRole("region", { name: "검사 실패 · 1개" });
  await expect(page.getByText("관리 대상 URL 4개", { exact: true })).toBeVisible();
  await expect(filters.getByRole("button")).toHaveCount(4);
  for (const label of ["색인됨", "확인 필요", "검사 대기", "검사 실패"]) {
    await expect(filters.getByRole("button", { name: new RegExp(`^${label}`) })).toContainText("1개");
  }
  const indexedSummary = page.locator("summary").filter({ hasText: "색인됨 · 1개" });
  const indexedLink = page.getByRole("link", { name: /^\/indexed/ });
  await expect(indexedSummary).toBeVisible();
  await expect(indexedLink).toBeHidden();
  await indexedSummary.click();
  await expect(indexedLink).toBeVisible();
  await indexedSummary.click();
  await expect(waiting).toBeVisible();
  await expect(failed.getByText("검사 오류")).toBeVisible();
  const cards = attention.getByRole("list", { name: "색인 URL 요약" });
  await expect(cards).toBeVisible();
  await expect(cards.getByText(/^검사 시각/)).toBeVisible();
  await expect(cards.locator("time")).toHaveAttribute("datetime", indexing.items[0].inspectedAt);
  await expect(page.getByRole("heading", { name: "결과 기다리기 · 1개" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "발견됨 · 1개" })).toBeVisible();
  await expect(cards.getByText("Discovered - currently not indexed", { exact: true })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await cards.screenshot({ path: testInfo.outputPath("mobile-indexing.png") });
  const failureFilter = filters.getByRole("button", { name: /^검사 실패/ });
  await failureFilter.click();
  await expect(failureFilter).toHaveAttribute("aria-pressed", "true");
  await expect(attention).toHaveCount(0);
  await expect(failed).toBeVisible();
  await failureFilter.click();
  await expect(attention).toBeVisible();
  await filters.getByRole("button", { name: /^색인됨/ }).click();
  await expect(indexed.getByRole("link", { name: /^\/indexed/ })).toBeVisible();
  await expect(indexed.getByText("Indexed", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "필터 해제" }).click();
  await expect(attention).toBeVisible();
  const search = page.getByRole("searchbox", { name: "URL 검색" });
  await search.fill("/indexed");
  await expect(indexedLink).toBeVisible();
  await search.fill("no-matching-url");
  await page.getByRole("button", { name: "전체 URL 보기", exact: true }).click();
  await expect(attention.getByRole("heading", { name: "발견됨 · 1개" })).toBeVisible();
});

test("공유 성과는 퍼센트 대신 공유당 유입 횟수와 이벤트 정의를 표시한다", async ({ page }) => {
  await setup(page);
  await page.goto("/admin/operations/blog/sharing");
  await expect(page.getByText("2.2회", { exact: true })).toBeVisible();
  await expect(page.getByText("공유 1회당 유입", { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/방문자 수나 전환율이 아니며/)).toBeHidden();
  await page.getByText("공유 지표 정의", { exact: true }).click();
  await expect(page.getByText(/방문자 수나 전환율이 아니며/)).toBeVisible();
  await expect(page.getByText("220%", { exact: true })).toHaveCount(0);
});

test("계측 이상은 접지 않고 표시한다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await setup(page);
  await page.route("**/api/admin/posthog/health", route => route.fulfill({ json: { data: { summary: { healthy: false, events24h: 0, ctaEvents24h: 0, lastEventAt: null } } } }));
  await page.goto("/admin/operations/conversion");
  await expect(page.getByText("이벤트 없음", { exact: true })).toBeVisible();
  await expect(page.getByText("24시간 이벤트", { exact: true })).toBeVisible();
});

for (const width of [1280, 1440, 2560]) {
  test(`${width}px 데스크톱은 메뉴와 포스트 작업 영역을 압축하고 조회 도구를 모은다`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await setup(page);
    await page.goto("/admin/content/posts");
    const headerBar = await page.locator("[data-workspace-header-bar]").boundingBox();
    const headerLogo = await page.locator("header[data-workspace-header]").getByRole("link", { name: /서울본치과/ }).boundingBox();
    const sidebarNav = page.getByRole("navigation", { name: "관리자 메뉴", exact: true });
    const sidebar = await sidebarNav.boundingBox();
    const sidebarHome = await sidebarNav.getByRole("link", { name: "홈", exact: true }).boundingBox();
    const heading = await page.getByRole("heading", { name: "포스트 목록", exact: true }).boundingBox();
    expect(headerBar!.width).toBe(width);
    expect(headerBar!.height).toBe(72);
    await expect(page.locator("[data-workspace-scroll]")).toHaveCSS(
      "scrollbar-gutter",
      width >= 1360 ? "stable both-edges" : "stable",
    );
    expect(headerBar!.y + headerBar!.height).toBeLessThanOrEqual(sidebar!.y);
    expect(sidebar!.x + sidebar!.width).toBeLessThanOrEqual(heading!.x);
    expect(heading!.x - (sidebar!.x + sidebar!.width)).toBeLessThanOrEqual(64);
    expect(Math.abs(headerLogo!.x - sidebarHome!.x)).toBeLessThanOrEqual(2);
    if (width >= 2560) {
      expect(sidebar!.x).toBeGreaterThan(600);
    }
    expect(heading!.y).toBeLessThan(600);
    await expect(page.getByRole("button", { name: "새 글 작성", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "캐시 갱신", exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "블로그 캐시 갱신", exact: true })).toHaveCount(0);
    const switcher = await page.getByRole("navigation", { name: "업무 화면 전환", exact: true }).boundingBox();
    const postTools = page.getByRole("navigation", { name: "포스트 세부 화면", exact: true });
    await expect(postTools).toBeVisible();
    const toolsBox = (await postTools.boundingBox())!;
    expect(toolsBox.x).toBeGreaterThanOrEqual(sidebar!.x + sidebar!.width);
    expect(Math.abs(switcher!.x - toolsBox.x)).toBeLessThanOrEqual(2);
    await expect(postTools).toHaveCSS("grid-template-columns", /^\S+ \S+ \S+$/);
    await postTools.getByRole("link", { name: "목록", exact: true }).focus();
    await page.keyboard.press("Tab");
    await expect(postTools.getByRole("link", { name: "발행 일정", exact: true })).toBeFocused();
    await page.goto("/admin/content/tasks");
    await expect(page.getByRole("navigation", { name: "작업함 세부 화면" })).toHaveCount(0);
    await page.goto("/admin/operations/search");
    const toolbar = page.getByRole("region", { name: "리포트 조회 도구", exact: true });
    const source = await toolbar.getByRole("link", { name: "Google Search Console" }).boundingBox();
    const period = await toolbar.getByRole("button", { name: "30일 기간 선택" }).boundingBox();
    expect(Math.abs(source!.y - period!.y)).toBeLessThan(100);
    expect((await toolbar.boundingBox())!.height).toBeLessThan(180);
    await toolbar.getByText("집계·해석 기준", { exact: true }).click();
    await expect(page.getByText(/CTR의 %p/)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    expect(await page.locator("[data-workspace-scroll]").evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  });
}

test("1024px 사이드바 환경에서 주요 관리자 화면이 가로 넘침 없이 표시된다", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 900 });
  await setup(page);
  await page.route("**/api/admin/site-config/schedule", route => route.fulfill({ json: { data: { publishDays: [1, 3, 5] } } }));
  for (const path of [
    "/admin/operations/search",
    "/admin/content/posts",
    "/admin/content/schedule",
    "/admin/content/tasks",
    "/admin/system/overview",
  ]) {
    await page.goto(path);
    await expect(page.getByRole("navigation", { name: "관리자 메뉴", exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), path).toBe(true);
    expect(await page.locator("[data-workspace-scroll]").evaluate((el) => el.scrollWidth <= el.clientWidth), path).toBe(true);
  }
});


for (const workspace of ["admin", "staff"] as const) {
  test(`${workspace} 로그아웃 실패 후 재시도`, async ({ page }) => {
    await setup(page);
    await page.route("**/api/admin-presence", route => route.fulfill({ status: 204 }));
    let attempts = 0;
    await page.route(/\/auth\/v1\/logout(?:\?|$)/, route => {
      attempts++;
      return attempts === 1
        ? route.fulfill({ status: 400, json: { code: "unexpected_failure", message: "Test logout failure" } })
        : route.fulfill({ status: 204 });
    });
    await page.route(`**/${workspace}/login`, route => route.fulfill({ body: "Login" }));
    await page.goto(workspace === "admin" ? "/admin/operations/overview" : "/staff");
    const logout = page.getByRole("button", { name: "로그아웃", exact: true });
    await logout.click();
    const alert = page.getByRole("alert").filter({ hasText: "로그아웃하지 못했습니다. 다시 시도해 주세요." });
    await expect(alert).toBeVisible();
    if (workspace === "admin") {
      const alertBox = await alert.boundingBox();
      const sidebarBox = await page.getByRole("navigation", { name: "관리자 메뉴", exact: true }).boundingBox();
      expect(alertBox!.y + alertBox!.height).toBeLessThanOrEqual(sidebarBox!.y);
    }
    await expect(page).not.toHaveURL(`/${workspace}/login`);
    await logout.click();
    await expect(page).toHaveURL(`/${workspace}/login`);
    expect(attempts).toBe(2);
  });
}

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { BASE_URL } from "../lib/constants";
import { parseSitemapEntries } from "../lib/gsc-index-sitemap";
import {
  extractBlogPostSlugsFromUrls,
  extractIndexNowPaths,
  resolveUrlIndexNowState,
  shouldSkipAutomaticIndexNow,
  type IndexNowRun,
} from "../lib/indexnow";
import {
  buildSitemapStatusData,
  classifySitemapUrlType,
  getSitemapSyncHealth,
  resolveStaticSitemapTitle,
  type ExpectedSitemapRecord,
  type SitemapStatusItem,
} from "../lib/admin-sitemap-status";
import {
  invalidateSitemapSyncHealthCache,
  resetSitemapSyncHealthCacheForTest,
  SITEMAP_SYNC_HEALTH_CACHE_TTL_MS,
} from "../lib/sitemap-sync-cache";
import {
  applyIndexNowSubmissionToSitemapData,
  buildSitemapTree,
  collectExpandableNodeIds,
  filterSitemapTree,
  getNodeIndexNowSubmitUrls,
} from "../lib/sitemap-tree";

describe("parseSitemapEntries", () => {
  const root = '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">';

  test("loc, lastmod, changefreq, priority를 파싱하고 중복 URL은 제거한다", () => {
    const xml = `${root}
      <url>
        <loc>${BASE_URL}/blog/implant/care</loc>
        <lastmod>2026-11-23T00:00:00.000Z</lastmod>
        <changefreq>monthly</changefreq>
        <priority>0.6</priority>
      </url>
      <url>
        <loc>${BASE_URL}</loc>
        <changefreq>weekly</changefreq>
        <priority>1</priority>
      </url>
      <url>
        <loc>${BASE_URL}/blog/implant/care</loc>
      </url>
    </urlset>`;

    const entries = parseSitemapEntries(xml);
    assert.equal(entries.length, 2);
    assert.deepEqual(entries[0], {
      url: BASE_URL,
      path: "/",
      lastModified: null,
      changeFrequency: "weekly",
      priority: 1,
    });
    assert.deepEqual(entries[1], {
      url: `${BASE_URL}/blog/implant/care`,
      path: "/blog/implant/care",
      lastModified: "2026-11-23T00:00:00.000Z",
      changeFrequency: "monthly",
      priority: 0.6,
    });
  });
});

describe("IndexNow URL path helpers & resolution", () => {
  test("개발 환경에서는 자동 제출만 차단하고 수동 제출은 허용한다", () => {
    assert.equal(shouldSkipAutomaticIndexNow("post_publish", "development"), true);
    assert.equal(shouldSkipAutomaticIndexNow("post_update", "development"), true);
    assert.equal(shouldSkipAutomaticIndexNow("revision_apply", "development"), true);
    assert.equal(shouldSkipAutomaticIndexNow("research_update", "development"), true);
    assert.equal(shouldSkipAutomaticIndexNow("site_config_update", "development"), true);
    assert.equal(shouldSkipAutomaticIndexNow("scheduled", "development"), true);
    assert.equal(shouldSkipAutomaticIndexNow("manual", "development"), false);

    assert.equal(shouldSkipAutomaticIndexNow("post_publish", "production"), false);
    assert.equal(shouldSkipAutomaticIndexNow("manual", "production"), false);
  });

  test("공개 페이지 경로와 블로그 슬러그를 정확히 추출하고 sitemap.xml·외부 도메인은 제외한다", () => {
    const urls = [
      BASE_URL,
      `${BASE_URL}/about/`,
      `${BASE_URL}/treatments/implant`,
      `${BASE_URL}/blog/implant/care-guide`,
      `${BASE_URL}/blog/implant`,
      `${BASE_URL}/research/implant-survival`,
      `${BASE_URL}/sitemap.xml`,
      "https://example.com/blog/implant/external",
    ];

    assert.deepEqual(extractIndexNowPaths(urls), [
      "/",
      "/about",
      "/blog/implant",
      "/blog/implant/care-guide",
      "/research/implant-survival",
      "/treatments/implant",
    ]);
    assert.deepEqual(extractBlogPostSlugsFromUrls(urls), ["care-guide"]);
  });

  test("블로그·연구는 updatedAt 기준으로 신선도를 판정하고 정적 페이지는 기록 유무로 구분한다", () => {
    const olderRun: IndexNowRun = {
      status: "accepted",
      source: "post_publish",
      url_count: 3,
      http_status: 200,
      started_at: "2026-11-20T01:00:00.000Z",
      ran_at: "2026-11-20T01:00:01.000Z",
    };
    const newerRun: IndexNowRun = {
      status: "accepted",
      source: "manual",
      url_count: 1,
      http_status: 200,
      started_at: "2026-11-25T02:00:00.000Z",
      ran_at: "2026-11-25T02:00:02.000Z",
    };

    const byPath = new Map<string, IndexNowRun>([
      ["/about", olderRun],
      ["/blog/implant/post-a", newerRun],
    ]);
    const byPostSlug = new Map<string, IndexNowRun>([
      ["post-a", olderRun],
      ["post-b", olderRun],
    ]);

    // url:<path> 기록이 post:<slug> 기록보다 최신이면 최신 기록을 채택한다
    assert.deepEqual(
      resolveUrlIndexNowState({
        storageReady: true,
        path: "/blog/implant/post-a",
        postSlug: "post-a",
        updatedAt: "2026-11-23T00:00:00.000Z",
        tracksFreshness: true,
        byPath,
        byPostSlug,
      }),
      { state: "accepted", lastAcceptedAt: newerRun.ran_at, source: "manual" },
    );

    // 수정 시각이 마지막 접수 시각보다 이후면 제출 필요로 판정한다
    assert.deepEqual(
      resolveUrlIndexNowState({
        storageReady: true,
        path: "/blog/implant/post-b",
        postSlug: "post-b",
        updatedAt: "2026-11-23T00:00:00.000Z",
        tracksFreshness: true,
        byPath,
        byPostSlug,
      }),
      { state: "needs_submission", lastAcceptedAt: olderRun.ran_at, source: "post_publish" },
    );

    // 정적 페이지는 기록이 없으면 unrecorded, 있으면 accepted로 판정한다
    assert.deepEqual(
      resolveUrlIndexNowState({
        storageReady: true,
        path: "/treatments/implant",
        postSlug: null,
        updatedAt: null,
        tracksFreshness: false,
        byPath,
        byPostSlug,
      }),
      { state: "unrecorded", lastAcceptedAt: null, source: null },
    );
    assert.deepEqual(
      resolveUrlIndexNowState({
        storageReady: true,
        path: "/about",
        postSlug: null,
        updatedAt: null,
        tracksFreshness: false,
        byPath,
        byPostSlug,
      }),
      { state: "accepted", lastAcceptedAt: olderRun.ran_at, source: "post_publish" },
    );
  });
});

describe("buildSitemapStatusData", () => {
  test("경로 유형을 분류한다", () => {
    assert.equal(classifySitemapUrlType("/"), "core");
    assert.equal(classifySitemapUrlType("/about"), "core");
    assert.equal(classifySitemapUrlType("/treatments/implant"), "treatment");
    assert.equal(classifySitemapUrlType("/blog"), "blog-hub");
    assert.equal(classifySitemapUrlType("/blog/implant"), "blog-hub");
    assert.equal(classifySitemapUrlType("/blog/implant/care"), "blog-post");
    assert.equal(classifySitemapUrlType("/research"), "research");
    assert.equal(classifySitemapUrlType("/research/study-1"), "research");
    assert.equal(classifySitemapUrlType("/contact"), "other");
  });

  test("라이브 사이트맵·기대 URL·색인 상태·IndexNow 상태를 통합 집계한다", () => {
    const expectedRecords: ExpectedSitemapRecord[] = [
      { url: BASE_URL, path: "/", slug: null, updatedAt: null, tracksFreshness: false },
      {
        url: `${BASE_URL}/blog/implant/care`,
        path: "/blog/implant/care",
        slug: "care",
        updatedAt: "2026-11-24T01:00:00.000Z",
        tracksFreshness: true,
      },
      {
        url: `${BASE_URL}/research/study-1`,
        path: "/research/study-1",
        slug: "study-1",
        updatedAt: "2026-11-22T00:00:00.000Z",
        tracksFreshness: true,
      },
    ];

    const acceptedRun: IndexNowRun = {
      status: "accepted",
      source: "manual",
      url_count: 1,
      http_status: 200,
      started_at: "2026-11-20T00:00:00.000Z",
      ran_at: "2026-11-20T00:00:01.000Z",
    };

    const result = buildSitemapStatusData({
      checkedAt: "2026-12-06T00:00:00.000Z",
      liveFetch: {
        ok: true,
        httpStatus: 200,
        fetchedAt: "2026-12-06T00:00:00.000Z",
        responseDate: "Sat, 05 Dec 2026 23:00:00 GMT",
        cacheState: "HIT",
        error: null,
      },
      liveEntries: [
        { url: BASE_URL, path: "/", lastModified: null, changeFrequency: "weekly", priority: 1 },
        {
          url: `${BASE_URL}/blog/implant/care`,
          path: "/blog/implant/care",
          lastModified: "2026-11-23T00:00:00.000Z",
          changeFrequency: "monthly",
          priority: 0.6,
        },
        {
          url: `${BASE_URL}/blog/implant/stale-extra`,
          path: "/blog/implant/stale-extra",
          lastModified: "2026-11-10T00:00:00.000Z",
          changeFrequency: "monthly",
          priority: 0.6,
        },
      ],
      expectedRecords,
      gscSitemap: {
        status: "healthy",
        path: `${BASE_URL}/sitemap.xml`,
        isPending: false,
        lastSubmitted: "2026-10-01T00:00:00.000Z",
        lastDownloaded: "2026-12-05T00:00:00.000Z",
        warnings: 0,
        errors: 0,
        submittedUrlCount: 3,
        checkedAt: "2026-12-06T00:00:00.000Z",
      },
      indexingAvailable: true,
      indexingByUrl: new Map([
        [BASE_URL, {
          url: BASE_URL,
          path: "/",
          status: "indexed",
          verdict: "PASS",
          coverageState: "Submitted and indexed",
          robotsTxtState: "ALLOWED",
          indexingState: "INDEXING_ALLOWED",
          pageFetchState: "SUCCESSFUL",
          lastCrawlTime: "2026-12-01T00:00:00.000Z",
          userCanonical: BASE_URL,
          googleCanonical: BASE_URL,
          canonicalMismatch: false,
          inspectedAt: "2026-12-02T00:00:00.000Z",
          lastChangedAt: null,
          error: null,
        }],
        [`${BASE_URL}/blog/implant/care`, {
          url: `${BASE_URL}/blog/implant/care`,
          path: "/blog/implant/care",
          status: "unknown",
          verdict: "NEUTRAL",
          coverageState: "URL is unknown to Google",
          robotsTxtState: null,
          indexingState: null,
          pageFetchState: null,
          lastCrawlTime: null,
          userCanonical: null,
          googleCanonical: null,
          canonicalMismatch: false,
          inspectedAt: "2026-12-02T00:00:00.000Z",
          lastChangedAt: null,
          error: null,
        }],
      ]),
      indexNowState: {
        storageReady: true,
        siteLatest: acceptedRun,
        siteLatestAccepted: acceptedRun,
        byPath: new Map([["/", acceptedRun]]),
        byPostSlug: new Map([["care", acceptedRun]]),
      },
      robotsSummary: {
        sitemapUrl: `${BASE_URL}/sitemap.xml`,
        disallow: ["/admin", "/staff", "/api/", "/review"],
      },
    });

    assert.equal(result.sync.status, "mismatch");
    assert.equal(result.sync.missingCount, 1);
    assert.equal(result.sync.extraCount, 1);
    assert.equal(result.sync.latestLastModified, "2026-11-23T00:00:00.000Z");
    assert.equal(result.indexingSummary.indexed, 1);
    assert.equal(result.indexingSummary.attention, 1);
    // extra URL은 제출 대상에서 제외되고, care(수정 후 미제출)와 study-1(미제출)만 포함된다
    assert.deepEqual(result.indexNowSummary.submittableUrls, [
      `${BASE_URL}/blog/implant/care`,
      `${BASE_URL}/research/study-1`,
    ]);
    assert.equal(result.indexNowSummary.needsSubmissionCount, 2);
    assert.equal(result.indexNowSummary.unrecordedCount, 0);
    assert.equal(resolveStaticSitemapTitle("/treatments/implant"), "임플란트");
  });
});

describe("sitemap tree builder", () => {
  const makeItem = (overrides: Partial<SitemapStatusItem> & { path: string }): SitemapStatusItem => ({
    url: overrides.path === "/" ? BASE_URL : `${BASE_URL}${overrides.path}`,
    path: overrides.path,
    title: overrides.title ?? resolveStaticSitemapTitle(overrides.path),
    type: overrides.type ?? classifySitemapUrlType(overrides.path),
    syncState: overrides.syncState ?? "matched",
    lastModified: overrides.lastModified ?? null,
    changeFrequency: null,
    priority: null,
    slug: overrides.slug ?? null,
    updatedAt: null,
    indexing: overrides.indexing ?? {
      status: "indexed",
      canonicalMismatch: false,
      lastCrawlTime: null,
      inspectedAt: null,
      inspectionResultLink: null,
      coverageState: null,
      error: null,
    },
    indexNow: overrides.indexNow ?? {
      state: "accepted",
      lastAcceptedAt: "2026-11-20T01:00:00.000Z",
      source: "manual",
    },
  });

  test("URL 계층에 맞춰 트리를 구성하고 하위 문제 건수를 집계한다", () => {
    const items: SitemapStatusItem[] = [
      makeItem({ path: "/" }),
      makeItem({ path: "/about" }),
      makeItem({ path: "/treatments" }),
      makeItem({
        path: "/treatments/implant",
        indexNow: { state: "unrecorded", lastAcceptedAt: null, source: null },
      }),
      makeItem({ path: "/blog", lastModified: "2026-11-23T00:00:00.000Z" }),
      makeItem({ path: "/blog/implant", lastModified: "2026-11-23T00:00:00.000Z" }),
      makeItem({
        path: "/blog/implant/older-post",
        title: "이전 글",
        lastModified: "2026-11-10T00:00:00.000Z",
      }),
      makeItem({
        path: "/blog/implant/newer-post",
        title: "최신 임플란트 관리",
        lastModified: "2026-11-23T00:00:00.000Z",
        syncState: "missing",
        indexing: {
          status: "unknown",
          canonicalMismatch: false,
          lastCrawlTime: null,
          inspectedAt: null,
          inspectionResultLink: null,
          coverageState: null,
          error: null,
        },
        indexNow: { state: "needs_submission", lastAcceptedAt: null, source: null },
      }),
      makeItem({ path: "/contact" }),
    ];

    const tree = buildSitemapTree(items);
    assert.deepEqual(tree.map((node) => node.id), [
      "node:/",
      "node:/about",
      "node:/treatments",
      "node:/blog",
      "group:other",
    ]);

    const treatments = tree.find((node) => node.id === "node:/treatments")!;
    assert.equal(treatments.stats.descendantCount, 1);
    assert.equal(treatments.stats.indexNowPendingCount, 1);

    const blog = tree.find((node) => node.id === "node:/blog")!;
    assert.equal(blog.children.length, 1);
    const implantCategory = blog.children[0];
    assert.equal(implantCategory.id, "node:/blog/implant");
    assert.equal(implantCategory.children[0].path, "/blog/implant/newer-post");
    assert.equal(implantCategory.children[1].path, "/blog/implant/older-post");
    assert.equal(implantCategory.stats.mismatchCount, 1);
    assert.equal(implantCategory.stats.unindexedCount, 1);
    assert.equal(implantCategory.stats.indexNowPendingCount, 1);

    assert.deepEqual(collectExpandableNodeIds(tree), [
      "node:/treatments",
      "node:/blog",
      "node:/blog/implant",
      "group:other",
    ]);

    const byTitle = filterSitemapTree(tree, "all", "최신 임플란트");
    assert.equal(byTitle.matchedCount, 1);
    assert.deepEqual(byTitle.nodes.map((node) => node.id), ["node:/blog"]);

    const pending = filterSitemapTree(tree, "indexnow_pending", "");
    assert.equal(pending.matchedCount, 2);
    assert.deepEqual(pending.nodes.map((node) => node.id), ["node:/treatments", "node:/blog"]);

    // 최상위 루트(depth 0)는 하위 일괄 제출을 허용하지 않는다
    assert.deepEqual(getNodeIndexNowSubmitUrls(treatments, 0), { urls: [], isBatch: false });
    assert.deepEqual(getNodeIndexNowSubmitUrls(blog, 0), { urls: [], isBatch: false });

    // 하위 카테고리(depth 1)에서는 미제출 하위 페이지를 일괄 제출 대상으로 반환한다
    assert.deepEqual(getNodeIndexNowSubmitUrls(implantCategory, 1), {
      urls: [`${BASE_URL}/blog/implant/newer-post`],
      isBatch: true,
    });

    // 최상위 루트 본인이 미제출이면 본인 URL 1개만 제출한다
    const pendingBlogTree = buildSitemapTree([
      makeItem({
        path: "/blog",
        indexNow: { state: "unrecorded", lastAcceptedAt: null, source: null },
      }),
      makeItem({
        path: "/blog/implant/newer-post",
        title: "최신 임플란트 관리",
        indexNow: { state: "needs_submission", lastAcceptedAt: null, source: null },
      }),
    ]);
    assert.deepEqual(getNodeIndexNowSubmitUrls(pendingBlogTree[0], 0), {
      urls: [`${BASE_URL}/blog`],
      isBatch: false,
    });
  });

  test("수동 IndexNow 접수 응답을 사이트맵 상태에 즉시 반영한다", () => {
    const baseData = buildSitemapStatusData({
      checkedAt: "2026-12-06T00:00:00.000Z",
      liveFetch: {
        ok: true,
        httpStatus: 200,
        fetchedAt: "2026-12-06T00:00:00.000Z",
        responseDate: null,
        cacheState: "HIT",
        error: null,
      },
      liveEntries: [
        { url: BASE_URL, path: "/", lastModified: null, changeFrequency: "weekly", priority: 1 },
        { url: `${BASE_URL}/about`, path: "/about", lastModified: null, changeFrequency: "monthly", priority: 0.8 },
      ],
      expectedRecords: [
        { url: BASE_URL, path: "/", slug: null, updatedAt: null, tracksFreshness: false },
        { url: `${BASE_URL}/about`, path: "/about", slug: null, updatedAt: null, tracksFreshness: false },
      ],
      gscSitemap: {
        status: "healthy",
        path: `${BASE_URL}/sitemap.xml`,
        isPending: false,
        lastSubmitted: null,
        lastDownloaded: null,
        warnings: 0,
        errors: 0,
        submittedUrlCount: 2,
        checkedAt: "2026-12-06T00:00:00.000Z",
      },
      indexingAvailable: false,
      indexingByUrl: new Map(),
      indexNowState: {
        storageReady: true,
        siteLatest: null,
        siteLatestAccepted: null,
        byPath: new Map(),
        byPostSlug: new Map(),
      },
      robotsSummary: { sitemapUrl: `${BASE_URL}/sitemap.xml`, disallow: [] },
    });

    assert.equal(baseData.indexNowSummary.unrecordedCount, 2);
    assert.equal(baseData.indexNowSummary.submittableUrls.length, 2);

    const acceptedRun: IndexNowRun = {
      status: "accepted",
      source: "manual",
      url_count: 1,
      http_status: 200,
      started_at: "2026-12-06T03:00:00.000Z",
      ran_at: "2026-12-06T03:00:01.000Z",
    };

    const updated = applyIndexNowSubmissionToSitemapData(baseData, acceptedRun, [`${BASE_URL}/about`]);
    assert.equal(updated.indexNowSummary.unrecordedCount, 1);
    assert.deepEqual(updated.indexNowSummary.submittableUrls, [BASE_URL]);
    const aboutItem = updated.items.find((item) => item.path === "/about")!;
    assert.equal(aboutItem.indexNow.state, "accepted");
    assert.equal(aboutItem.indexNow.lastAcceptedAt, acceptedRun.ran_at);
  });
});

describe("getSitemapSyncHealth", () => {
  const sampleLive = [
    { url: BASE_URL, path: "/", lastModified: null, changeFrequency: "weekly", priority: 1 },
    { url: `${BASE_URL}/about`, path: "/about", lastModified: null, changeFrequency: "monthly", priority: 0.8 },
  ];
  const sampleExpected: ExpectedSitemapRecord[] = [
    { url: BASE_URL, path: "/", slug: null, updatedAt: null, tracksFreshness: false },
    { url: `${BASE_URL}/about`, path: "/about", slug: null, updatedAt: null, tracksFreshness: false },
  ];

  test("정상 일치, 불일치, 사이트맵 조회 실패, DB 조회 실패를 정확히 판정한다", async () => {
    resetSitemapSyncHealthCacheForTest();
    const healthy = await getSitemapSyncHealth({
      forceRefresh: true,
      fetchLive: async () => ({ entries: sampleLive }),
      fetchExpected: async () => sampleExpected,
      now: () => Date.parse("2026-12-06T08:00:00.000Z"),
    });
    assert.deepEqual(healthy, {
      alert: false,
      status: "healthy",
      missingCount: 0,
      extraCount: 0,
      checkedAt: "2026-12-06T08:00:00.000Z",
    });

    const mismatch = await getSitemapSyncHealth({
      forceRefresh: true,
      fetchLive: async () => ({
        entries: [
          sampleLive[0],
          { url: `${BASE_URL}/legacy`, path: "/legacy", lastModified: null, changeFrequency: null, priority: null },
        ],
      }),
      fetchExpected: async () => [
        ...sampleExpected,
        { url: `${BASE_URL}/faq`, path: "/faq", slug: null, updatedAt: null, tracksFreshness: false },
      ],
      now: () => Date.parse("2026-12-06T08:01:00.000Z"),
    });
    assert.deepEqual(mismatch, {
      alert: true,
      status: "mismatch",
      missingCount: 2,
      extraCount: 1,
      checkedAt: "2026-12-06T08:01:00.000Z",
    });

    const sitemapUnavailable = await getSitemapSyncHealth({
      forceRefresh: true,
      fetchLive: async () => ({ entries: null }),
      fetchExpected: async () => sampleExpected,
      now: () => Date.parse("2026-12-06T08:02:00.000Z"),
    });
    assert.deepEqual(sitemapUnavailable, {
      alert: true,
      status: "sitemap_unavailable",
      missingCount: 0,
      extraCount: 0,
      checkedAt: "2026-12-06T08:02:00.000Z",
    });

    const expectedUnavailable = await getSitemapSyncHealth({
      forceRefresh: true,
      fetchLive: async () => ({ entries: sampleLive }),
      fetchExpected: async () => { throw new Error("db timeout"); },
      now: () => Date.parse("2026-12-06T08:03:00.000Z"),
    });
    assert.deepEqual(expectedUnavailable, {
      alert: false,
      status: "expected_unavailable",
      missingCount: 0,
      extraCount: 0,
      checkedAt: "2026-12-06T08:03:00.000Z",
    });
  });

  test("60초 메모리 캐시를 재사용하고 forceRefresh·만료·무효화 시 다시 조회한다", async () => {
    resetSitemapSyncHealthCacheForTest();
    let clock = Date.parse("2026-12-06T09:00:00.000Z");
    let calls = 0;

    const fetchLive = async () => {
      calls += 1;
      return { entries: sampleLive };
    };
    const fetchExpected = async () => sampleExpected;

    await getSitemapSyncHealth({ fetchLive, fetchExpected, now: () => clock });
    assert.equal(calls, 1);

    clock += SITEMAP_SYNC_HEALTH_CACHE_TTL_MS - 1_000;
    await getSitemapSyncHealth({ fetchLive, fetchExpected, now: () => clock });
    assert.equal(calls, 1);

    await getSitemapSyncHealth({ forceRefresh: true, fetchLive, fetchExpected, now: () => clock });
    assert.equal(calls, 2);

    invalidateSitemapSyncHealthCache();
    await getSitemapSyncHealth({ fetchLive, fetchExpected, now: () => clock });
    assert.equal(calls, 3);

    clock += SITEMAP_SYNC_HEALTH_CACHE_TTL_MS;
    await getSitemapSyncHealth({ fetchLive, fetchExpected, now: () => clock });
    assert.equal(calls, 4);
  });
});

describe("GET /api/admin/sitemap-status route", () => {
  function loadRoute(overrides: {
    authOk?: boolean;
    onHealth?: (options?: { forceRefresh?: boolean }) => Promise<unknown>;
    onFull?: () => Promise<unknown>;
  }) {
    const exports: { GET?: (request: Request) => Promise<Response> } = {};
    const compiled = ts.transpileModule(readFileSync("app/api/admin/sitemap-status/route.ts", "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText;

    const mocks: Record<string, unknown> = {
      "@sentry/nextjs": { captureException: () => {} },
      "../_lib/auth": {
        ADMIN_HEADERS: { "Cache-Control": "private, no-store" },
        verifyAdminRequest: async () => (overrides.authOk === false ? { ok: false, status: 401, message: "인증 필요" } : { ok: true }),
        unauthorizedResponse: (auth: { status: number; message: string }) => Response.json({ error: auth.message }, { status: auth.status }),
      },
      "@/lib/admin-sitemap-status": {
        getSitemapSyncHealth: overrides.onHealth ?? (async () => ({ alert: false, status: "healthy", missingCount: 0, extraCount: 0, checkedAt: "2026-12-06T00:00:00.000Z" })),
        getSitemapStatusData: overrides.onFull ?? (async () => ({ sync: { status: "healthy" } })),
      },
    };

    runInNewContext(compiled, {
      exports,
      Response,
      URL,
      require: (id: string) => mocks[id] ?? {},
    });

    return exports.GET!;
  }

  test("비인증 요청은 401을 반환하고 view=health 및 refresh=1 옵션을 전달한다", async () => {
    const unauthorizedGet = loadRoute({ authOk: false });
    const unauthRes = await unauthorizedGet(new Request("https://example.invalid/api/admin/sitemap-status?view=health"));
    assert.equal(unauthRes.status, 401);

    const healthCalls: Array<{ forceRefresh?: boolean } | undefined> = [];
    let fullCalls = 0;
    const get = loadRoute({
      onHealth: async (options) => {
        healthCalls.push(options);
        return { alert: true, status: "mismatch", missingCount: 1, extraCount: 0, checkedAt: "2026-12-06T00:00:00.000Z" };
      },
      onFull: async () => {
        fullCalls += 1;
        return { full: true };
      },
    });

    const healthRes = await get(new Request("https://example.invalid/api/admin/sitemap-status?view=health"));
    assert.equal(healthRes.status, 200);
    assert.equal(healthCalls[0]?.forceRefresh, false);
    assert.equal((await healthRes.json() as { data: { alert: boolean } }).data.alert, true);

    const refreshRes = await get(new Request("https://example.invalid/api/admin/sitemap-status?view=health&refresh=1"));
    assert.equal(refreshRes.status, 200);
    assert.equal(healthCalls[1]?.forceRefresh, true);
    assert.equal(fullCalls, 0);

    const fullRes = await get(new Request("https://example.invalid/api/admin/sitemap-status"));
    assert.equal(fullRes.status, 200);
    assert.equal(fullCalls, 1);

    const errorGet = loadRoute({
      onHealth: async () => { throw new Error("sensitive-internal-secret"); },
    });
    const errorRes = await errorGet(new Request("https://example.invalid/api/admin/sitemap-status?view=health"));
    assert.equal(errorRes.status, 500);
    const errorJson = await errorRes.json() as { message: string };
    assert.equal(errorJson.message, "사이트맵 상태를 불러올 수 없습니다.");
  });
});

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import {
  parseCacheWebhookHealth,
  shouldAlertCacheWebhookHealth,
  unavailableCacheWebhookHealth,
} from "../lib/admin-cache-health";
import { parseRevalidateRequest } from "../lib/admin-revalidate";
import { ALL_CATEGORY_SLUGS, getBlogPostUrl, getCategorySlug, getRelatedTreatmentId } from "../lib/blog";
import { OWNER_ACCESS, STAFF_ACCESS, canUseAdminApi } from "../lib/admin-access";

function compileModule(filePath: string) {
  return ts.transpileModule(readFileSync(filePath, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
}

describe("parseRevalidateRequest", () => {
  test("하위 호환 입력과 허용 대상만 통과시키고 임의 경로·태그는 차단한다", () => {
    assert.deepEqual(parseRevalidateRequest(null), { ok: true, target: "blog" });
    assert.deepEqual(parseRevalidateRequest({}), { ok: true, target: "blog" });
    assert.deepEqual(parseRevalidateRequest({ slug: "implant-care" }), {
      ok: true,
      target: "blog",
      slug: "implant-care",
    });
    assert.deepEqual(parseRevalidateRequest({ target: "site-config" }), {
      ok: true,
      target: "site-config",
    });
    assert.deepEqual(parseRevalidateRequest({ target: "research", slug: "implant-survival" }), {
      ok: true,
      target: "research",
      slug: "implant-survival",
    });
    assert.deepEqual(parseRevalidateRequest({ target: "sitemap" }), {
      ok: true,
      target: "sitemap",
    });

    assert.equal(parseRevalidateRequest({ target: "site-config", slug: "hours" }).ok, false);
    assert.equal(parseRevalidateRequest({ target: "sitemap", slug: "blog" }).ok, false);
    assert.equal(parseRevalidateRequest({ target: "all" }).ok, false);
    assert.equal(parseRevalidateRequest({ path: "/" }).ok, false);
    assert.equal(parseRevalidateRequest({ tag: "blog-posts" }).ok, false);
    assert.equal(parseRevalidateRequest({ target: "blog", slug: "../etc/passwd" }).ok, false);
    assert.equal(parseRevalidateRequest({ target: "research", slug: "Invalid_Slug!" }).ok, false);
  });

  test("수동 재검증·사이트맵 점검·IndexNow 제출 API는 원장에게만 허용된다", () => {
    assert.equal(canUseAdminApi(OWNER_ACCESS, "GET", "/api/admin/revalidate"), true);
    assert.equal(canUseAdminApi(OWNER_ACCESS, "POST", "/api/admin/revalidate"), true);
    assert.equal(canUseAdminApi(OWNER_ACCESS, "GET", "/api/admin/sitemap-status"), true);
    assert.equal(canUseAdminApi(OWNER_ACCESS, "POST", "/api/admin/indexnow-submit"), true);
    assert.equal(canUseAdminApi(STAFF_ACCESS, "GET", "/api/admin/revalidate"), false);
    assert.equal(canUseAdminApi(STAFF_ACCESS, "POST", "/api/admin/revalidate"), false);
    assert.equal(canUseAdminApi(STAFF_ACCESS, "GET", "/api/admin/sitemap-status"), false);
    assert.equal(canUseAdminApi(STAFF_ACCESS, "POST", "/api/admin/indexnow-submit"), false);
  });
});

describe("cache webhook health helpers", () => {
  test("정상 상태·미설치 상태에서는 경고하지 않고 트리거 비활성 또는 실패 시 경고한다", () => {
    const healthy = parseCacheWebhookHealth({
      lookback_hours: 24,
      pg_net_available: true,
      blog_trigger_active: true,
      site_config_trigger_active: true,
      total_count: 5,
      failed_count: 0,
      last_success_at: "2026-12-01T10:00:00Z",
      checked_at: "2026-12-02T00:00:00Z",
    });
    assert.equal(healthy.triggersActive, true);
    assert.equal(shouldAlertCacheWebhookHealth(healthy), false);

    const failed = parseCacheWebhookHealth({
      blog_trigger_active: true,
      site_config_trigger_active: true,
      total_count: 3,
      failed_count: 1,
      last_failure_at: "2026-12-01T11:00:00Z",
      last_failure_status: 500,
      last_failure_timed_out: false,
    });
    assert.equal(shouldAlertCacheWebhookHealth(failed), true);

    const disabledTrigger = parseCacheWebhookHealth({
      blog_trigger_active: true,
      site_config_trigger_active: false,
      total_count: 0,
      failed_count: 0,
    });
    assert.equal(disabledTrigger.triggersActive, false);
    assert.equal(shouldAlertCacheWebhookHealth(disabledTrigger), true);

    assert.equal(shouldAlertCacheWebhookHealth(unavailableCacheWebhookHealth("rpc_not_installed")), false);
  });
});

describe("revalidateBlogCaches and tryRevalidateBlogCaches", () => {
  test("카테고리 이동 시 이전·현재 글 URL, OG 이미지, 피드, 연관 진료 페이지를 중복 없이 즉시 만료한다", () => {
    const paths: string[] = [];
    const tags: Array<{ tag: string; profile: unknown }> = [];
    const expiredSlugs: string[] = [];
    const sentryEvents: unknown[] = [];

    const exports: {
      revalidateBlogCaches?: (target?: unknown) => void;
      tryRevalidateBlogCaches?: (target?: unknown, context?: string) => { ok: boolean };
    } = {};

    const mocks: Record<string, unknown> = {
      "next/cache": {
        revalidatePath: (path: string) => { paths.push(path); },
        revalidateTag: (tag: string, profile: unknown) => { tags.push({ tag, profile }); },
      },
      "@sentry/nextjs": {
        captureException: (error: unknown, scope: unknown) => { sentryEvents.push({ error, scope }); },
      },
      "@/lib/blog": { ALL_CATEGORY_SLUGS, getBlogPostUrl, getCategorySlug, getRelatedTreatmentId },
      "@/lib/blog-supabase": {
        expireBlogPostCache: (slug: string) => { expiredSlugs.push(slug); },
      },
      "@/lib/cache-tags": { IMMEDIATE_REVALIDATE_PROFILE: { expire: 0 } },
    };

    runInNewContext(compileModule("app/api/admin/_lib/blog-cache.ts"), {
      exports,
      console,
      require: (id: string) => mocks[id] ?? {},
    });

    exports.revalidateBlogCaches!({
      slug: "implant-guide",
      category: "implant",
      previousCategory: "prevention",
    });

    assert.deepEqual(tags, [{ tag: "blog-posts", profile: { expire: 0 } }]);
    assert.deepEqual(expiredSlugs, ["implant-guide"]);
    assert.deepEqual(paths, [
      "/blog",
      "/sitemap.xml",
      "/feed.xml",
      "/blog/implant",
      "/treatments/implant",
      "/blog/implant/implant-guide",
      "/blog/implant/implant-guide/opengraph-image",
      "/blog/prevention",
      "/treatments/scaling",
      "/blog/prevention/implant-guide",
      "/blog/prevention/implant-guide/opengraph-image",
    ]);
    assert.equal(sentryEvents.length, 0);
  });

  test("캐시 무효화 예외 발생 시 tryRevalidateBlogCaches는 예외를 삼키고 Sentry에 기록하며 ok=false를 반환한다", () => {
    const sentryEvents: Array<{ scope: Record<string, unknown> }> = [];
    const exports: {
      tryRevalidateBlogCaches?: (target?: unknown, context?: string) => { ok: boolean };
    } = {};

    const mocks: Record<string, unknown> = {
      "next/cache": {
        revalidatePath: () => { throw new Error("cache backend down"); },
        revalidateTag: () => {},
      },
      "@sentry/nextjs": {
        captureException: (_error: unknown, scope: Record<string, unknown>) => { sentryEvents.push({ scope }); },
      },
      "@/lib/blog": { ALL_CATEGORY_SLUGS, getBlogPostUrl, getCategorySlug, getRelatedTreatmentId },
      "@/lib/blog-supabase": { expireBlogPostCache: () => {} },
      "@/lib/cache-tags": { IMMEDIATE_REVALIDATE_PROFILE: { expire: 0 } },
    };

    runInNewContext(compileModule("app/api/admin/_lib/blog-cache.ts"), {
      exports,
      console: { error: () => {} },
      require: (id: string) => mocks[id] ?? {},
    });

    const result = exports.tryRevalidateBlogCaches!({ slug: "test-slug", category: "implant" }, "blog-post-update");
    assert.equal(result.ok, false);
    assert.equal(sentryEvents.length, 1);
    assert.deepEqual(
      { ...(sentryEvents[0].scope.tags as Record<string, unknown>) },
      {
        area: "cache-revalidation",
        context: "blog-post-update",
        targetType: "blog",
      },
    );
  });
});

describe("public-cache helpers", () => {
  test("site-config 공개 유형은 레이아웃과 /llms.txt를 함께 갱신하고 schedule은 제외한다", () => {
    const expiredTypes: string[] = [];
    const revalidatedPaths: Array<[string, string | undefined]> = [];

    const exports: {
      revalidateSiteConfigCaches?: (types?: string[]) => void;
    } = {};

    const mocks: Record<string, unknown> = {
      "next/cache": {
        revalidatePath: (path: string, type?: string) => { revalidatedPaths.push([path, type]); },
      },
      "@sentry/nextjs": { captureException: () => {} },
      "@/lib/site-config-supabase": {
        expireSiteConfigCache: (type: string) => { expiredTypes.push(type); },
        INSURANCE_INSURERS_TYPE: "insurance-insurers",
      },
      "@/lib/site-hours-storage": { HOURS_EXCEPTIONS_TYPE: "hours-exceptions" },
    };

    runInNewContext(compileModule("app/api/admin/_lib/public-cache.ts"), {
      exports,
      console,
      require: (id: string) => mocks[id] ?? {},
    });

    exports.revalidateSiteConfigCaches!(["schedule"]);
    assert.deepEqual(expiredTypes, ["schedule"]);
    assert.deepEqual(revalidatedPaths, []);

    expiredTypes.length = 0;
    exports.revalidateSiteConfigCaches!(["insurance-insurers"]);
    assert.deepEqual(expiredTypes, ["insurance-insurers"]);
    assert.deepEqual(revalidatedPaths, [["/insurance", undefined]]);

    expiredTypes.length = 0;
    revalidatedPaths.length = 0;
    exports.revalidateSiteConfigCaches!(["theme"]);
    assert.deepEqual(expiredTypes, ["theme"]);
    assert.deepEqual(revalidatedPaths, [["/", "layout"]]);

    expiredTypes.length = 0;
    revalidatedPaths.length = 0;
    exports.revalidateSiteConfigCaches!(["clinic", "holidays"]);
    assert.deepEqual(expiredTypes, ["clinic", "holidays"]);
    assert.deepEqual(revalidatedPaths, [["/", "layout"], ["/llms.txt", undefined]]);
  });

  test("연구 자료 캐시 무효화는 /research, /sitemap.xml과 대상 슬러그를 함께 갱신한다", () => {
    const revalidatedPaths: string[] = [];
    const exports: { revalidateResearchCaches?: (slug?: string) => void } = {};
    const mocks: Record<string, unknown> = {
      "next/cache": { revalidatePath: (path: string) => { revalidatedPaths.push(path); } },
      "@sentry/nextjs": { captureException: () => {} },
      "@/lib/site-config-supabase": { expireSiteConfigCache: () => {} },
      "@/lib/site-hours-storage": { HOURS_EXCEPTIONS_TYPE: "hours-exceptions" },
    };

    runInNewContext(compileModule("app/api/admin/_lib/public-cache.ts"), {
      exports,
      console,
      require: (id: string) => mocks[id] ?? {},
    });

    exports.revalidateResearchCaches!("swallowed-dental-prosthesis");
    assert.deepEqual(revalidatedPaths, ["/research", "/sitemap.xml", "/research/swallowed-dental-prosthesis"]);
  });

  test("사이트맵 캐시 무효화는 blog-posts 태그와 /sitemap.xml 경로를 함께 갱신한다", () => {
    const revalidatedPaths: string[] = [];
    const revalidatedTags: Array<{ tag: string; profile: unknown }> = [];
    const exports: { revalidateSitemapCache?: () => void } = {};
    const mocks: Record<string, unknown> = {
      "next/cache": {
        revalidatePath: (path: string) => { revalidatedPaths.push(path); },
        revalidateTag: (tag: string, profile: unknown) => { revalidatedTags.push({ tag, profile }); },
      },
      "@sentry/nextjs": { captureException: () => {} },
      "@/lib/cache-tags": { IMMEDIATE_REVALIDATE_PROFILE: { expire: 0 } },
      "@/lib/site-config-supabase": { expireSiteConfigCache: () => {} },
      "@/lib/site-hours-storage": { HOURS_EXCEPTIONS_TYPE: "hours-exceptions" },
    };

    runInNewContext(compileModule("app/api/admin/_lib/public-cache.ts"), {
      exports,
      console,
      require: (id: string) => mocks[id] ?? {},
    });

    exports.revalidateSitemapCache!();
    assert.deepEqual(revalidatedTags, [{ tag: "blog-posts", profile: { expire: 0 } }]);
    assert.deepEqual(revalidatedPaths, ["/sitemap.xml"]);
  });
});

describe("blog mutation routes save vs cache separation", () => {
  test("POST /api/admin/blog-posts는 초안 생성 시 공개 캐시를 건드리지 않고 공개 글 캐시 실패 시 201+cacheRefreshPending을 반환한다", async () => {
    const cacheCalls: unknown[] = [];
    let cacheOk = true;

    const exports: { POST?: (request: Request) => Promise<Response> } = {};
    const mocks: Record<string, unknown> = {
      "next/server": { after: () => {} },
      "@sentry/nextjs": { captureException: () => {} },
      "../_lib/auth": {
        verifyAdminRequest: async () => ({ ok: true, email: "owner@example.invalid", access: OWNER_ACCESS }),
        forbidden: (message: string) => ({ status: 403, message }),
        unauthorizedResponse: (error: { status: number }) => Response.json(error, { status: error.status }),
      },
      "../_lib/blog-cache": {
        tryRevalidateBlogCaches: (target: unknown) => {
          cacheCalls.push(target);
          return { ok: cacheOk };
        },
      },
      "@/lib/blog-supabase": {
        getPostBySlug: async () => null,
        createBlogPost: async () => {},
      },
      "@/lib/blog-validation": { blogPostSchema: { parse: (body: unknown) => body } },
      "@/lib/blog/normalize-blocks": { normalizeBlogBlocks: (blocks: unknown) => blocks },
      "@/lib/indexnow": { submitBlogPostToIndexNow: async () => {} },
      "@/lib/date": { getTodayKST: () => "2026-12-02" },
      "@/lib/blog/citation-targets-server": {
        CitationResearchUnavailableError: class extends Error {},
        validateBlogCitationTargets: async () => [],
      },
    };

    runInNewContext(compileModule("app/api/admin/blog-posts/route.ts"), {
      exports,
      Response,
      require: (id: string) => mocks[id] ?? {},
    });

    const draftRes = await exports.POST!(new Request("https://example.invalid/api/admin/blog-posts", {
      method: "POST",
      body: JSON.stringify({ slug: "draft-post", category: "implant", published: false, date: "2026-12-02", blocks: [] }),
    }));
    assert.equal(draftRes.status, 201);
    assert.equal(cacheCalls.length, 0);

    cacheOk = false;
    const pubRes = await exports.POST!(new Request("https://example.invalid/api/admin/blog-posts", {
      method: "POST",
      body: JSON.stringify({ slug: "public-post", category: "implant", published: true, date: "2026-12-02", blocks: [] }),
    }));
    assert.equal(pubRes.status, 201);
    assert.equal(cacheCalls.length, 1);
    assert.deepEqual(await pubRes.json(), {
      data: { slug: "public-post", cacheRefreshPending: true },
    });
  });

  test("DELETE /api/admin/blog-posts/[slug]는 미발행 초안 삭제 시 공개 캐시를 건드리지 않고 공개 글 캐시 실패 시 200+cacheRefreshPending을 반환한다", async () => {
    const cacheCalls: unknown[] = [];
    let currentPost = { slug: "draft-post", category: "implant", published: false, date: "2026-12-02" };
    let deletedWasPublic: boolean | undefined;

    const exports: {
      DELETE?: (request: Request, context: { params: Promise<{ slug: string }> }) => Promise<Response>;
    } = {};
    const mocks: Record<string, unknown> = {
      "next/server": { after: () => {} },
      "@sentry/nextjs": { captureException: () => {} },
      "../../_lib/auth": {
        verifyAdminRequest: async () => ({ ok: true, email: "owner@example.invalid", access: OWNER_ACCESS }),
        forbidden: (message: string) => ({ status: 403, message }),
        unauthorizedResponse: (error: { status: number }) => Response.json(error, { status: error.status }),
      },
      "../../_lib/blog-cache": {
        tryRevalidateBlogCaches: (target: unknown) => {
          cacheCalls.push(target);
          return { ok: false };
        },
      },
      "@/lib/blog-supabase": {
        getPostAdminBySlugFresh: async () => currentPost,
        deleteBlogPost: async (_slug: string, options?: { wasPublic?: boolean }) => {
          deletedWasPublic = options?.wasPublic;
        },
        DraftPublicationConflictError: class extends Error {},
      },
      "@/lib/date": { getTodayKST: () => "2026-12-02" },
    };

    runInNewContext(compileModule("app/api/admin/blog-posts/[slug]/route.ts"), {
      exports,
      Response,
      require: (id: string) => mocks[id] ?? {},
    });

    const draftDelete = await exports.DELETE!(
      new Request("https://example.invalid/api/admin/blog-posts/draft-post", { method: "DELETE" }),
      { params: Promise.resolve({ slug: "draft-post" }) },
    );
    assert.equal(draftDelete.status, 200);
    assert.equal(deletedWasPublic, false);
    assert.equal(cacheCalls.length, 0);

    currentPost = { slug: "public-post", category: "implant", published: true, date: "2026-12-02" };
    const pubDelete = await exports.DELETE!(
      new Request("https://example.invalid/api/admin/blog-posts/public-post", { method: "DELETE" }),
      { params: Promise.resolve({ slug: "public-post" }) },
    );
    assert.equal(pubDelete.status, 200);
    assert.equal(deletedWasPublic, true);
    assert.equal(cacheCalls.length, 1);
    assert.deepEqual(await pubDelete.json(), {
      data: { slug: "public-post", cacheRefreshPending: true },
    });
  });
});

describe("database webhook route", () => {
  test("웹훅 캐시 무효화 예외 시 Sentry에 기록하고 500을 반환해 pg_net이 실패를 남기도록 한다", async () => {
    const sentryEvents: unknown[] = [];
    const exports: { POST?: (request: Request) => Promise<Response> } = {};
    const { timingSafeStringEqual } = await import("../lib/secret-compare");
    const { BLOG_SLUG_REGEX } = await import("../lib/blog-validation");
    const { normalizeBlogCategory } = await import("../lib/blog/category-slugs");
    const { BLOG_CATEGORY_LABELS_LIST, BLOG_CATEGORY_SLUGS } = await import("../lib/blog/types");
    const { HOURS_EXCEPTIONS_TYPE } = await import("../lib/site-hours-storage");
    const zod = await import("zod");

    const mocks: Record<string, unknown> = {
      "@sentry/nextjs": {
        captureException: (error: unknown, scope: unknown) => { sentryEvents.push({ error, scope }); },
      },
      zod,
      "@/app/api/admin/_lib/blog-cache": {
        revalidateBlogCaches: () => { throw new Error("revalidate boom"); },
      },
      "@/app/api/admin/_lib/public-cache": { revalidateSiteConfigCaches: () => {} },
      "@/lib/blog-validation": { BLOG_SLUG_REGEX },
      "@/lib/blog/category-slugs": { normalizeBlogCategory },
      "@/lib/blog/types": { BLOG_CATEGORY_LABELS_LIST, BLOG_CATEGORY_SLUGS },
      "@/lib/secret-compare": { timingSafeStringEqual },
      "@/lib/site-hours-storage": { HOURS_EXCEPTIONS_TYPE },
    };

    runInNewContext(compileModule("app/api/webhooks/database/route.ts"), {
      exports,
      Response,
      console: { error: () => {} },
      process: { env: { DATABASE_WEBHOOK_SECRET: "webhook-secret" } },
      require: (id: string) => mocks[id] ?? {},
    });

    const res = await exports.POST!(new Request("https://example.invalid/api/webhooks/database", {
      method: "POST",
      headers: { Authorization: "Bearer webhook-secret" },
      body: JSON.stringify({
        schema: "public",
        type: "UPDATE",
        table: "blog_posts",
        old_record: { slug: "post-1", category: "implant", published: true },
        record: { slug: "post-1", category: "prevention", published: true },
      }),
    }));

    assert.equal(res.status, 500);
    assert.equal(sentryEvents.length, 1);
  });
});

describe("POST /api/admin/revalidate sitemap sync cache invalidation", () => {
  test("sitemap·blog·research 캐시 무효화 시 사이트맵 정합성 캐시도 무효화한다", async () => {
    let invalidated = 0;
    const exports: { POST?: (request: Request) => Promise<Response> } = {};
    const { parseRevalidateRequest } = await import("../lib/admin-revalidate");

    const mocks: Record<string, unknown> = {
      "@sentry/nextjs": { captureException: () => {} },
      "../_lib/auth": {
        ADMIN_HEADERS: { "Cache-Control": "private, no-store" },
        verifyAdminRequest: async () => ({ ok: true }),
        unauthorizedResponse: () => new Response(null, { status: 401 }),
      },
      "../_lib/blog-cache": { revalidateBlogCaches: () => {} },
      "../_lib/public-cache": {
        revalidateResearchCaches: () => {},
        revalidateSiteConfigCaches: () => {},
        revalidateSitemapCache: () => {},
      },
      "@/lib/admin-cache-health": { getCacheWebhookHealth: async () => ({}) },
      "@/lib/admin-revalidate": { parseRevalidateRequest },
      "@/lib/blog-supabase": { getPostBySlugFresh: async () => ({ category: "implant" }) },
      "@/lib/sitemap-sync-cache": {
        invalidateSitemapSyncHealthCache: () => { invalidated += 1; },
      },
    };

    runInNewContext(compileModule("app/api/admin/revalidate/route.ts"), {
      exports,
      Response,
      require: (id: string) => mocks[id] ?? {},
    });

    const send = (body: unknown) => exports.POST!(new Request("https://example.invalid/api/admin/revalidate", {
      method: "POST",
      body: JSON.stringify(body),
    }));

    assert.equal((await send({ target: "sitemap" })).status, 200);
    assert.equal(invalidated, 1);
    assert.equal((await send({ target: "blog" })).status, 200);
    assert.equal(invalidated, 2);
    assert.equal((await send({ target: "research" })).status, 200);
    assert.equal(invalidated, 3);
    assert.equal((await send({ target: "site-config" })).status, 200);
    assert.equal(invalidated, 3);
  });
});

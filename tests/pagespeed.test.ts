import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { PAGESPEED_TARGETS } from "../lib/pagespeed-targets";
import { PERFORMANCE_AUDIT_PARAM } from "../lib/performance-audit";

// Execute the real route and service modules with isolated auth, DB, Google API and Next after() mocks.
// No test request can reach the connected database or consume PageSpeed quota.
function transpileFile(filePath: string) {
  return ts.transpileModule(readFileSync(filePath, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
}
const parserCode = transpileFile("lib/pagespeed/psi-parser.ts");
const runnerCode = transpileFile("lib/pagespeed/psi-runner.ts");
const routeCode = transpileFile("app/api/dev/pagespeed/route.ts");
const today = "2026-11-12";
type Row = { key: string; data: unknown };
const result = (strategy: string, fetchedAt = "2026-11-11T15:00:00Z") => ({ strategy, fetchedAt, url: "https://www.born2smile.co.kr", categories: [], audits: [] });
const retiredFields = { coreWebVitals: [{ label: "LCP", percentile: 1200 }], overallCategory: "FAST" };

function setup(options: {
  rows?: Row[];
  authorized?: boolean;
  dbError?: boolean;
  fetchError?: boolean;
  writeError?: boolean;
  beforeFetch?: () => Promise<void>;
  beforePoll?: () => Promise<void>;
} = {}) {
  const rows = [...(options.rows ?? [])];
  const calls: string[] = [];
  const urls: string[] = [];
  const writes: Row[] = [];
  const filters: string[] = [];
  const pending: (() => Promise<void>)[] = [];
  const measurementLogs: { strategy: string; trigger: string; cachedFetchedAt?: string; measured: boolean }[] = [];
  const runs = new Map<string, { run_id: string; started_at: string; expires_at: string | null; retry_at: string | null }>();
  let runCount = 0;
  const from = (table: string) => {
    let pattern = "";
    let limit = 1;
    const query = {
      select: () => query,
      eq: (_column: string, value: string) => {
        pattern = value;
        if (table === "api_cache") filters.push(value);
        return query;
      },
      maybeSingle: async () => {
        if (table === "pagespeed_measurement_runs") await options.beforePoll?.();
        return {
          data: table === "api_cache" ? rows.find((row) => row.key === pattern) : runs.get(pattern),
          error: options.dbError ? new Error("DB unavailable") : null,
        };
      },
      like: (_column: string, value: string) => { pattern = value; filters.push(value); return query; },
      order: () => query,
      limit: (count: number) => { limit = count; return query; },
      abortSignal: () => query,
      then: (resolve: (response: { data: Row[]; error: null }) => unknown) => {
        const regex = new RegExp(`^${pattern.replaceAll("%", ".*").replaceAll("_", ".")}$`);
        return resolve({
          data: rows.filter((row) => regex.test(row.key)).sort((a, b) => b.key.localeCompare(a.key)).slice(0, limit),
          error: null,
        });
      },
    };
    return query;
  };
  const rpc = (name: string, args: { p_strategy: string; p_manual?: boolean; p_run_id?: string; p_result?: unknown }) => {
    const strategy = args.p_strategy;
    return {
      abortSignal: async () => {
        if (options.dbError) return { error: new Error("DB unavailable") };
        const previous = runs.get(strategy);
        if (name === "claim_pagespeed_measurement") {
          if (previous?.expires_at) return { data: { status: "running", runId: previous.run_id, startedAt: previous.started_at } };
          if (previous?.retry_at && !args.p_manual) return { data: { status: "cooldown" } };
          const run = {
            run_id: String(++runCount),
            started_at: new Date().toISOString(),
            expires_at: new Date(Date.now() + 100_000).toISOString(),
            retry_at: null,
          };
          runs.set(strategy, run);
          return { data: { status: "claimed", runId: run.run_id, startedAt: run.started_at } };
        }
        assert.equal(name, "finish_pagespeed_measurement");
        assert.equal(previous?.run_id, args.p_run_id);
        assert.ok(previous);
        if (options.writeError) return { error: new Error("Write failed") };
        previous.expires_at = null;
        if (args.p_result) {
          const prefix = args.p_strategy.includes("-") ? "psi-latest-" : "psi-homepage-latest-";
          const row = { key: prefix + strategy, data: structuredClone(args.p_result) };
          writes.push(row);
          rows.unshift(row);
        } else {
          previous.retry_at = new Date(Date.now() + 300_000).toISOString();
        }
        return { data: true };
      },
    };
  };
  const mocks: Record<string, unknown> = {
    "next/server": { NextResponse: Response, after: (callback: () => Promise<void>) => pending.push(callback) },
    "@sentry/nextjs": { captureException: () => {} },
    "@/app/api/admin/_lib/auth": { verifyAdminRequest: async () => ({ ok: options.authorized !== false }), unauthorizedResponse: () => Response.json({ error: "UNAUTHORIZED" }, { status: 401 }) },
    "@/lib/supabase-admin": { getSupabaseAdmin: () => ({ from, rpc }) },
    "@/lib/constants": { BASE_URL: "https://www.born2smile.co.kr" },
    "@/lib/pagespeed-targets": { PAGESPEED_TARGETS },
    "@/lib/performance-audit": { PERFORMANCE_AUDIT_PARAM },
    "@/lib/date": { getTodayKST: (date?: Date) => date ? new Date(date.getTime() + 9 * 3_600_000).toISOString().slice(0, 10) : today },
    "node:timers/promises": { setTimeout: async () => {} },
  };
  const loadedModules: Record<string, Record<string, unknown>> = {};
  const sharedGlobals = {
    URL, URLSearchParams, AbortSignal, Date, process: { env: { PAGESPEED_API_KEY: "test-only" } },
    console: {
      error: () => {},
      info: (message: string, details: (typeof measurementLogs)[number]) => {
        if (message === "PSI measurement started") return;
        assert.equal(message, "PSI measurement");
        measurementLogs.push(details);
      },
    },
    fetch: async (url: string) => {
      const parsed = new URL(url);
      assert.equal(parsed.hostname, "www.googleapis.com");
      assert.equal(parsed.searchParams.get("fields"), "lighthouseResult");
      calls.push(parsed.searchParams.get("strategy")!);
      const auditUrl = new URL(parsed.searchParams.get("url")!);
      assert.equal(auditUrl.searchParams.get(PERFORMANCE_AUDIT_PARAM), "1");
      auditUrl.searchParams.delete(PERFORMANCE_AUDIT_PARAM);
      urls.push(auditUrl.href);
      await options.beforeFetch?.();
      return options.fetchError ? new Response("API unavailable", { status: 503 }) : Response.json({
        lighthouseResult: { categories: { performance: { score: 0.9 } }, audits: {} },
        loadingExperience: { overall_category: "FAST", metrics: { LARGEST_CONTENTFUL_PAINT_MS: { percentile: 1200 } } },
      });
    },
  };
  const loadInternalModule = (key: string, source: string) => {
    if (!loadedModules[key]) {
      const modExports: Record<string, unknown> = {};
      loadedModules[key] = modExports;
      runInNewContext(source, {
        ...sharedGlobals,
        exports: modExports,
        require: (id: string) => resolveRequire(id),
      });
    }
    return loadedModules[key];
  };
  const resolveRequire = (id: string): unknown => {
    if (id === "./psi-parser" || id === "@/lib/pagespeed/psi-parser") {
      return loadInternalModule("psi-parser", parserCode);
    }
    if (id === "@/lib/pagespeed/psi-runner") {
      return loadInternalModule("psi-runner", runnerCode);
    }
    assert.ok(id in mocks, `Unexpected dependency: ${id}`);
    return mocks[id];
  };
  const exports = loadInternalModule("route", routeCode) as { GET?: (request: Request) => Promise<Response> };
  return { calls, urls, writes, filters, pending, measurementLogs, get: (queryString: string) => exports.GET!(new Request(`http://localhost/api/dev/pagespeed${queryString}`)) };
}

test("인증 실패·누락 또는 잘못된 환경은 측정과 DB 접근 없이 거부한다", async () => {
  const denied = setup({ authorized: false });
  assert.equal((await denied.get("?strategy=mobile")).status, 401);
  assert.deepEqual(denied.calls, []);
  const api = setup();
  for (const suffix of ["", "?strategy=", "?strategy=both", "?strategy=tablet", "?force=true", "?strategy=mobile&target=https://example.com"]) {
    const response = await api.get(suffix);
    assert.equal(response.status, 400);
    assert.equal(response.headers.get("Cache-Control"), "private, no-store");
  }
  assert.deepEqual(api.calls, []);
  assert.deepEqual(api.filters, []);
  assert.deepEqual(api.writes, []);
});

test("추가 페이지는 자동 측정 없이 페이지와 기기별 최신 수동 결과만 조회한다", async () => {
  const api = setup();
  const blog = "?strategy=mobile&target=blog";
  const contact = "?strategy=desktop&target=contact";
  assert.deepEqual(await (await api.get(blog)).json(), { data: { result: null } });
  assert.deepEqual(api.calls, []);
  assert.equal(api.pending.length, 0);
  const blogResult = (await (await api.get(blog + "&force=true")).json()).data.result;
  const contactResult = (await (await api.get(contact + "&force=true")).json()).data.result;
  assert.deepEqual(api.urls, [
    "https://www.born2smile.co.kr/blog/implant/osteoporosis-and-implant",
    "https://www.born2smile.co.kr/contact",
  ]);
  assert.deepEqual(api.writes.map(row => row.key), ["psi-latest-blog-mobile", "psi-latest-contact-desktop"]);
  assert.ok(api.writes.every(row => !("coreWebVitals" in (row.data as object)) && !("overallCategory" in (row.data as object))));
  assert.deepEqual(await (await api.get(blog)).json(), { data: { result: blogResult } });
  assert.deepEqual(await (await api.get(contact)).json(), { data: { result: contactResult } });
  assert.deepEqual(await (await api.get("?strategy=desktop&target=blog")).json(), { data: { result: null } });
  assert.deepEqual(api.calls, ["mobile", "desktop"]);
  assert.equal(api.pending.length, 0);
});

for (const strategy of ["mobile", "desktop"]) {
  test(`${strategy}: 오늘 캐시를 반환하고 다른 환경·통합 캐시는 조회하지 않는다`, async () => {
    const cached = result(strategy);
    const api = setup({ rows: [{ key: `psi-homepage-latest-${strategy}`, data: { ...cached, ...retiredFields } }] });
    const response = await api.get(`?strategy=${strategy}`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { data: { result: cached } });
    assert.deepEqual(api.filters, [`psi-homepage-latest-${strategy}`]);
    assert.deepEqual(api.calls, []);
  });
  test(`${strategy}: 통합 캐시만 있으면 선택한 환경을 새로 측정한다`, async () => {
    const api = setup({ rows: [{ key: `psi-homepage-${today}`, data: { mobile: result("mobile"), desktop: result("desktop") } }] });
    const response = await api.get(`?strategy=${strategy}`);
    assert.equal((await response.json()).data.result.strategy, strategy);
    assert.deepEqual(api.calls, [strategy]);
    assert.equal(api.writes[0].key, `psi-homepage-latest-${strategy}`);
  });
}

test("모니터링 요약은 이전 측정 시각만 조회하고 누락된 결과도 새로 측정하지 않는다", async () => {
  const cached = { ...result("desktop", "2026-11-11T14:59:59Z"), categories: [{ id: "performance", title: "성능", score: 91 }] };
  const api = setup({ rows: [{ key: "psi-homepage-2026-11-11-desktop", data: cached }] });
  assert.deepEqual(await (await api.get("?strategy=desktop&view=summary")).json(), { data: { fetchedAt: cached.fetchedAt, performanceScore: 91 } });
  assert.deepEqual(await (await api.get("?strategy=mobile&view=summary&force=true")).json(), { data: { fetchedAt: null, performanceScore: null } });
  assert.deepEqual(api.calls, []);
  assert.deepEqual(api.writes, []);
  assert.equal(api.pending.length, 0);
});

test("이전 환경별 캐시는 stale로 반환한 뒤 같은 환경만 갱신한다", async () => {
  const cached = result("desktop", "2026-11-11T14:59:59Z");
  const api = setup({ rows: [{ key: "psi-homepage-2026-11-11-desktop", data: { ...cached, ...retiredFields } }, { key: `psi-homepage-${today}-mobile`, data: result("mobile") }] });
  const response = await api.get("?strategy=desktop");
  assert.deepEqual(await response.json(), { data: { result: cached, stale: true } });
  assert.deepEqual(api.calls, []);
  assert.equal(api.pending.length, 1);
  await api.pending[0]();
  assert.deepEqual(api.calls, ["desktop"]);
  assert.equal(api.writes[0].key, "psi-homepage-latest-desktop");
  assert.equal(api.measurementLogs.length, 1);
  assert.equal(api.measurementLogs[0].strategy, "desktop");
  assert.equal(api.measurementLogs[0].trigger, "background");
  assert.equal(api.measurementLogs[0].cachedFetchedAt, cached.fetchedAt);
  assert.equal(api.measurementLogs[0].measured, true);
});

test("최신 성공 결과가 이전 한국 날짜이면 실패한 백그라운드 측정으로 덮어쓰지 않는다", async () => {
  const cached = result("mobile", "2026-11-11T14:59:59Z");
  const api = setup({ rows: [{ key: "psi-homepage-latest-mobile", data: cached }], fetchError: true });
  const response = await api.get("?strategy=mobile");
  assert.deepEqual(await response.json(), { data: { result: cached, stale: true } });
  await api.pending[0]();
  assert.deepEqual(api.calls, ["mobile"]);
  assert.deepEqual(api.writes, []);
  assert.equal(api.measurementLogs[0].measured, false);
});

test("force=true는 캐시를 건너뛰고 지정한 환경만 측정한다", async () => {
  const api = setup({ rows: [{ key: "psi-homepage-latest-mobile", data: result("mobile") }] });
  assert.equal((await api.get("?strategy=mobile&force=true")).status, 200);
  assert.deepEqual(api.filters, []);
  assert.deepEqual(api.calls, ["mobile"]);
  assert.equal(api.writes[0].key, "psi-homepage-latest-mobile");
  assert.equal(api.measurementLogs.length, 1);
  assert.equal(api.measurementLogs[0].trigger, "manual");
});

test("실행 권한을 확인할 수 없으면 외부 측정을 시작하지 않는다", async () => {
  const api = setup({ dbError: true });
  assert.equal((await api.get("?strategy=desktop&force=true")).status, 502);
  assert.deepEqual(api.calls, []);
});

test("결과 저장이 실패하면 같은 요청에서 재측정하지 않는다", async () => {
  const api = setup({ writeError: true });
  assert.equal((await api.get("?strategy=desktop")).status, 502);
  assert.deepEqual(api.calls, ["desktop"]);
});

test("수동 요청 두 건이 진행 중인 같은 환경의 결과를 공유한다", async () => {
  const started = Promise.withResolvers<void>();
  const finish = Promise.withResolvers<void>();
  const api = setup({
    beforeFetch: () => { started.resolve(); return finish.promise; },
    beforePoll: async () => { finish.resolve(); await first; },
  });
  const first = api.get("?strategy=mobile&force=true");
  await started.promise;
  const second = api.get("?strategy=mobile&force=true");
  const [firstResponse, secondResponse] = await Promise.all([first, second]);
  assert.equal(firstResponse.status, 200);
  assert.equal(secondResponse.status, 200);
  assert.deepEqual(await secondResponse.json(), await firstResponse.json());
  assert.deepEqual(api.calls, ["mobile"]);
});

test("수동 요청은 진행 중인 백그라운드 측정 결과를 공유한다", async () => {
  const started = Promise.withResolvers<void>();
  const finish = Promise.withResolvers<void>();
  const api = setup({
    rows: [{ key: "psi-homepage-latest-mobile", data: result("mobile", "2026-11-11T14:59:59Z") }],
    beforeFetch: () => { started.resolve(); return finish.promise; },
    beforePoll: async () => { finish.resolve(); await background; },
  });
  const stale = await api.get("?strategy=mobile");
  assert.equal((await stale.json()).data.stale, true);
  const background = api.pending[0]();
  await started.promise;
  const response = await api.get("?strategy=mobile&force=true");
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).data.result, api.writes[0].data);
  assert.deepEqual(api.calls, ["mobile"]);
});

test("실패 후 자동 재측정을 쉬는 동안 수동 측정을 허용한다", async () => {
  const api = setup({
    rows: [{ key: "psi-homepage-latest-mobile", data: result("mobile", "2026-11-11T14:59:59Z") }],
    fetchError: true,
  });
  await api.get("?strategy=mobile");
  await api.pending[0]();
  await api.get("?strategy=mobile");
  await api.pending[1]();
  assert.deepEqual(api.calls, ["mobile"]);
  assert.equal((await api.get("?strategy=mobile&force=true")).status, 502);
  assert.deepEqual(api.calls, ["mobile", "mobile"]);
});

test("외부 측정 실패는 502이며 성공 캐시로 저장하지 않는다", async () => {
  const api = setup({ fetchError: true });
  assert.equal((await api.get("?strategy=mobile")).status, 502);
  assert.deepEqual(api.calls, ["mobile"]);
  assert.deepEqual(api.writes, []);
});

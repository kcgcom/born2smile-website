import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { PAGESPEED_TARGETS } from "../lib/pagespeed-targets";
import { parsePSIResponse } from "../lib/pagespeed/psi-parser";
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
const result = (strategy: string, fetchedAt = "2026-11-11T15:00:00Z") => ({
  strategy,
  fetchedAt,
  url: "https://www.born2smile.co.kr",
  categories: [],
  audits: [],
});
const retiredFields = { coreWebVitals: [{ label: "LCP", percentile: 1200 }], overallCategory: "FAST" };

function setup(options: {
  rows?: Row[];
  authorized?: boolean;
  dbError?: boolean;
  fetchError?: boolean;
  fetchStatus?: number;
  lighthouseOverride?: Record<string, unknown>;
  writeError?: boolean;
  beforeFetch?: () => Promise<void>;
} = {}) {
  const rows = [...(options.rows ?? [])];
  const calls: string[] = [];
  const urls: string[] = [];
  const writes: Row[] = [];
  const lockWrites: Row[] = [];
  const filters: string[] = [];
  const pending: (() => Promise<void>)[] = [];
  const measurementLogs: { strategy: string; trigger: string; cachedFetchedAt?: string; measured: boolean }[] = [];

  const from = (table: string) => {
    assert.equal(table, "api_cache");
    let pattern = "";
    let limit = 1;
    const query = {
      select: () => query,
      eq: (_column: string, value: string) => {
        pattern = value;
        filters.push(value);
        return query;
      },
      maybeSingle: async () => ({
        data: rows.find((row) => row.key === pattern) ?? null,
        error: options.dbError ? new Error("DB unavailable") : null,
      }),
      like: (_column: string, value: string) => {
        pattern = value;
        filters.push(value);
        return query;
      },
      order: () => query,
      limit: (count: number) => {
        limit = count;
        return query;
      },
      upsert: (payload: { key: string; data: unknown }) => ({
        abortSignal: async () => {
          if (options.dbError) return { error: new Error("DB unavailable") };
          const isLock = payload.key.startsWith("psi-auto-lock-");
          if (options.writeError && !isLock) return { error: new Error("Write failed") };
          const row = { key: payload.key, data: structuredClone(payload.data) };
          if (isLock) {
            lockWrites.push(row);
          } else {
            writes.push(row);
          }
          const idx = rows.findIndex((existing) => existing.key === row.key);
          if (idx >= 0) rows[idx] = row;
          else rows.unshift(row);
          return { error: null };
        },
      }),
      abortSignal: () => query,
      then: (resolve: (response: { data: Row[]; error: Error | null }) => unknown) => {
        if (options.dbError) {
          return resolve({ data: [], error: new Error("DB unavailable") });
        }
        const regex = new RegExp(`^${pattern.replaceAll("%", ".*").replaceAll("_", ".")}$`);
        return resolve({
          data: rows
            .filter((row) => regex.test(row.key))
            .sort((a, b) => b.key.localeCompare(a.key))
            .slice(0, limit),
          error: null,
        });
      },
    };
    return query;
  };

  const mocks: Record<string, unknown> = {
    "next/server": { NextResponse: Response, after: (callback: () => Promise<void>) => pending.push(callback) },
    "@sentry/nextjs": { captureException: () => {} },
    "@/app/api/admin/_lib/auth": {
      verifyAdminRequest: async () => ({ ok: options.authorized !== false }),
      unauthorizedResponse: () => Response.json({ error: "UNAUTHORIZED" }, { status: 401 }),
    },
    "@/lib/supabase-admin": { getSupabaseAdmin: () => ({ from }) },
    "@/lib/constants": { BASE_URL: "https://www.born2smile.co.kr" },
    "@/lib/pagespeed-targets": { PAGESPEED_TARGETS },
    "@/lib/performance-audit": { PERFORMANCE_AUDIT_PARAM },
    "@/lib/date": {
      getTodayKST: (date?: Date) =>
        date ? new Date(date.getTime() + 9 * 3_600_000).toISOString().slice(0, 10) : today,
    },
  };
  const loadedModules: Record<string, Record<string, unknown>> = {};
  const sharedGlobals = {
    URL,
    URLSearchParams,
    AbortSignal,
    Date,
    process: { env: { PAGESPEED_API_KEY: "test-only" } },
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
      assert.equal(parsed.searchParams.get("locale"), "ko");
      assert.equal(parsed.searchParams.get("fields"), "lighthouseResult");
      calls.push(parsed.searchParams.get("strategy")!);
      const auditUrl = new URL(parsed.searchParams.get("url")!);
      assert.equal(auditUrl.searchParams.get(PERFORMANCE_AUDIT_PARAM), "1");
      auditUrl.searchParams.delete(PERFORMANCE_AUDIT_PARAM);
      urls.push(auditUrl.href);
      await options.beforeFetch?.();
      if (options.fetchStatus) {
        return new Response("API error", { status: options.fetchStatus });
      }
      return options.fetchError
        ? new Response("API unavailable", { status: 503 })
        : Response.json({
            lighthouseResult: {
              categories: { performance: { score: 0.9 } },
              audits: {},
              ...options.lighthouseOverride,
            },
            loadingExperience: {
              overall_category: "FAST",
              metrics: { LARGEST_CONTENTFUL_PAINT_MS: { percentile: 1200 } },
            },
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
  return {
    calls,
    urls,
    writes,
    lockWrites,
    filters,
    pending,
    measurementLogs,
    get: (queryString: string) => exports.GET!(new Request(`http://localhost/api/dev/pagespeed${queryString}`)),
  };
}

test("인증 실패·누락 또는 잘못된 환경은 측정과 DB 접근 없이 거부한다", async () => {
  const denied = setup({ authorized: false });
  assert.equal((await denied.get("?strategy=mobile")).status, 401);
  assert.deepEqual(denied.calls, []);
  const api = setup();
  for (const suffix of [
    "",
    "?strategy=",
    "?strategy=both",
    "?strategy=tablet",
    "?force=true",
    "?strategy=mobile&target=https://example.com",
  ]) {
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
    "https://www.born2smile.co.kr/blog",
    "https://www.born2smile.co.kr/contact",
  ]);
  assert.deepEqual(api.writes.map((row) => row.key), ["psi-latest-blog-mobile", "psi-latest-contact-desktop"]);
  assert.ok(api.writes.every((row) => !("coreWebVitals" in (row.data as object)) && !("overallCategory" in (row.data as object))));
  assert.deepEqual(await (await api.get(blog)).json(), { data: { result: blogResult } });
  assert.deepEqual(await (await api.get(contact)).json(), { data: { result: contactResult } });
  assert.deepEqual(await (await api.get("?strategy=desktop&target=blog")).json(), { data: { result: null } });
  assert.deepEqual(api.calls, ["mobile", "desktop"]);
  assert.equal(api.pending.length, 2);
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
    const api = setup({
      rows: [{ key: `psi-homepage-${today}`, data: { mobile: result("mobile"), desktop: result("desktop") } }],
    });
    const response = await api.get(`?strategy=${strategy}`);
    assert.equal((await response.json()).data.result.strategy, strategy);
    assert.deepEqual(api.calls, [strategy]);
    assert.equal(api.writes[0].key, `psi-homepage-latest-${strategy}`);
  });
}

test("모니터링 요약은 이전 측정 시각만 조회하고 누락된 결과도 새로 측정하지 않는다", async () => {
  const cached = {
    ...result("desktop", "2026-11-11T14:59:59Z"),
    categories: [{ id: "performance", title: "성능", score: 91 }],
  };
  const api = setup({ rows: [{ key: "psi-homepage-2026-11-11-desktop", data: cached }] });
  assert.deepEqual(await (await api.get("?strategy=desktop&view=summary")).json(), {
    data: { fetchedAt: cached.fetchedAt, performanceScore: 91 },
  });
  assert.deepEqual(await (await api.get("?strategy=mobile&view=summary&force=true")).json(), {
    data: { fetchedAt: null, performanceScore: null },
  });
  assert.deepEqual(api.calls, []);
  assert.deepEqual(api.writes, []);
  assert.equal(api.pending.length, 0);
});

test("이전 환경별 캐시는 stale로 반환한 뒤 같은 환경만 갱신한다", async () => {
  const cached = result("desktop", "2026-11-11T14:59:59Z");
  const api = setup({
    rows: [
      { key: "psi-homepage-2026-11-11-desktop", data: { ...cached, ...retiredFields } },
      { key: `psi-homepage-${today}-mobile`, data: result("mobile") },
    ],
  });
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

test("force=true는 캐시를 건너뛰고 지정한 환경만 측정하며 after()로 완료 수명을 연장한다", async () => {
  const api = setup({ rows: [{ key: "psi-homepage-latest-mobile", data: result("mobile") }] });
  assert.equal((await api.get("?strategy=mobile&force=true")).status, 200);
  assert.deepEqual(api.calls, ["mobile"]);
  assert.equal(api.pending.length, 1);
  await api.pending[0]();
  assert.deepEqual(api.calls, ["mobile"]);
  assert.equal(api.writes[0].key, "psi-homepage-latest-mobile");
  assert.equal(api.measurementLogs.length, 1);
  assert.equal(api.measurementLogs[0].trigger, "manual");
});

test("DB를 확인할 수 없으면 외부 측정을 시작하지 않는다", async () => {
  const api = setup({ dbError: true });
  assert.equal((await api.get("?strategy=desktop&force=true")).status, 502);
  assert.deepEqual(api.calls, []);
});

test("결과 저장이 실패하면 같은 요청에서 재측정하지 않는다", async () => {
  const api = setup({ writeError: true });
  assert.equal((await api.get("?strategy=desktop")).status, 502);
  assert.deepEqual(api.calls, ["desktop"]);
});

test("수동 요청 두 건이 진행 중인 같은 환경의 결과를 메모리 Map으로 공유한다", async () => {
  const started = Promise.withResolvers<void>();
  const finish = Promise.withResolvers<void>();
  const api = setup({
    beforeFetch: () => {
      started.resolve();
      return finish.promise;
    },
  });
  const first = api.get("?strategy=mobile&force=true");
  await started.promise;
  const second = api.get("?strategy=mobile&force=true");
  finish.resolve();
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
    beforeFetch: () => {
      started.resolve();
      return finish.promise;
    },
  });
  const stale = await api.get("?strategy=mobile");
  assert.equal((await stale.json()).data.stale, true);
  const background = api.pending[0]();
  await started.promise;
  const manualRequest = api.get("?strategy=mobile&force=true");
  finish.resolve();
  const [response] = await Promise.all([manualRequest, background]);
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).data.result, api.writes[0].data);
  assert.deepEqual(api.calls, ["mobile"]);
});

test("실패 후 자동 재측정을 5분 쉬는 동안 수동 측정을 허용한다", async () => {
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

test("다른 인스턴스의 유효한 당일 자동 락이 있으면 중복 자동 측정을 건너뛰고 만료 시 복구한다", async () => {
  const staleCache = result("mobile", "2026-11-11T14:59:59Z");
  const activeLock = setup({
    rows: [
      { key: "psi-homepage-latest-mobile", data: staleCache },
      { key: "psi-auto-lock-mobile", data: { day: today, claimedAt: new Date(Date.now() - 10_000).toISOString() } },
    ],
  });
  await activeLock.get("?strategy=mobile");
  await activeLock.pending[0]();
  assert.deepEqual(activeLock.calls, []);

  const expiredLock = setup({
    rows: [
      { key: "psi-homepage-latest-mobile", data: staleCache },
      { key: "psi-auto-lock-mobile", data: { day: today, claimedAt: new Date(Date.now() - 120_000).toISOString() } },
    ],
  });
  await expiredLock.get("?strategy=mobile");
  await expiredLock.pending[0]();
  assert.deepEqual(expiredLock.calls, ["mobile"]);
  assert.equal(expiredLock.writes[0].key, "psi-homepage-latest-mobile");
});

test("느린 측정 결과가 더 최신 캐시를 역전해 덮어쓰지 않는다", async () => {
  const futureCached = result("mobile", "2099-01-01T00:00:00.000Z");
  const api = setup({ rows: [{ key: "psi-homepage-latest-mobile", data: futureCached }] });
  const response = await api.get("?strategy=mobile&force=true");
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).data.result, futureCached);
  assert.deepEqual(api.writes, []);
});

test("외부 측정 실패는 502이며 성공 캐시로 저장하지 않는다", async () => {
  const api = setup({ fetchError: true });
  assert.equal((await api.get("?strategy=mobile")).status, 502);
  assert.deepEqual(api.calls, ["mobile"]);
  assert.deepEqual(api.writes, []);
});

test("PSI 파서는 핵심 실험실 지표를 분리하고 개선 항목을 절감 시간·용량·점수 순으로 정렬한다", () => {
  const parsed = parsePSIResponse({
    lighthouseResult: {
      categories: { performance: { title: "성능", score: 0.82 } },
      audits: {
        "largest-contentful-paint": { id: "largest-contentful-paint", title: "최대 콘텐츠풀 페인트", score: 0.85, scoreDisplayMode: "numeric", displayValue: "2.4초" },
        "first-contentful-paint": { id: "first-contentful-paint", title: "최초 콘텐츠풀 페인트", score: 1, scoreDisplayMode: "numeric", displayValue: "0.9초" },
        "total-blocking-time": { id: "total-blocking-time", title: "총 차단 시간", score: 0.95, scoreDisplayMode: "numeric", displayValue: "80ms" },
        "cumulative-layout-shift": { id: "cumulative-layout-shift", title: "누적 레이아웃 이동", score: 1, scoreDisplayMode: "numeric", displayValue: "0.01" },
        "speed-index": { id: "speed-index", title: "속도 지수", score: 0.7, scoreDisplayMode: "numeric", displayValue: "3.1초" },
        "low-score-no-savings": { id: "low-score-no-savings", title: "메인 스레드 작업 최소화", score: 0.1, scoreDisplayMode: "numeric" },
        "bytes-only": { id: "bytes-only", title: "사용하지 않는 자바스크립트 줄이기", score: 0.6, scoreDisplayMode: "numeric", details: { overallSavingsBytes: 150000 } },
        "ms-small": { id: "ms-small", title: "렌더링 차단 리소스 제거", score: 0.7, scoreDisplayMode: "numeric", details: { overallSavingsMs: 250 } },
        "ms-from-metric-savings": {
          id: "ms-from-metric-savings",
          title: "이미지 전송 개선",
          score: 0.5,
          scoreDisplayMode: "metricSavings",
          description: "이미지 크기를 줄이세요. 이미지 최적화에 대해 [자세히 알아보세요](https://developer.chrome.com/docs/lighthouse).",
          metricSavings: { LCP: 640 },
          details: {
            items: [
              { url: "https://example.com/small.jpg", wastedBytes: 1000 },
              { url: "https://example.com/big-ms.jpg", wastedMs: 400, wastedBytes: 2000 },
              { url: "https://example.com/big-bytes.jpg", wastedBytes: 50000 },
            ],
          },
        },
      },
    },
  }, { strategy: "mobile", url: "https://www.born2smile.co.kr" });

  assert.ok(parsed);
  assert.deepEqual(parsed.metrics, [
    { id: "lcp", label: "LCP", displayValue: "2.4초", score: 85 },
    { id: "fcp", label: "FCP", displayValue: "0.9초", score: 100 },
    { id: "tbt", label: "TBT", displayValue: "80ms", score: 95 },
    { id: "cls", label: "CLS", displayValue: "0.01", score: 100 },
  ]);
  assert.deepEqual(parsed.audits.map((audit) => audit.id), [
    "ms-from-metric-savings",
    "ms-small",
    "bytes-only",
    "low-score-no-savings",
  ]);
  assert.equal(parsed.audits[0].savingsMs, 640);
  assert.equal(parsed.audits[0].description, "이미지 크기를 줄이세요.");
  assert.deepEqual(parsed.audits[0].items?.map((item) => item.url), [
    "https://example.com/big-ms.jpg",
    "https://example.com/big-bytes.jpg",
    "https://example.com/small.jpg",
  ]);
});

test("PageSpeed 한도 초과(429)와 인증 오류(403)는 원인을 구분해 반환한다", async () => {
  const quota = setup({ fetchStatus: 429 });
  const quotaRes = await quota.get("?strategy=mobile&force=true");
  assert.equal(quotaRes.status, 429);
  assert.equal((await quotaRes.json()).error, "PSI_QUOTA");
  assert.deepEqual(quota.writes, []);

  const auth = setup({ fetchStatus: 403 });
  const authRes = await auth.get("?strategy=mobile&force=true");
  assert.equal(authRes.status, 502);
  assert.equal((await authRes.json()).error, "PSI_AUTH");
  assert.deepEqual(auth.writes, []);
});

test("runtimeError·URL 불일치·기기 불일치·점수 누락 응답은 거부하고 기존 캐시를 덮어쓰지 않는다", async () => {
  const cached = result("mobile");
  const invalidPayloads: Record<string, unknown>[] = [
    { runtimeError: { code: "FAILED_DOCUMENT_REQUEST" } },
    { finalDisplayedUrl: "https://example.com/" },
    { finalUrl: "https://www.born2smile.co.kr/?tracking=1" },
    { configSettings: { formFactor: "desktop" } },
    { categories: { performance: { score: null } } },
  ];
  for (const lighthouseOverride of invalidPayloads) {
    const api = setup({
      rows: [{ key: "psi-homepage-latest-mobile", data: cached }],
      lighthouseOverride,
    });
    const res = await api.get("?strategy=mobile&force=true");
    assert.equal(res.status, 502);
    assert.equal((await res.json()).error, "PSI_INVALID");
    assert.deepEqual(api.writes, []);
  }
});

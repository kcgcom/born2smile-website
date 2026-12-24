import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import * as vercelGlobalConfig from "@vercel/global-config";
import * as zodV4 from "zod/v4";
import { timingSafeStringEqual, extractBearerToken } from "../lib/secret-compare";
import { isSupabaseTimeoutError } from "../lib/supabase-errors";
import {
  SiteGlobalConfigWriteError,
  readSiteGlobalConfigItem,
  resetSiteGlobalConfigClientCache,
  siteGlobalConfigWriter,
} from "../lib/site-global-config";

function transpileFile(filePath: string) {
  return ts.transpileModule(readFileSync(filePath, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
}

const globalConfigCode = transpileFile("lib/site-global-config.ts");
const insurersCode = transpileFile("lib/insurance-insurers.ts");
const siteConfigSupabaseCode = transpileFile("lib/site-config-supabase.ts");
const routeCode = transpileFile("app/api/internal/clinic-status/route.ts");

function loadHarness(options: {
  fetchImpl?: typeof fetch;
  env?: Record<string, string | undefined>;
  existingInsurers?: unknown[] | null | Error;
  publishNoticeImpl?: (notice: unknown) => Promise<void>;
  updateInsurersImpl?: (items: unknown[], updatedBy: string) => Promise<void>;
  updateClinicResult?: boolean;
  updateLinksResult?: boolean;
  updateHoursResult?: "synced" | "failed" | "not-configured" | "unchanged";
  bundleImpl?: () => Promise<unknown>;
}) {
  const revalidatedPaths: string[] = [];
  const revalidatedCaches: Array<{ types: unknown; label: string }> = [];
  const capturedErrors: unknown[] = [];
  const updatedInsurersCalls: Array<{ items: unknown[]; updatedBy: string }> = [];
  const updatedHoursCalls: Array<{ data: unknown; updatedBy: string; options: unknown }> = [];
  let indexNowCalls = 0;
  let readInsurersCalls = 0;

  const env = {
    INTERNAL_SYNC_WRITE_TOKEN: "test-write-token",
    INTERNAL_SYNC_TOKEN: "test-read-token",
    SITE_HOURS_GLOBAL_CONFIG: "https://global-config.vercel.com/ecfg_test123?token=read-token",
    SITE_HOURS_GLOBAL_CONFIG_WRITE_TOKEN: "write-token",
    ...options.env,
  };

  function runModule(code: string, customRequire: (id: string) => unknown) {
    const mod = { exports: {} as Record<string, unknown> };
    runInNewContext(code, {
      module: mod,
      exports: mod.exports,
      require: customRequire,
      process: { ...process, env },
      fetch: options.fetchImpl ?? (async () => Response.json({})),
      Response,
      Request,
      Headers,
      URL,
      AbortSignal,
      Date,
      Math,
      Number,
      String,
      Promise,
      Error,
      Set,
      setTimeout,
      clearTimeout,
      console,
    });
    return mod.exports;
  }

  const globalConfigMod = runModule(globalConfigCode, (id) => {
    if (id === "@vercel/global-config") return vercelGlobalConfig;
    throw new Error(`Unexpected require in site-global-config: ${id}`);
  });

  const updatedClinics: unknown[] = [];
  const updatedLinks: unknown[] = [];
  const updatedClinicOptions: unknown[] = [];
  const updatedLinkOptions: unknown[] = [];
  const siteConfigSupabaseMock = {
    getSiteConfigDraftBundle: async () => {
      if (options.bundleImpl) return options.bundleImpl();
      return {
        hours: { schedule: [], exceptions: [], lunchTime: "", closedDays: "", notice: "" },
        clinic: { name: "서울본치과의원", fax: "031-988-2876" },
        links: { kakaoChannel: "", instagram: "", naverBlog: "", naverMap: "", kakaoMap: "" },
        holidays: {
          holidays: { "2026-12-25": "성탄절" },
          source: "kasi",
          syncedAt: "2026-12-20T00:00:00.000Z",
          years: [2026],
        },
      };
    },
    getSiteHours: async () => ({ schedule: [], exceptions: [], lunchTime: "", closedDays: "", notice: "" }),
    updateSiteHours: async (data: unknown, updatedBy: string, writeOptions?: unknown) => {
      updatedHoursCalls.push({ data, updatedBy, options: writeOptions });
      return options.updateHoursResult ?? "synced";
    },
    getSiteClinicDraft: async () => ({ name: "서울본치과의원", fax: "031-988-2876" }),
    updateSiteClinic: async (data: unknown, _updatedBy?: string, writeOptions?: unknown) => {
      updatedClinics.push(data);
      updatedClinicOptions.push(writeOptions);
      return options.updateClinicResult ?? true;
    },
    getSiteLinksDraft: async () => ({ kakaoChannel: "", instagram: "", naverBlog: "", naverMap: "", kakaoMap: "" }),
    updateSiteLinks: async (data: unknown, _updatedBy?: string, writeOptions?: unknown) => {
      updatedLinks.push(data);
      updatedLinkOptions.push(writeOptions);
      return options.updateLinksResult ?? true;
    },
    getSiteInsuranceInsurers: async () => {
      if (options.existingInsurers instanceof Error) throw options.existingInsurers;
      return options.existingInsurers ?? null;
    },
    getSiteInsuranceInsurersDraft: async () => {
      readInsurersCalls += 1;
      if (options.existingInsurers instanceof Error) throw options.existingInsurers;
      return options.existingInsurers ?? null;
    },
    updateSiteInsuranceInsurers: async (items: unknown[], updatedBy: string) => {
      updatedInsurersCalls.push({ items, updatedBy });
      if (options.updateInsurersImpl) {
        await options.updateInsurersImpl(items, updatedBy);
      }
    },
  };

  const insurersMod = runModule(insurersCode, (id) => {
    if (id === "zod/v4") return zodV4;
    if (id === "./site-config-supabase") return siteConfigSupabaseMock;
    if (id === "./supabase-errors") return { isSupabaseTimeoutError };
    throw new Error(`Unexpected require in insurance-insurers: ${id}`);
  });

  const routeMod = runModule(routeCode, (id) => {
    if (id === "next/cache") {
      return { revalidatePath: (path: string) => revalidatedPaths.push(path) };
    }
    if (id === "next/server") {
      return { after: (fn: () => void) => fn() };
    }
    if (id === "@sentry/nextjs") {
      return { captureException: (err: unknown) => capturedErrors.push(err) };
    }
    if (id === "@/lib/insurance-insurers") return insurersMod;
    if (id === "@/lib/site-global-config") return globalConfigMod;
    if (id === "@/lib/secret-compare") return { extractBearerToken, timingSafeStringEqual };
    if (id === "@/lib/site-config-supabase") return siteConfigSupabaseMock;
    if (id === "@/lib/korean-holidays-sync") {
      return {
        getSyncedKoreanHolidays: async () => ({
          holidays: { "2026-12-25": "성탄절" },
          source: "kasi",
          syncedAt: "2026-12-20T00:00:00.000Z",
          years: [2026],
        }),
      };
    }
    if (id === "@/lib/emergency-notice") {
      return {
        emergencyNoticeSchema: zodV4.z.object({ message: zodV4.z.string(), expiresAt: zodV4.z.string() }),
        publishEmergencyNotice: options.publishNoticeImpl ?? (async () => {}),
        readEmergencyNotice: async () => null,
      };
    }
    if (id === "@/app/api/admin/_lib/public-cache") {
      return {
        tryRevalidateSiteConfigCaches: (types: unknown, label: string) => {
          revalidatedCaches.push({ types, label });
          return { ok: true };
        },
      };
    }
    if (id === "@/lib/blog-validation") {
      const anySchema = zodV4.z.any();
      return {
        siteClinicSchema: anySchema,
        siteHoursExceptionsSchema: anySchema,
        siteHoursSchema: anySchema,
        siteLinksSchema: anySchema,
        siteRegularHoursSchema: anySchema,
      };
    }
    if (id === "@/lib/indexnow") {
      return {
        submitSiteConfigPagesToIndexNow: async () => {
          indexNowCalls += 1;
        },
      };
    }
    if (id === "@/lib/site-hours-storage") return { HOURS_EXCEPTIONS_TYPE: "hours_exceptions" };
    if (id === "@/lib/supabase-errors") return { isSupabaseTimeoutError };
    throw new Error(`Unexpected require in route: ${id}`);
  });

  return {
    globalConfigMod: globalConfigMod as {
      SiteGlobalConfigWriteError: typeof SiteGlobalConfigWriteError;
      siteGlobalConfigWriter: typeof siteGlobalConfigWriter;
    },
    insurersMod: insurersMod as {
      publishInsuranceInsurers: (items: unknown) => Promise<{ changed: boolean }>;
    },
    POST: routeMod.POST as (req: Request) => Promise<Response>,
    GET: routeMod.GET as (req: Request) => Promise<Response>,
    revalidatedPaths,
    revalidatedCaches,
    capturedErrors,
    updatedClinics,
    updatedLinks,
    updatedClinicOptions,
    updatedLinkOptions,
    updatedHoursCalls,
    updatedInsurersCalls,
    getIndexNowCalls: () => indexNowCalls,
    getReadInsurersCalls: () => readInsurersCalls,
  };
}

describe("siteGlobalConfigWriter error handling", () => {
  test("PATCH 429 응답 시 status와 Retry-After(초)를 담은 SiteGlobalConfigWriteError를 throw한다", async () => {
    const prevConfig = process.env.SITE_HOURS_GLOBAL_CONFIG;
    const prevToken = process.env.SITE_HOURS_GLOBAL_CONFIG_WRITE_TOKEN;
    const prevFetch = globalThis.fetch;

    process.env.SITE_HOURS_GLOBAL_CONFIG = "https://global-config.vercel.com/ecfg_test123?token=read-token";
    process.env.SITE_HOURS_GLOBAL_CONFIG_WRITE_TOKEN = "write-token";
    globalThis.fetch = (async () =>
      new Response("rate limited", {
        status: 429,
        headers: { "Retry-After": "45" },
      })) as typeof fetch;

    try {
      const write = siteGlobalConfigWriter();
      assert.ok(write);

      await assert.rejects(
        () => write("public_insurance_insurers", []),
        (err: unknown) => {
          assert.ok(err instanceof SiteGlobalConfigWriteError);
          assert.equal(err.status, 429);
          assert.equal(err.retryAfterSeconds, 45);
          assert.equal(err.message, "Site Global Config write failed (429)");
          return true;
        },
      );
    } finally {
      globalThis.fetch = prevFetch;
      if (prevConfig === undefined) delete process.env.SITE_HOURS_GLOBAL_CONFIG;
      else process.env.SITE_HOURS_GLOBAL_CONFIG = prevConfig;
      if (prevToken === undefined) delete process.env.SITE_HOURS_GLOBAL_CONFIG_WRITE_TOKEN;
      else process.env.SITE_HOURS_GLOBAL_CONFIG_WRITE_TOKEN = prevToken;
    }
  });

  test("Retry-After 헤더가 없거나 비정수일 때 null 또는 HTTP-date 초를 파싱한다", async () => {
    const prevConfig = process.env.SITE_HOURS_GLOBAL_CONFIG;
    const prevToken = process.env.SITE_HOURS_GLOBAL_CONFIG_WRITE_TOKEN;
    const prevFetch = globalThis.fetch;

    process.env.SITE_HOURS_GLOBAL_CONFIG = "https://global-config.vercel.com/ecfg_test123?token=read-token";
    process.env.SITE_HOURS_GLOBAL_CONFIG_WRITE_TOKEN = "write-token";

    try {
      globalThis.fetch = (async () => new Response("error", { status: 500 })) as typeof fetch;
      const write = siteGlobalConfigWriter();
      assert.ok(write);

      await assert.rejects(
        () => write("public_insurance_insurers", []),
        (err: unknown) => {
          assert.ok(err instanceof SiteGlobalConfigWriteError);
          assert.equal(err.status, 500);
          assert.equal(err.retryAfterSeconds, null);
          return true;
        },
      );

      const futureDate = new Date(Date.now() + 20_000).toUTCString();
      globalThis.fetch = (async () =>
        new Response("rate limited", {
          status: 429,
          headers: { "Retry-After": futureDate },
        })) as typeof fetch;

      await assert.rejects(
        () => write("public_insurance_insurers", []),
        (err: unknown) => {
          assert.ok(err instanceof SiteGlobalConfigWriteError);
          assert.equal(err.status, 429);
          assert.ok(err.retryAfterSeconds !== null && err.retryAfterSeconds >= 18 && err.retryAfterSeconds <= 21);
          return true;
        },
      );
    } finally {
      globalThis.fetch = prevFetch;
      if (prevConfig === undefined) delete process.env.SITE_HOURS_GLOBAL_CONFIG;
      else process.env.SITE_HOURS_GLOBAL_CONFIG = prevConfig;
      if (prevToken === undefined) delete process.env.SITE_HOURS_GLOBAL_CONFIG_WRITE_TOKEN;
      else process.env.SITE_HOURS_GLOBAL_CONFIG_WRITE_TOKEN = prevToken;
    }
  });
});

describe("readSiteGlobalConfigItem (@vercel/global-config SDK + timeout)", () => {
  test("SDK createClient().get()으로 단일 키를 읽고 404(미설정 키)는 undefined로 반환한다", async () => {
    const prevConfig = process.env.SITE_HOURS_GLOBAL_CONFIG;
    const prevFetch = globalThis.fetch;
    resetSiteGlobalConfigClientCache();

    process.env.SITE_HOURS_GLOBAL_CONFIG = "https://global-config.vercel.com/ecfg_test123?token=read-token";
    const requestedUrls: string[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      requestedUrls.push(url);
      if (url.includes("/item/missing_key")) {
        return new Response("not found", {
          status: 404,
          headers: { "x-edge-config-digest": "digest-1" },
        });
      }
      return new Response(JSON.stringify(1_800_000_500), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as typeof fetch;

    try {
      const val = await readSiteGlobalConfigItem("admin_session_revoked_before");
      assert.equal(val, 1_800_000_500);
      assert.ok(requestedUrls[0]?.includes("/ecfg_test123/item/admin_session_revoked_before"));

      const missing = await readSiteGlobalConfigItem("missing_key");
      assert.equal(missing, undefined);
    } finally {
      resetSiteGlobalConfigClientCache();
      globalThis.fetch = prevFetch;
      if (prevConfig === undefined) delete process.env.SITE_HOURS_GLOBAL_CONFIG;
      else process.env.SITE_HOURS_GLOBAL_CONFIG = prevConfig;
    }
  });

  test("SDK 응답이 타임아웃을 초과하면 오류를 던지고 뒤늦은 rejection을 안전하게 무시한다", async () => {
    const prevConfig = process.env.SITE_HOURS_GLOBAL_CONFIG;
    const prevFetch = globalThis.fetch;
    resetSiteGlobalConfigClientCache();

    process.env.SITE_HOURS_GLOBAL_CONFIG = "https://global-config.vercel.com/ecfg_test123?token=read-token";
    const pendingRejectors: Array<(reason?: unknown) => void> = [];
    globalThis.fetch = (async () =>
      new Promise<Response>((_resolve, reject) => {
        pendingRejectors.push(reject);
      })) as typeof fetch;

    try {
      await assert.rejects(
        () => readSiteGlobalConfigItem("admin_session_revoked_before", { timeoutMs: 25 }),
        /timed out \(25ms\)/,
      );
      // 타임아웃 이후 뒤늦게 reject되어도 unhandledRejection이 발생하지 않아야 함
      pendingRejectors.shift()?.(new Error("late network failure"));
      await new Promise((resolve) => setTimeout(resolve, 10));
    } finally {
      resetSiteGlobalConfigClientCache();
      globalThis.fetch = prevFetch;
      if (prevConfig === undefined) delete process.env.SITE_HOURS_GLOBAL_CONFIG;
      else process.env.SITE_HOURS_GLOBAL_CONFIG = prevConfig;
    }
  });
});

describe("publishInsuranceInsurers & POST /api/internal/clinic-status", () => {
  const sampleInsurers = [
    {
      insurer: "삼성화재",
      forms: [{ title: "치과치료확인서", officialUrl: "https://example.com/samsung.pdf" }],
    },
  ];

  test("기존 Supabase 값과 정규화 비교 시 동일하면 저장과 revalidatePath를 생략한다", async () => {
    const { POST, revalidatedPaths, updatedInsurersCalls, getReadInsurersCalls } = loadHarness({
      existingInsurers: [
        {
          forms: [{ officialUrl: "https://example.com/samsung.pdf", title: " 치과치료확인서 " }],
          insurer: " 삼성화재 ",
        },
      ],
    });

    const response = await POST(
      new Request("http://localhost/api/internal/clinic-status", {
        method: "POST",
        headers: {
          Authorization: "Bearer test-write-token",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          action: "updateInsuranceInsurers",
          data: sampleInsurers,
        }),
      }),
    );

    assert.equal(response.status, 200);
    const body = (await response.json()) as { ok: boolean };
    assert.equal(body.ok, true);
    assert.equal(getReadInsurersCalls(), 1);
    assert.deepEqual(updatedInsurersCalls, []);
    assert.deepEqual(revalidatedPaths, []);
  });

  test("초기 read 실패 시에도 Supabase 저장을 진행하고 변경 시 revalidatePath를 호출한다", async () => {
    const { POST, revalidatedPaths, updatedInsurersCalls, getReadInsurersCalls } = loadHarness({
      existingInsurers: new Error("upstream read error"),
    });

    const response = await POST(
      new Request("http://localhost/api/internal/clinic-status", {
        method: "POST",
        headers: {
          Authorization: "Bearer test-write-token",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          action: "updateInsuranceInsurers",
          data: sampleInsurers,
        }),
      }),
    );

    assert.equal(response.status, 200);
    assert.equal(getReadInsurersCalls(), 1);
    assert.equal(updatedInsurersCalls.length, 1);
    assert.equal(updatedInsurersCalls[0]?.updatedBy, "clinic-ops@internal");
    assert.deepEqual(revalidatedPaths, ["/insurance"]);
  });

  test("긴급 공지 Global Config 쓰기가 429를 반환하면 429 상태 코드와 Retry-After 헤더로 응답한다", async () => {
    const harness = loadHarness({
      publishNoticeImpl: async () => {
        throw new harness.globalConfigMod.SiteGlobalConfigWriteError(429, 30);
      },
    });
    const { POST, revalidatedPaths, capturedErrors } = harness;

    const response = await POST(
      new Request("http://localhost/api/internal/clinic-status", {
        method: "POST",
        headers: {
          Authorization: "Bearer test-write-token",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          action: "publishNotice",
          data: { message: "임시 휴진", expiresAt: "2099-12-31T23:59:59+09:00" },
        }),
      }),
    );

    assert.equal(response.status, 429);
    assert.equal(response.headers.get("retry-after"), "30");
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.deepEqual(revalidatedPaths, []);
    assert.equal(capturedErrors.length, 1);
  });

  test("Retry-After 없는 429는 429로 응답하고 일반 500 에러는 500을 유지한다", async () => {
    const h429 = loadHarness({
      publishNoticeImpl: async () => {
        throw new h429.globalConfigMod.SiteGlobalConfigWriteError(429, null);
      },
    });

    const res429 = await h429.POST(
      new Request("http://localhost/api/internal/clinic-status", {
        method: "POST",
        headers: {
          Authorization: "Bearer test-write-token",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          action: "publishNotice",
          data: { message: "임시 휴진", expiresAt: "2099-12-31T23:59:59+09:00" },
        }),
      }),
    );

    assert.equal(res429.status, 429);
    assert.equal(res429.headers.get("retry-after"), null);

    const h500 = loadHarness({
      updateInsurersImpl: async () => {
        throw new Error("Supabase write failed");
      },
    });

    const res500 = await h500.POST(
      new Request("http://localhost/api/internal/clinic-status", {
        method: "POST",
        headers: {
          Authorization: "Bearer test-write-token",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          action: "updateInsuranceInsurers",
          data: sampleInsurers,
        }),
      }),
    );

    assert.equal(res500.status, 500);
  });

  test("updateClinic(fax 포함) and updateLinks actions update site config and return clinic/links/holidays", async () => {
    const { POST, GET, updatedClinics, updatedLinks } = loadHarness({});

    const clinicPayload = { name: "서울본치과의원", phone: "031-988-2875", fax: "031-988-2876" };
    const resClinic = await POST(
      new Request("http://localhost/api/internal/clinic-status", {
        method: "POST",
        headers: {
          Authorization: "Bearer test-write-token",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ action: "updateClinic", data: clinicPayload }),
      }),
    );
    assert.equal(resClinic.status, 200);
    assert.deepEqual(updatedClinics, [clinicPayload]);

    const linksPayload = { kakaoChannel: "https://pf.kakao.com/test", instagram: "", naverBlog: "", naverMap: "", kakaoMap: "" };
    const resLinks = await POST(
      new Request("http://localhost/api/internal/clinic-status", {
        method: "POST",
        headers: {
          Authorization: "Bearer test-write-token",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ action: "updateLinks", data: linksPayload }),
      }),
    );
    assert.equal(resLinks.status, 200);
    assert.deepEqual(updatedLinks, [linksPayload]);

    const resGet = await GET(
      new Request("http://localhost/api/internal/clinic-status", {
        method: "GET",
        headers: { Authorization: "Bearer test-read-token" },
      }),
    );
    assert.equal(resGet.status, 200);
    const body = (await resGet.json()) as {
      clinic?: { name?: string; fax?: string };
      links?: Record<string, string>;
      holidays?: Record<string, string>;
    };
    assert.equal(body.clinic?.name, "서울본치과의원");
    assert.equal(body.clinic?.fax, "031-988-2876");
    assert.equal(typeof body.links, "object");
    assert.equal(body.holidays?.["2026-12-25"], "성탄절");
  });

  test("Supabase 타임아웃 시 GET/POST는 504를 반환하고 보험사 초기 조회 타임아웃은 연쇄 저장을 중단한다", async () => {
    const timeoutError = new Error("Site config insurance insurers read failed", {
      cause: { code: "TIMEOUT", message: "Request timed out" },
    });
    const hPost = loadHarness({
      existingInsurers: timeoutError,
    });

    const resPost = await hPost.POST(
      new Request("http://localhost/api/internal/clinic-status", {
        method: "POST",
        headers: {
          Authorization: "Bearer test-write-token",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          action: "updateInsuranceInsurers",
          data: sampleInsurers,
        }),
      }),
    );

    assert.equal(resPost.status, 504);
    assert.equal(hPost.getReadInsurersCalls(), 1);
    assert.deepEqual(hPost.updatedInsurersCalls, []);
    assert.equal(hPost.capturedErrors.length, 1);

    const hGet = loadHarness({
      bundleImpl: async () => {
        throw new Error("Site config read failed", {
          cause: { code: "TIMEOUT", message: "Request timed out" },
        });
      },
    });
    const resGet = await hGet.GET(
      new Request("http://localhost/api/internal/clinic-status", {
        method: "GET",
        headers: { Authorization: "Bearer test-read-token" },
      }),
    );
    assert.equal(resGet.status, 504);
    assert.equal(hGet.capturedErrors.length, 1);
  });

  test("clinic/links/hours 변경이 없을 때 POST /api/internal/clinic-status는 skipIfUnchanged를 전달하고 캐시·IndexNow를 생략한다", async () => {
    const h = loadHarness({
      updateClinicResult: false,
      updateLinksResult: false,
      updateHoursResult: "unchanged",
    });

    for (const payload of [
      { action: "updateClinic", data: { name: "서울본치과의원" } },
      { action: "updateLinks", data: { kakaoChannel: "https://pf.kakao.com/test" } },
      { action: "updateHours", data: { schedule: [], exceptions: [], lunchTime: "", closedDays: "", notice: "" } },
    ]) {
      const res = await h.POST(
        new Request("http://localhost/api/internal/clinic-status", {
          method: "POST",
          headers: {
            Authorization: "Bearer test-write-token",
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        }),
      );
      assert.equal(res.status, 200);
      const body = (await res.json()) as { ok: boolean };
      assert.equal(body.ok, true);
    }

    assert.deepEqual(JSON.parse(JSON.stringify(h.updatedClinicOptions)), [{ skipIfUnchanged: true }]);
    assert.deepEqual(JSON.parse(JSON.stringify(h.updatedLinkOptions)), [{ skipIfUnchanged: true }]);
    assert.deepEqual(JSON.parse(JSON.stringify(h.updatedHoursCalls[0]?.options)), { skipIfUnchanged: true });
    assert.deepEqual(h.revalidatedCaches, []);
    assert.equal(h.getIndexNowCalls(), 0);
  });

  test("clinic/links/hours가 변경되면 캐시 재검증과 IndexNow 제출을 실행한다", async () => {
    const h = loadHarness({
      updateClinicResult: true,
      updateLinksResult: true,
      updateHoursResult: "synced",
    });

    for (const payload of [
      { action: "updateClinic", data: { name: "서울본치과의원" } },
      { action: "updateLinks", data: { kakaoChannel: "https://pf.kakao.com/test" } },
      { action: "updateHours", data: { schedule: [], exceptions: [], lunchTime: "", closedDays: "", notice: "" } },
    ]) {
      const res = await h.POST(
        new Request("http://localhost/api/internal/clinic-status", {
          method: "POST",
          headers: {
            Authorization: "Bearer test-write-token",
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        }),
      );
      assert.equal(res.status, 200);
    }

    assert.equal(h.revalidatedCaches.length, 3);
    assert.equal(h.getIndexNowCalls(), 3);
  });
});

describe("site-config-supabase skipIfUnchanged write guard", () => {
  type StoredRow = { type: string; data: unknown; updated_at: string; updated_by?: string };

  function loadSiteConfigHarness(initialRows: StoredRow[]) {
    const store = new Map<string, StoredRow>(initialRows.map((row) => [row.type, { ...row }]));
    const upserts: Array<{ rows: StoredRow[] }> = [];
    const updates: Array<{ type: string; data: unknown }> = [];
    const revalidatedTags: string[] = [];
    let globalConfigSyncCalls = 0;

    const adminMock = {
      from: (table: string) => {
        assert.equal(table, "site_config");
        return {
          select: () => ({
            eq: (_col: string, val: string) => ({
              maybeSingle: async () => ({
                data: store.has(val) ? { ...store.get(val)! } : null,
                error: null,
              }),
            }),
            in: async (_col: string, vals: string[]) => ({
              data: vals.flatMap((v) => (store.has(v) ? [{ ...store.get(v)! }] : [])),
              error: null,
            }),
          }),
          upsert: (payload: StoredRow | StoredRow[]) => {
            const rows = Array.isArray(payload) ? payload : [payload];
            upserts.push({ rows });
            for (const row of rows) {
              store.set(row.type, { ...row });
            }
            const result = { error: null };
            return Object.assign(Promise.resolve(result), {
              select: () => ({
                maybeSingle: async () => ({ data: { type: rows[0]?.type }, error: null }),
              }),
            });
          },
          update: (change: { data: unknown; updated_at: string; updated_by: string }) => ({
            eq: (_col1: string, typeVal: string) => ({
              eq: (_col2: string, updatedAtVal: string) => ({
                select: () => ({
                  maybeSingle: async () => {
                    const existing = store.get(typeVal);
                    if (!existing || existing.updated_at !== updatedAtVal) {
                      return { data: null, error: null };
                    }
                    const next: StoredRow = { type: typeVal, ...change };
                    store.set(typeVal, next);
                    updates.push({ type: typeVal, data: change.data });
                    return { data: { type: typeVal }, error: null };
                  },
                }),
              }),
            }),
          }),
        };
      },
    };

    const mod = { exports: {} as Record<string, unknown> };
    runInNewContext(siteConfigSupabaseCode, {
      module: mod,
      exports: mod.exports,
      require: (id: string) => {
        if (id === "react") return { cache: <T>(fn: T) => fn };
        if (id === "next/cache") {
          return {
            unstable_cache: <T>(fn: T) => fn,
            revalidateTag: (tag: string) => revalidatedTags.push(tag),
            unstable_noStore: () => {},
          };
        }
        if (id === "./cache-tags") {
          return {
            IMMEDIATE_REVALIDATE_PROFILE: { expire: 0 },
            safeRevalidateTag: (tag: string) => {
              revalidatedTags.push(tag);
              return true;
            },
          };
        }
        if (id === "./site-config-local") {
          return {
            localSiteConfig: () => null,
            assertLiveSiteConfigWrite: () => {},
            readSiteConfigSnapshot: () => ({ hours: {} }),
            siteConfigSource: () => "live",
          };
        }
        if (id === "./date") return { getTodayKST: () => "2026-12-23" };
        if (id === "./blog-validation") return { siteHoursSchema: { parse: <T>(v: T) => v } };
        if (id === "./korean-holidays") return { FIXTURE_KOREAN_HOLIDAYS: {} };
        if (id === "./site-hours-global-config") {
          return {
            readGlobalConfigHours: async () => null,
            syncGlobalConfigHours: async () => {
              globalConfigSyncCalls += 1;
              return true;
            },
          };
        }
        if (id === "./site-hours-storage") {
          return {
            HOURS_EXCEPTIONS_TYPE: "hours-exceptions",
            mergeStoredSiteHours: (r: Record<string, unknown> | undefined, e: { exceptions?: unknown } | undefined) =>
              e?.exceptions === undefined ? { ...r } : { ...r, exceptions: e.exceptions },
          };
        }
        if (id === "./supabase-admin") return { getSupabaseAdmin: () => adminMock };
        if (id === "@/components/themes/season-schedules") {
          return { defaultSiteThemeConfig: () => ({}), normalizeSiteThemeConfig: <T>(v: T) => v };
        }
        if (id === "./constants") {
          return {
            CLINIC_BASE: { name: "서울본치과의원" },
            CLINIC_INSURANCE_BASE: {},
            LINKS: { kakaoChannel: "https://pf.kakao.com/default", instagram: "", naverBlog: "", naverMap: "", kakaoMap: "" },
            HOURS: { schedule: [], exceptions: [], lunchTime: "", closedDays: "", notice: "" },
            enrichClinicWithContact: <T>(v: T) => v,
          };
        }
        throw new Error(`Unexpected require in site-config-supabase: ${id}`);
      },
      process,
      Date,
      Math,
      Number,
      String,
      Promise,
      Error,
      Object,
      Array,
      JSON,
      console,
    });

    return {
      updateSiteClinic: mod.exports.updateSiteClinic as (
        data: Record<string, unknown>,
        updatedBy: string,
        options?: { skipIfUnchanged?: boolean },
      ) => Promise<boolean>,
      updateSiteLinks: mod.exports.updateSiteLinks as (
        data: Record<string, unknown>,
        updatedBy: string,
        options?: { skipIfUnchanged?: boolean },
      ) => Promise<boolean>,
      updateSiteHours: mod.exports.updateSiteHours as (
        data: Record<string, unknown>,
        updatedBy: string,
        options?: { skipIfUnchanged?: boolean },
      ) => Promise<string>,
      upserts,
      updates,
      revalidatedTags,
      getGlobalConfigSyncCalls: () => globalConfigSyncCalls,
    };
  }

  test("updateSiteClinic/updateSiteLinks는 skipIfUnchanged=true일 때 동일 데이터(키 순서·undefined 차이 포함) 쓰기를 생략한다", async () => {
    const h = loadSiteConfigHarness([
      {
        type: "clinic",
        data: { name: "서울본치과의원", phone: "031-988-2875", fax: "031-988-2876" },
        updated_at: "2026-12-23T00:00:00.000Z",
      },
      {
        type: "links",
        data: { kakaoChannel: "https://pf.kakao.com/default", instagram: "", naverBlog: "", naverMap: "", kakaoMap: "" },
        updated_at: "2026-12-23T00:00:00.000Z",
      },
    ]);

    const clinicChanged = await h.updateSiteClinic(
      { fax: "031-988-2876", phone: "031-988-2875", name: "서울본치과의원", slogan: undefined },
      "clinic-ops@internal",
      { skipIfUnchanged: true },
    );
    const linksChanged = await h.updateSiteLinks(
      { kakaoChannel: "https://pf.kakao.com/default" },
      "clinic-ops@internal",
      { skipIfUnchanged: true },
    );

    assert.equal(clinicChanged, false);
    assert.equal(linksChanged, false);
    assert.equal(h.upserts.length, 0);
    assert.deepEqual(h.revalidatedTags, []);

    // 기본 호출(관리자 수동 저장)은 값이 같아도 강제 재저장·재검증을 수행한다.
    const forcedClinic = await h.updateSiteClinic(
      { name: "서울본치과의원", phone: "031-988-2875", fax: "031-988-2876" },
      "admin@clinic",
    );
    assert.equal(forcedClinic, true);
    assert.equal(h.upserts.length, 1);
    assert.deepEqual(h.revalidatedTags, ["site-config-clinic"]);
  });

  test("DB 행이 아직 없으면 기본값과 같더라도 skipIfUnchanged=true에서 최초 저장을 수행한다", async () => {
    const h = loadSiteConfigHarness([]);

    const changed = await h.updateSiteLinks(
      { kakaoChannel: "https://pf.kakao.com/default" },
      "clinic-ops@internal",
      { skipIfUnchanged: true },
    );
    assert.equal(changed, true);
    assert.equal(h.upserts.length, 1);
    assert.deepEqual(h.revalidatedTags, ["site-config-links"]);
  });

  test("updateSiteHours는 skipIfUnchanged=true에서 미변경 시 쓰기·Global Config 동기화를 생략하고, 예외만 바뀌면 예외 행만 저장한다", async () => {
    const regularHours = {
      schedule: [{ day: "월", time: "09:30 - 18:30", open: true }],
      lunchTime: "13:00 - 14:00",
      closedDays: "일요일",
      notice: "",
    };
    const exceptions = [{ date: "2026-12-25", open: false, time: "", note: "성탄절" }];

    const h = loadSiteConfigHarness([
      { type: "hours", data: regularHours, updated_at: "2026-12-23T00:00:00.000Z" },
      { type: "hours-exceptions", data: { exceptions }, updated_at: "2026-12-23T00:00:00.000Z" },
    ]);

    // 1) 정규시간 + 예외 모두 동일 → no-op
    const statusSame = await h.updateSiteHours(
      {
        ...regularHours,
        schedule: [{ day: "월", time: "09:30 - 18:30", open: true, note: undefined }],
        exceptions,
      },
      "clinic-ops@internal",
      { skipIfUnchanged: true },
    );
    assert.equal(statusSame, "unchanged");
    assert.equal(h.upserts.length, 0);
    assert.equal(h.getGlobalConfigSyncCalls(), 0);

    // 2) 정규시간만 단독 전달(동일) → no-op
    const statusRegularSame = await h.updateSiteHours(
      regularHours,
      "clinic-ops@internal",
      { skipIfUnchanged: true },
    );
    assert.equal(statusRegularSame, "unchanged");
    assert.equal(h.updates.length, 0);
    assert.equal(h.getGlobalConfigSyncCalls(), 0);

    // 3) 예외만 변경 → hours-exceptions 행만 1건 upsert + Global Config 동기화
    const nextExceptions = [...exceptions, { date: "2027-01-01", open: false, time: "", note: "신정" }];
    const statusExceptionChanged = await h.updateSiteHours(
      { ...regularHours, exceptions: nextExceptions },
      "clinic-ops@internal",
      { skipIfUnchanged: true },
    );
    assert.equal(statusExceptionChanged, "synced");
    assert.equal(h.upserts.length, 1);
    assert.deepEqual(
      Array.from(h.upserts[0]?.rows ?? [], (row) => row.type),
      ["hours-exceptions"],
    );
    assert.equal(h.getGlobalConfigSyncCalls(), 1);

    // 4) 기본 호출(관리자 수동 저장)은 값이 같아도 재저장·Global Config 재동기화 수행
    const statusForced = await h.updateSiteHours(
      { ...regularHours, exceptions: nextExceptions },
      "admin@clinic",
    );
    assert.equal(statusForced, "synced");
    assert.equal(h.upserts.length, 2);
    assert.equal(h.getGlobalConfigSyncCalls(), 2);
  });
});

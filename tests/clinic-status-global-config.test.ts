import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import * as zodV4 from "zod/v4";
import { timingSafeStringEqual, extractBearerToken } from "../lib/secret-compare";
import { isSupabaseTimeoutError } from "../lib/supabase-errors";
import {
  SiteGlobalConfigWriteError,
  siteGlobalConfigWriter,
} from "../lib/site-global-config";

function transpileFile(filePath: string) {
  return ts.transpileModule(readFileSync(filePath, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
}

const globalConfigCode = transpileFile("lib/site-global-config.ts");
const insurersCode = transpileFile("lib/insurance-insurers.ts");
const routeCode = transpileFile("app/api/internal/clinic-status/route.ts");

function loadHarness(options: {
  fetchImpl?: typeof fetch;
  env?: Record<string, string | undefined>;
  existingInsurers?: unknown[] | null | Error;
  publishNoticeImpl?: (notice: unknown) => Promise<void>;
  updateInsurersImpl?: (items: unknown[], updatedBy: string) => Promise<void>;
  bundleImpl?: () => Promise<unknown>;
}) {
  const revalidatedPaths: string[] = [];
  const capturedErrors: unknown[] = [];
  const updatedInsurersCalls: Array<{ items: unknown[]; updatedBy: string }> = [];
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
      console,
    });
    return mod.exports;
  }

  const globalConfigMod = runModule(globalConfigCode, (id) => {
    throw new Error(`Unexpected require in site-global-config: ${id}`);
  });

  const updatedClinics: unknown[] = [];
  const updatedLinks: unknown[] = [];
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
    updateSiteHours: async () => {},
    getSiteClinicDraft: async () => ({ name: "서울본치과의원", fax: "031-988-2876" }),
    updateSiteClinic: async (data: unknown) => { updatedClinics.push(data); },
    getSiteLinksDraft: async () => ({ kakaoChannel: "", instagram: "", naverBlog: "", naverMap: "", kakaoMap: "" }),
    updateSiteLinks: async (data: unknown) => { updatedLinks.push(data); },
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
    if (id === "@/app/api/admin/_lib/public-cache") return { tryRevalidateSiteConfigCaches: () => {} };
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
    if (id === "@/lib/indexnow") return { submitSiteConfigPagesToIndexNow: async () => {} };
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
    capturedErrors,
    updatedClinics,
    updatedLinks,
    updatedInsurersCalls,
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
});

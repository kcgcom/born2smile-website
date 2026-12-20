import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import * as zodV4 from "zod/v4";
import { timingSafeStringEqual, extractBearerToken } from "../lib/secret-compare";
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
  fetchImpl: typeof fetch;
  env?: Record<string, string | undefined>;
}) {
  const revalidatedPaths: string[] = [];
  const capturedErrors: unknown[] = [];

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
      fetch: options.fetchImpl,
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

  const insurersMod = runModule(insurersCode, (id) => {
    if (id === "zod/v4") return zodV4;
    if (id === "./site-global-config") return globalConfigMod;
    throw new Error(`Unexpected require in insurance-insurers: ${id}`);
  });

  const updatedClinics: unknown[] = [];
  const updatedLinks: unknown[] = [];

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
    if (id === "@/lib/site-config-supabase") {
      return {
        getSiteHours: async () => ({ schedule: [], exceptions: [], lunchTime: "", closedDays: "", notice: "" }),
        updateSiteHours: async () => {},
        getSiteClinicDraft: async () => ({ name: "서울본치과의원" }),
        updateSiteClinic: async (data: unknown) => { updatedClinics.push(data); },
        getSiteLinksDraft: async () => ({ kakaoChannel: "", instagram: "", naverBlog: "", naverMap: "", kakaoMap: "" }),
        updateSiteLinks: async (data: unknown) => { updatedLinks.push(data); },
      };
    }
    if (id === "@/lib/emergency-notice") {
      return {
        emergencyNoticeSchema: zodV4.z.object({ message: zodV4.z.string(), expiresAt: zodV4.z.string() }),
        publishEmergencyNotice: async () => {},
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

  test("기존 Global Config 값과 정규화 비교 시 동일하면 PATCH와 revalidatePath를 생략한다", async () => {
    const methods: string[] = [];
    const { POST, revalidatedPaths } = loadHarness({
      fetchImpl: (async (_input, init) => {
        const method = init?.method ?? "GET";
        methods.push(method);
        if (method === "GET") {
          return Response.json({
            public_insurance_insurers: [
              {
                forms: [{ officialUrl: "https://example.com/samsung.pdf", title: " 치과치료확인서 " }],
                insurer: " 삼성화재 ",
              },
            ],
          });
        }
        throw new Error("PATCH should not be called for unchanged data");
      }) as typeof fetch,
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
    assert.deepEqual(methods, ["GET"]);
    assert.deepEqual(revalidatedPaths, []);
  });

  test("초기 read 실패 시에도 PATCH를 진행하고 변경 시 revalidatePath를 호출한다", async () => {
    const methods: string[] = [];
    const { POST, revalidatedPaths } = loadHarness({
      fetchImpl: (async (_input, init) => {
        const method = init?.method ?? "GET";
        methods.push(method);
        if (method === "GET") {
          return new Response("upstream read error", { status: 503 });
        }
        return Response.json({ status: "ok" });
      }) as typeof fetch,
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
    assert.deepEqual(methods, ["GET", "PATCH"]);
    assert.deepEqual(revalidatedPaths, ["/insurance"]);
  });

  test("업스트림 PATCH가 429를 반환하면 429 상태 코드와 Retry-After 헤더로 응답한다", async () => {
    const { POST, revalidatedPaths, capturedErrors } = loadHarness({
      fetchImpl: (async (_input, init) => {
        const method = init?.method ?? "GET";
        if (method === "GET") {
          return Response.json({ public_insurance_insurers: [] });
        }
        return new Response("Too Many Requests", {
          status: 429,
          headers: { "Retry-After": "30" },
        });
      }) as typeof fetch,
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

    assert.equal(response.status, 429);
    assert.equal(response.headers.get("retry-after"), "30");
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.deepEqual(revalidatedPaths, []);
    assert.equal(capturedErrors.length, 1);
  });

  test("업스트림 PATCH가 Retry-After 없는 429를 반환해도 429로 응답하고 500 에러는 500을 유지한다", async () => {
    const { POST: post429NoHeader } = loadHarness({
      fetchImpl: (async (_input, init) => {
        if ((init?.method ?? "GET") === "GET") {
          return Response.json({ public_insurance_insurers: [] });
        }
        return new Response("Too Many Requests", { status: 429 });
      }) as typeof fetch,
    });

    const res429 = await post429NoHeader(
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

    assert.equal(res429.status, 429);
    assert.equal(res429.headers.get("retry-after"), null);

    const { POST: post500 } = loadHarness({
      fetchImpl: (async (_input, init) => {
        if ((init?.method ?? "GET") === "GET") {
          return Response.json({ public_insurance_insurers: [] });
        }
        return new Response("Internal Server Error", { status: 500 });
      }) as typeof fetch,
    });

    const res500 = await post500(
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

  test("updateClinic and updateLinks actions update site config and return clinic/links", async () => {
    const { POST, GET, updatedClinics, updatedLinks } = loadHarness({
      fetchImpl: (async () => Response.json({})) as typeof fetch,
    });

    const clinicPayload = { name: "서울본치과의원", phone: "031-988-2875" };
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
    const body = (await resGet.json()) as { clinic?: { name?: string }; links?: Record<string, string> };
    assert.equal(body.clinic?.name, "서울본치과의원");
    assert.equal(typeof body.links, "object");
  });
});

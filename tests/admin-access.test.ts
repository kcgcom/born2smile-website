import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { canOpenStaffPage, canUseAdminApi, hasPasswordAuthentication, OWNER_ACCESS, STAFF_ACCESS, type AdminAccess } from "../lib/admin-access";
import { siteHoursExceptionsSchema, siteHoursSchema, siteRegularHoursSchema } from "../lib/blog-validation";
import { HOURS } from "../lib/constants";
import { HOURS_EXCEPTIONS_TYPE, mergeStoredSiteHours } from "../lib/site-hours-storage";

test("Google 세션과 인증 수단이 누락된 세션은 직원 비밀번호 로그인으로 인정하지 않는다", () => {
  assert.equal(hasPasswordAuthentication([{ method: "oauth" }]), false);
  assert.equal(hasPasswordAuthentication(undefined), false);
  assert.equal(hasPasswordAuthentication(["password"]), true);
  assert.equal(hasPasswordAuthentication([{ method: "password" }]), true);
});

test("직원은 콘텐츠·행정 업무를 사용하고 원장 전용 화면과 API는 차단된다", () => {
  const staff = STAFF_ACCESS;
  assert.equal(canOpenStaffPage("/staff/posts/draft"), true);
  assert.equal(canOpenStaffPage("/admin/system/monitoring"), false);
  for (const path of [
    "/staff", "/staff/closures", "/staff/first-visit/review", "/staff/insurance-forms",
    "/staff/posts", "/staff/preview/restorative/draft",
  ]) {
    assert.equal(canOpenStaffPage(path), true, path);
  }
  for (const retiredPath of [
    "/staff/tasks", "/staff/review", "/staff/revisions/example",
    "/staff/schedule", "/staff/images", "/staff/posts/new",
  ]) {
    assert.equal(canOpenStaffPage(retiredPath), false, retiredPath);
  }
  assert.equal(canOpenStaffPage("/staff/operations/accounts"), false);
  assert.equal(canOpenStaffPage("/staff/posts/draft/unknown"), false);
  assert.equal(canOpenStaffPage("/admin/operations/insurance-forms"), false);
  assert.equal(canOpenStaffPage("/staff/first-visit"), false);
  assert.equal(canOpenStaffPage("/admin/content/posts"), false);
  assert.equal(canUseAdminApi(staff, "GET", "/api/admin/site-config/clinic"), true);
  assert.equal(canUseAdminApi(staff, "GET", "/api/admin/site-config/hours"), true);
  for (const method of ["GET", "PUT", "DELETE"]) {
    assert.equal(canUseAdminApi(staff, method, "/api/admin/emergency-notice"), true);
  }
  assert.equal(canUseAdminApi(staff, "POST", "/api/admin/emergency-notice"), false);
  assert.equal(canUseAdminApi(staff, "PUT", "/api/admin/site-config/clinic"), false);
  assert.equal(canUseAdminApi(staff, "PUT", "/api/admin/site-config/hours"), false);
  assert.equal(canUseAdminApi(staff, "PATCH", "/api/admin/site-config/clinic"), false);
  assert.equal(canUseAdminApi(staff, "PATCH", "/api/admin/site-config/hours"), true);
  assert.equal(canUseAdminApi(staff, "POST", "/api/admin/site-config/hours"), true);
  assert.equal(canUseAdminApi(staff, "POST", "/api/admin/site-config/clinic"), false);
  assert.equal(canUseAdminApi(staff, "GET", "/api/admin/site-config/links"), false);
  assert.equal(canUseAdminApi(staff, "PUT", "/api/admin/site-config/links"), false);
  assert.equal(canUseAdminApi(OWNER_ACCESS, "PUT", "/api/admin/site-config/links"), true);
  assert.equal(canUseAdminApi(OWNER_ACCESS, "PUT", "/api/admin/site-config/hours"), true);
  assert.equal(canUseAdminApi(staff, "GET", "/api/admin/blog-posts"), true);
  assert.equal(canUseAdminApi(staff, "PUT", "/api/admin/site-config/schedule"), false);
  assert.equal(canUseAdminApi(staff, "POST", "/api/admin/publication-review"), true);
  assert.equal(canUseAdminApi(staff, "POST", "/api/admin/content-revisions/123/apply"), false);
  assert.equal(canUseAdminApi(staff, "GET", "/api/dev/pagespeed"), false);
  assert.equal(canUseAdminApi(staff, "GET", "/api/admin/accounts"), false);
  assert.equal(canUseAdminApi(staff, "GET", "/api/admin/insurance-forms"), true);
  assert.equal(canUseAdminApi(staff, "GET", "/api/admin/insurance-forms/00000000-0000-4000-8000-000000000001"), true);
  assert.equal(canUseAdminApi(staff, "POST", "/api/admin/insurance-forms"), true);
  assert.equal(canUseAdminApi(staff, "POST", "/api/admin/insurance-forms/00000000-0000-4000-8000-000000000001"), false);
  assert.equal(canUseAdminApi(staff, "DELETE", "/api/admin/insurance-forms/00000000-0000-4000-8000-000000000001"), false);
  assert.equal(canUseAdminApi(staff, "PUT", "/api/admin/accounts"), false);
  assert.equal(canUseAdminApi(OWNER_ACCESS, "POST", "/api/admin/content-revisions/123/apply"), true);
});

test("기본 진료시간과 예외 일정의 부분 저장은 해당 항목만 허용한다", () => {
  const exceptions = [{ date: "2026-12-25", open: false, time: "휴진" }];
  assert.deepEqual(siteHoursExceptionsSchema.parse({ exceptions }), { exceptions });
  for (const field of ["schedule", "lunchTime", "closedDays", "notice"]) {
    assert.equal(siteHoursExceptionsSchema.safeParse({ exceptions, [field]: "" }).success, false);
  }
  const regular = { schedule: [{ day: "월요일", open: true, time: "" }], lunchTime: "", closedDays: "", notice: "" };
  assert.deepEqual(siteRegularHoursSchema.parse(regular), regular);
  assert.equal(siteRegularHoursSchema.safeParse({ ...regular, exceptions }).success, false);
});

test("기본 진료시간 행이 저장 도중 바뀌면 최신 값에 다시 병합한다", async () => {
  const compiled = ts.transpileModule(readFileSync("lib/site-config-supabase.ts", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exceptions = [{ date: "2026-12-25", open: false, time: "휴진" }];
  let row = { data: { lunchTime: "13:00 - 14:00", notice: "" }, updated_at: "2026-11-23T00:00:00.000Z" };
  let attempts = 0;
  let invalidations = 0;
  const eq = () => ({ maybeSingle: async () => ({ data: row }) });
  const from = () => ({
    select: () => ({
      eq,
      in: async () => ({ data: [
        { type: "hours", data: row.data },
        { type: HOURS_EXCEPTIONS_TYPE, data: { exceptions } },
      ] }),
    }),
    update: (change: typeof row) => ({
      eq: () => ({
        eq: (column: string, previous: string) => ({
          select: () => ({
            maybeSingle: async () => {
              assert.equal(column, "updated_at");
              if (attempts++ === 0) {
                row = { data: { ...row.data, lunchTime: "12:30 - 13:30" }, updated_at: "2026-11-23T00:00:01.000Z" };
              }
              if (row.updated_at !== previous) return { data: null };
              row = change;
              return { data: { type: "hours" } };
            },
          }),
        }),
      }),
    }),
  });
  const exports: { updateSiteHours?: (patch: { notice: string }, email: string) => Promise<string> } = {};
  const passthrough = (callback: unknown) => callback;
  const mocks: Record<string, unknown> = {
    react: { cache: passthrough },
    "next/cache": { unstable_cache: passthrough, revalidateTag: () => { invalidations++; } },
    "./cache-tags": { safeRevalidateTag: () => { invalidations++; } },
    "./site-config-local": { assertLiveSiteConfigWrite: () => {} },
    "./supabase-admin": { getSupabaseAdmin: () => ({ from }) },
    "./blog-validation": { siteHoursSchema },
    "./site-hours-storage": { HOURS_EXCEPTIONS_TYPE, mergeStoredSiteHours },
    "./constants": { HOURS },
    "./site-hours-global-config": {
      syncGlobalConfigHours: async (readCurrent: () => Promise<{ hours: { lunchTime: string; exceptions: typeof exceptions } }>) => {
        const { hours } = await readCurrent();
        assert.equal(hours.lunchTime, "12:30 - 13:30");
        assert.deepEqual(hours.exceptions, exceptions);
        return true;
      },
    },
  };
  runInNewContext(compiled, { exports, require: (id: string) => mocks[id] ?? {} });
  assert.equal(await exports.updateSiteHours!({ notice: "안내 변경" }, "owner@example.invalid"), "synced");
  assert.equal(row.data.lunchTime, "12:30 - 13:30");
  assert.equal(row.data.notice, "안내 변경");
  assert.equal(Object.hasOwn(row.data, "exceptions"), false);
  assert.equal(attempts, 2);
  assert.equal(invalidations, 1);
});

test("원장 이메일 환경변수만 원장 권한을 부여하고 구 직원 환경변수는 무시한다", () => {
  const compiled = ts.transpileModule(readFileSync("lib/admin-role-server.ts", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText;
  const exports: { getAdminAccess?: (email: string) => AdminAccess | null } = {};
  runInNewContext(compiled, {
    exports,
    require: () => ({ OWNER_ACCESS }),
    process: { env: {
      ADMIN_EMAILS: " Owner@example.invalid ",
      ADMIN_CONTENT_EMAILS: "writer@example.invalid",
      ADMIN_STAFF_EMAILS: "staff@example.invalid",
    } },
  });
  const access = exports.getAdminAccess!;
  assert.equal(access("owner@example.invalid"), OWNER_ACCESS);
  assert.equal(access("staff@example.invalid"), null);
  assert.equal(access("writer@example.invalid"), null);
  assert.equal(access("unknown@example.invalid"), null);
});

test("직원 권한은 DB 계정 상태를 따르며 원장은 DB 장애와 관계없이 접근할 수 있다", async () => {
  const code = ts.transpileModule(readFileSync("lib/admin-account-store.ts", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText;
  let result: { data: unknown; error: unknown } = { data: { enabled: false, permissions: ["staff"] }, error: null };
  let reads = 0;
  const query = {
    select: () => query, eq: () => query,
    maybeSingle: async () => { reads++; return result; },
  };
  const exports: { resolveAdminAccess?: (email: string) => Promise<AdminAccess | null> } = {};
  runInNewContext(code, {
    exports,
    require: (id: string) => id === "./admin-role-server" ? {
      getAdminAccess: (email: string) => email === "owner@example.invalid" ? OWNER_ACCESS : null,
    } : id === "./admin-access" ? { STAFF_ACCESS }
      : id === "./supabase-errors" ? { isMissingTableError: (error?: { code?: string | null } | null) => error?.code === "42P01" || error?.code === "PGRST205" }
      : { getSupabaseAdmin: () => ({ from: () => query }) },
  });
  const resolve = exports.resolveAdminAccess!;
  assert.equal(await resolve("staff@example.invalid"), null);
  result = { data: { enabled: true, permissions: ["content"] }, error: null };
  assert.equal(await resolve("staff@example.invalid"), STAFF_ACCESS);
  result = { data: null, error: { code: "PGRST205" } };
  assert.equal(await resolve("staff@example.invalid"), null);
  result = { data: null, error: { code: "NETWORK" } };
  await assert.rejects(resolve("staff@example.invalid"));
  assert.equal(await resolve("owner@example.invalid"), OWNER_ACCESS);
  assert.equal(reads, 4);
});

for (const [file, method] of [
  ["app/api/admin/blog-posts/route.ts", "POST"],
  ["app/api/admin/blog-posts/[slug]/route.ts", "PUT"],
] as const) {
  test(`콘텐츠 관리자의 ${method} 발행 요청은 DB 접근 전에 거부한다`, async () => {
    const compiled = ts.transpileModule(readFileSync(file, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    const exports: Record<string, (request: Request, context: { params: Promise<{ slug: string }> }) => Promise<Response>> = {};
    const mocks: Record<string, unknown> = {
      "../_lib/auth": {
        verifyAdminRequest: async () => ({ ok: true, access: STAFF_ACCESS }),
        forbidden: (message: string) => ({ status: 403, message }),
        unauthorizedResponse: (error: { status: number }) => Response.json(error, { status: error.status }),
      },
      "@/lib/blog-validation": {
        blogPostSchema: { parse: (body: unknown) => body },
        blogPostUpdateSchema: { parse: (body: unknown) => body },
      },
    };
    runInNewContext(compiled, {
      exports,
      Response,
      require: (id: string) => mocks[id === "../../_lib/auth" ? "../_lib/auth" : id] ?? {},
    });
    const response = await exports[method](
      new Request("https://example.invalid/api/admin/blog-posts", {
        method,
        body: JSON.stringify({ published: true, date: "2030-01-01" }),
      }),
      { params: Promise.resolve({ slug: "draft" }) },
    );
    assert.equal(response.status, 403);
  });
}

test("verifyAdminRequest는 읽기 GET은 getClaims 로컬 검증을, 쓰기·민감 경로는 getUser 실시간 검증을 사용한다", async () => {
  const { classifyAgentContentAccess } = await import("../lib/agent-content-access");
  const { extractBearerToken, timingSafeStringEqual } = await import("../lib/secret-compare");
  const compiled = ts.transpileModule(readFileSync("app/api/admin/_lib/auth.ts", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  let getUserCalls = 0;
  let getClaimsCalls = 0;
  const claimsByToken: Record<string, Record<string, unknown>> = {
    "hdr.owner.sig": {
      role: "authenticated",
      sub: "owner-sub",
      email: "owner@example.invalid",
    },
    "hdr.staff.sig": {
      role: "authenticated",
      sub: "staff-sub",
      email: "staff@example.invalid",
      amr: [{ method: "password" }],
    },
    "hdr.staff-oauth.sig": {
      role: "authenticated",
      sub: "staff-sub",
      email: "staff@example.invalid",
      amr: [{ method: "oauth" }],
    },
    "hdr.anon.sig": {
      role: "anon",
      sub: "anon-sub",
      email: "owner@example.invalid",
    },
  };
  const exports: {
    verifyAdminRequest?: (request: Request) => Promise<{ ok: boolean; status?: number; email?: string }>;
  } = {};
  const mocks: Record<string, unknown> = {
    "@/lib/supabase-admin": {
      getSupabaseAdmin: () => ({
        auth: {
          getUser: async (token: string) => {
            getUserCalls++;
            if (token === "hdr.owner.sig") {
              return { data: { user: { email: "owner@example.invalid" } }, error: null };
            }
            if (token === "hdr.staff.sig" || token === "hdr.staff-oauth.sig") {
              return { data: { user: { email: "staff@example.invalid" } }, error: null };
            }
            return { data: { user: null }, error: null };
          },
          getClaims: async (token: string) => {
            getClaimsCalls++;
            const claims = claimsByToken[token];
            return claims ? { data: { claims }, error: null } : { data: null, error: new Error("invalid") };
          },
        },
      }),
    },
    "@/lib/agent-content-access": { classifyAgentContentAccess },
    "@/lib/secret-compare": { extractBearerToken, timingSafeStringEqual },
    "@/lib/admin-access": { canUseAdminApi, hasPasswordAuthentication, OWNER_ACCESS },
    "@/lib/admin-account-store": {
      resolveAdminAccess: async (email?: string) => {
        if (email === "owner@example.invalid") return OWNER_ACCESS;
        if (email === "staff@example.invalid") return STAFF_ACCESS;
        return null;
      },
    },
  };
  runInNewContext(compiled, {
    exports,
    Headers,
    Response,
    URL,
    process: { env: { ADMIN_CLI_SECRET: "cli-secret", AGENT_CONTENT_SECRET: "agent-secret" } },
    require: (id: string) => mocks[id] ?? {},
  });
  const verify = exports.verifyAdminRequest!;
  const makeRequest = (token: string, path = "/api/admin/blog-posts", method = "GET") =>
    new Request(`https://example.invalid${path}`, { method, headers: { Authorization: `Bearer ${token}` } });

  for (const invalidToken of ["test-only-access-token", "wrong-secret", "two.parts", "a.b.c.d", "a..c", "bad!.pay.sig"]) {
    const result = await verify(makeRequest(invalidToken, "/api/admin-presence"));
    assert.equal(result.ok, false, invalidToken);
    assert.equal(result.status, 401, invalidToken);
  }
  assert.equal(getUserCalls, 0);
  assert.equal(getClaimsCalls, 0);

  const cliResult = await verify(makeRequest("cli-secret"));
  assert.equal(cliResult.ok, true);
  assert.equal(cliResult.email, "cli@admin");

  const agentResult = await verify(makeRequest("agent-secret"));
  assert.equal(agentResult.ok, true);
  assert.equal(agentResult.email, "agent:content");
  assert.equal(getUserCalls, 0);
  assert.equal(getClaimsCalls, 0);

  // 읽기 전용 GET: getClaims 로컬 검증만 호출 (getUser 미호출)
  const ownerGet = await verify(makeRequest("hdr.owner.sig", "/api/admin/blog-posts", "GET"));
  assert.equal(ownerGet.ok, true);
  assert.equal(ownerGet.email, "owner@example.invalid");
  assert.equal(getUserCalls, 0);
  assert.equal(getClaimsCalls, 1);

  // anon/비인증 role JWT는 401로 차단
  const anonGet = await verify(makeRequest("hdr.anon.sig", "/api/admin/blog-posts", "GET"));
  assert.equal(anonGet.ok, false);
  assert.equal(anonGet.status, 401);
  assert.equal(getUserCalls, 0);
  assert.equal(getClaimsCalls, 2);

  // 직원 GET: getClaims 1회 결과의 amr을 재사용 (중복 getClaims·getUser 없음)
  const staffGet = await verify(makeRequest("hdr.staff.sig", "/api/admin/blog-posts", "GET"));
  assert.equal(staffGet.ok, true);
  assert.equal(staffGet.email, "staff@example.invalid");
  assert.equal(getUserCalls, 0);
  assert.equal(getClaimsCalls, 3);

  const staffOauthGet = await verify(makeRequest("hdr.staff-oauth.sig", "/api/admin/blog-posts", "GET"));
  assert.equal(staffOauthGet.ok, false);
  assert.equal(staffOauthGet.status, 403);
  assert.equal(getUserCalls, 0);
  assert.equal(getClaimsCalls, 4);

  // 쓰기 요청 및 민감 GET 경로: getUser 실시간 세션 검증 유지
  for (const [path, method] of [
    ["/api/admin/blog-posts", "POST"],
    ["/api/admin/auth-check", "GET"],
    ["/api/admin/accounts", "GET"],
    ["/api/admin/accounts/password", "GET"],
    ["/api/dev/env-value?key=SITE_URL", "GET"],
  ] as const) {
    const previousUserCalls: number = getUserCalls;
    const result = await verify(makeRequest("hdr.owner.sig", path, method));
    assert.equal(result.ok, true, `${method} ${path}`);
    assert.equal(getUserCalls, previousUserCalls + 1, `${method} ${path} should call getUser`);
  }
});

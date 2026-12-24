import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { canUseAdminApi, hasPasswordAuthentication, OWNER_ACCESS, STAFF_ACCESS, type AdminAccess } from "../lib/admin-access";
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
  assert.equal(canUseAdminApi(staff, "GET", "/api/admin/site-config/clinic"), true);
  assert.equal(canUseAdminApi(staff, "GET", "/api/admin/site-config/hours"), true);
  assert.equal(canUseAdminApi(staff, "PUT", "/api/admin/site-config/clinic"), false);
  assert.equal(canUseAdminApi(staff, "PUT", "/api/admin/site-config/hours"), false);
  assert.equal(canUseAdminApi(staff, "PATCH", "/api/admin/site-config/clinic"), false);
  assert.equal(canUseAdminApi(staff, "PATCH", "/api/admin/site-config/hours"), true);
  assert.equal(canUseAdminApi(staff, "POST", "/api/admin/site-config/hours"), true);
  assert.equal(canUseAdminApi(staff, "POST", "/api/admin/site-config/clinic"), false);
  assert.equal(canUseAdminApi(staff, "GET", "/api/admin/site-config/links"), false);
  assert.equal(canUseAdminApi(staff, "PUT", "/api/admin/site-config/links"), false);
  assert.equal(canUseAdminApi(staff, "GET", "/api/admin/site-config/theme"), false);
  assert.equal(canUseAdminApi(staff, "PUT", "/api/admin/site-config/theme"), false);
  assert.equal(canUseAdminApi(OWNER_ACCESS, "GET", "/api/admin/site-config/theme"), true);
  assert.equal(canUseAdminApi(OWNER_ACCESS, "PUT", "/api/admin/site-config/theme"), true);
  assert.equal(canUseAdminApi(OWNER_ACCESS, "PUT", "/api/admin/site-config/links"), true);
  assert.equal(canUseAdminApi(OWNER_ACCESS, "PUT", "/api/admin/site-config/hours"), true);
  assert.equal(canUseAdminApi(staff, "GET", "/api/admin/blog-posts"), true);
  assert.equal(canUseAdminApi(staff, "PUT", "/api/admin/site-config/schedule"), false);
  assert.equal(canUseAdminApi(staff, "POST", "/api/admin/publication-review"), true);
  assert.equal(canUseAdminApi(staff, "POST", "/api/admin/content-revisions/123/apply"), false);
  assert.equal(canUseAdminApi(staff, "GET", "/api/dev/pagespeed"), false);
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

test("resolveAdminAccess는 DB 조회 없이 ADMIN_EMAILS 원장 화이트리스트만 허용한다", async () => {
  const code = ts.transpileModule(readFileSync("lib/admin-account-store.ts", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText;
  const exports: { resolveAdminAccess?: (email: string) => Promise<AdminAccess | null> } = {};
  runInNewContext(code, {
    exports,
    require: (id: string) => {
      if (id === "./admin-role-server") {
        return {
          getAdminAccess: (email: string) => email === "owner@example.invalid" ? OWNER_ACCESS : null,
        };
      }
      throw new Error(`Unexpected require in admin-account-store: ${id}`);
    },
  });
  const resolve = exports.resolveAdminAccess!;
  assert.equal(await resolve("owner@example.invalid"), OWNER_ACCESS);
  assert.equal(await resolve("staff@example.invalid"), null);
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

test("verifyAdminRequest는 CLI·에이전트 Bearer 키와 서명 HttpOnly 세션 쿠키(+CSRF 검사)를 검증한다", async () => {
  const { classifyAgentContentAccess } = await import("../lib/agent-content-access");
  const { extractBearerToken, timingSafeStringEqual } = await import("../lib/secret-compare");
  const adminSession = await import("../lib/admin-session");
  const sessionSecret = "test-admin-session-secret-0123456789";

  const compiled = ts.transpileModule(readFileSync("app/api/admin/_lib/auth.ts", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;

  let revokedBefore: number | null = null;
  const exports: {
    verifyAdminRequest?: (request: Request) => Promise<{ ok: boolean; status?: number; email?: string; session?: { mode: string } }>;
  } = {};
  const mocks: Record<string, unknown> = {
    "@/lib/agent-content-access": { classifyAgentContentAccess },
    "@/lib/secret-compare": { extractBearerToken, timingSafeStringEqual },
    "@/lib/admin-access": { canUseAdminApi, OWNER_ACCESS },
    "@/lib/admin-account-store": {
      resolveAdminAccess: async (email?: string) => (email === "owner@example.invalid" ? OWNER_ACCESS : null),
    },
    "@/lib/admin-session": {
      ...adminSession,
      verifyAdminSessionToken: (token: string | null | undefined) =>
        adminSession.verifyAdminSessionToken(token, { secret: sessionSecret }),
    },
    "@/lib/admin-session-revocation": {
      isAdminSessionRevoked: async (session: { iat: number }) =>
        revokedBefore !== null && session.iat < revokedBefore,
    },
  };
  runInNewContext(compiled, {
    exports,
    Headers,
    Response,
    URL,
    Set,
    process: { env: { ADMIN_CLI_SECRET: "cli-secret", AGENT_CONTENT_SECRET: "agent-secret" } },
    require: (id: string) => mocks[id] ?? {},
  });
  const verify = exports.verifyAdminRequest!;
  const makeBearerRequest = (token: string, path = "/api/admin/blog-posts", method = "GET") =>
    new Request(`https://example.invalid${path}`, { method, headers: { Authorization: `Bearer ${token}` } });

  // 잘못된 Bearer 토큰은 즉시 401
  for (const invalidToken of ["test-only-access-token", "wrong-secret", "hdr.owner.sig"]) {
    const result = await verify(makeBearerRequest(invalidToken, "/api/admin/blog-posts"));
    assert.equal(result.ok, false, invalidToken);
    assert.equal(result.status, 401, invalidToken);
  }

  // CLI / Agent Bearer 인증 유지
  const cliResult = await verify(makeBearerRequest("cli-secret"));
  assert.equal(cliResult.ok, true);
  assert.equal(cliResult.email, "cli@admin");

  const agentResult = await verify(makeBearerRequest("agent-secret"));
  assert.equal(agentResult.ok, true);
  assert.equal(agentResult.email, "agent:content");

  // 쿠키 없음 / 변조 쿠키 → 401
  const noCookie = await verify(new Request("https://example.invalid/api/admin/blog-posts"));
  assert.equal(noCookie.ok, false);
  assert.equal(noCookie.status, 401);

  const badCookie = await verify(new Request("https://example.invalid/api/admin/blog-posts", {
    headers: { Cookie: `${adminSession.ADMIN_SESSION_COOKIE_NAME}=v1.tampered.sig` },
  }));
  assert.equal(badCookie.ok, false);
  assert.equal(badCookie.status, 401);

  // 정상 서명 원장 쿠키 GET
  const { token: ownerToken } = adminSession.createAdminSessionToken({
    email: "owner@example.invalid",
    mode: "trusted",
    secret: sessionSecret,
  });
  const cookieHeader = `${adminSession.ADMIN_SESSION_COOKIE_NAME}=${encodeURIComponent(ownerToken)}`;

  const ownerGet = await verify(new Request("https://example.invalid/api/admin/blog-posts", {
    headers: { Cookie: cookieHeader },
  }));
  assert.equal(ownerGet.ok, true);
  assert.equal(ownerGet.email, "owner@example.invalid");
  assert.equal(ownerGet.session?.mode, "trusted");

  // 화이트리스트에 없는 이메일 서명 쿠키 → 403
  const { token: nonOwnerToken } = adminSession.createAdminSessionToken({
    email: "other@example.invalid",
    mode: "short",
    secret: sessionSecret,
  });
  const nonOwnerGet = await verify(new Request("https://example.invalid/api/admin/blog-posts", {
    headers: { Cookie: `${adminSession.ADMIN_SESSION_COOKIE_NAME}=${encodeURIComponent(nonOwnerToken)}` },
  }));
  assert.equal(nonOwnerGet.ok, false);
  assert.equal(nonOwnerGet.status, 403);

  // 쿠키 기반 쓰기 요청: 타 출처 Origin 또는 Origin/Sec-Fetch-Site 누락 → 403 CSRF 차단
  const crossOriginPost = await verify(new Request("https://example.invalid/api/admin/blog-posts", {
    method: "POST",
    headers: { Cookie: cookieHeader, Origin: "https://evil.example" },
  }));
  assert.equal(crossOriginPost.ok, false);
  assert.equal(crossOriginPost.status, 403);

  const missingOriginPost = await verify(new Request("https://example.invalid/api/admin/blog-posts", {
    method: "POST",
    headers: { Cookie: cookieHeader },
  }));
  assert.equal(missingOriginPost.ok, false);
  assert.equal(missingOriginPost.status, 403);

  // 동일 출처 Origin POST → 통과
  const sameOriginPost = await verify(new Request("https://example.invalid/api/admin/blog-posts", {
    method: "POST",
    headers: { Cookie: cookieHeader, Origin: "https://example.invalid" },
  }));
  assert.equal(sameOriginPost.ok, true);
  assert.equal(sameOriginPost.email, "owner@example.invalid");

  // 다른 기기에서 회수된 세션(iat < revokedBefore) → 즉시 401 차단
  revokedBefore = Math.floor(Date.now() / 1000) + 10;
  const revokedGet = await verify(new Request("https://example.invalid/api/admin/blog-posts", {
    headers: { Cookie: cookieHeader },
  }));
  assert.equal(revokedGet.ok, false);
  assert.equal(revokedGet.status, 401);
});

import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import {
  ADMIN_OAUTH_COOKIE_NAME,
  ADMIN_SESSION_COOKIE_NAME,
  SHORT_SESSION_TTL_SECONDS,
  TRUSTED_REFRESH_THRESHOLD_SECONDS,
  TRUSTED_SESSION_TTL_SECONDS,
  createAdminSessionToken,
  createOAuthStateToken,
  extractCookieValue,
  hasCookie,
  isSameOriginStateChange,
  resolveRequestOrigin,
  sanitizeAdminReturnTo,
  serializeAdminSessionCookie,
  serializeClearAdminSessionCookie,
  serializeClearOAuthStateCookie,
  shouldRefreshAdminSession,
  shouldUseSecureCookie,
  verifyAdminSessionToken,
  verifyOAuthStateToken,
} from "../lib/admin-session";
import {
  GOOGLE_JWKS_ENDPOINT,
  buildGoogleAuthorizationUrl,
  createPkcePair,
  exchangeGoogleCodeForEmail,
  resetGoogleJwksCache,
  verifyGoogleIdTokenClaims,
  verifyGoogleIdTokenSignature,
} from "../lib/admin-google-oauth";
import {
  ADMIN_SESSION_REVOKED_BEFORE_KEY,
  SessionRevocationNotConfiguredError,
  isAdminSessionRevoked,
  readAdminSessionRevokedBefore,
  resetAdminSessionRevocationCache,
  revokeAdminSessionsBefore,
} from "../lib/admin-session-revocation";

const TEST_SECRET = "super-secret-admin-session-key-123456";

function makeFakeIdToken(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${header}.${body}.signature`;
}

function createTestRsaJwkPair(kid: string) {
  const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const jwk = { ...(publicKey.export({ format: "jwk" }) as Record<string, unknown>), kid, use: "sig", alg: "RS256" };
  return {
    jwk,
    signIdToken(payload: Record<string, unknown>, headerOverride?: Record<string, unknown>): string {
      const encodedHeader = Buffer.from(
        JSON.stringify({ alg: "RS256", typ: "JWT", kid, ...headerOverride }),
      ).toString("base64url");
      const encodedPayload = Buffer.from(JSON.stringify(payload)).toString("base64url");
      const signature = sign(
        "RSA-SHA256",
        Buffer.from(`${encodedHeader}.${encodedPayload}`, "utf8"),
        privateKey,
      ).toString("base64url");
      return `${encodedHeader}.${encodedPayload}.${signature}`;
    },
  };
}

describe("admin-session signed HttpOnly cookie tokens", () => {
  test("short(4시간) 및 trusted(30일) 세션 토큰을 생성·검증하고 만료·변조·시크릿 불일치를 차단한다", () => {
    const now = 1_800_000_000;

    const shortSession = createAdminSessionToken({
      email: "Owner@Born2Smile.co.kr",
      mode: "short",
      nowSeconds: now,
      secret: TEST_SECRET,
    });
    const verifiedShort = verifyAdminSessionToken(shortSession.token, {
      nowSeconds: now + SHORT_SESSION_TTL_SECONDS - 1,
      secret: TEST_SECRET,
    });
    assert.ok(verifiedShort);
    assert.equal(verifiedShort.email, "owner@born2smile.co.kr");
    assert.equal(verifiedShort.mode, "short");
    assert.equal(verifiedShort.exp - verifiedShort.iat, SHORT_SESSION_TTL_SECONDS);

    // 4시간 경과 시 만료
    assert.equal(
      verifyAdminSessionToken(shortSession.token, {
        nowSeconds: now + SHORT_SESSION_TTL_SECONDS,
        secret: TEST_SECRET,
      }),
      null,
    );

    // 다른 시크릿(로테이션) → 즉시 무효화
    assert.equal(
      verifyAdminSessionToken(shortSession.token, {
        nowSeconds: now + 10,
        secret: "rotated-different-secret-9999999999",
      }),
      null,
    );

    // 페이로드 변조 → 서명 불일치 거부
    const [prefix, , sig] = shortSession.token.split(".");
    const tamperedPayload = Buffer.from(
      JSON.stringify({ ...shortSession.payload, email: "attacker@evil.example" }),
    ).toString("base64url");
    assert.equal(
      verifyAdminSessionToken(`${prefix}.${tamperedPayload}.${sig}`, {
        nowSeconds: now + 10,
        secret: TEST_SECRET,
      }),
      null,
    );

    // trusted 세션은 30일 유효
    const trustedSession = createAdminSessionToken({
      email: "owner@born2smile.co.kr",
      mode: "trusted",
      nowSeconds: now,
      secret: TEST_SECRET,
    });
    const verifiedTrusted = verifyAdminSessionToken(trustedSession.token, {
      nowSeconds: now + TRUSTED_SESSION_TTL_SECONDS - 60,
      secret: TEST_SECRET,
    });
    assert.ok(verifiedTrusted);
    assert.equal(verifiedTrusted.mode, "trusted");
  });

  test("슬라이딩 갱신은 trusted 모드에서 24시간 이상 경과했을 때만 true를 반환한다", () => {
    const now = 1_800_000_000;
    const shortPayload = createAdminSessionToken({
      email: "owner@born2smile.co.kr",
      mode: "short",
      nowSeconds: now,
      secret: TEST_SECRET,
    }).payload;
    const trustedPayload = createAdminSessionToken({
      email: "owner@born2smile.co.kr",
      mode: "trusted",
      nowSeconds: now,
      secret: TEST_SECRET,
    }).payload;

    assert.equal(shouldRefreshAdminSession(shortPayload, now + TRUSTED_REFRESH_THRESHOLD_SECONDS + 10), false);
    assert.equal(shouldRefreshAdminSession(trustedPayload, now + TRUSTED_REFRESH_THRESHOLD_SECONDS - 1), false);
    assert.equal(shouldRefreshAdminSession(trustedPayload, now + TRUSTED_REFRESH_THRESHOLD_SECONDS), true);
  });

  test("쿠키 직렬화는 short는 세션 쿠키(Max-Age 생략), trusted는 30일 Max-Age를 설정한다", () => {
    const shortCookie = serializeAdminSessionCookie("tok", "short", true);
    assert.ok(shortCookie.includes(`${ADMIN_SESSION_COOKIE_NAME}=tok`));
    assert.ok(shortCookie.includes("HttpOnly"));
    assert.ok(shortCookie.includes("SameSite=Lax"));
    assert.ok(shortCookie.includes("Secure"));
    assert.equal(shortCookie.includes("Max-Age="), false);

    const trustedCookie = serializeAdminSessionCookie("tok", "trusted", false);
    assert.ok(trustedCookie.includes(`Max-Age=${TRUSTED_SESSION_TTL_SECONDS}`));
    assert.equal(trustedCookie.includes("Secure"), false);

    const clearCookie = serializeClearAdminSessionCookie(true);
    assert.ok(clearCookie.includes("Max-Age=0"));
    assert.ok(clearCookie.includes("Secure"));
  });

  test("OAuth state 토큰과 returnTo 경로를 안전하게 검증·정규화한다", () => {
    assert.equal(sanitizeAdminReturnTo("/admin/content/posts?tab=draft"), "/admin/content/posts?tab=draft");
    assert.equal(sanitizeAdminReturnTo("/admin/login"), "/admin/operations/overview");
    assert.equal(sanitizeAdminReturnTo("//evil.example/admin"), "/admin/operations/overview");
    assert.equal(sanitizeAdminReturnTo("https://evil.example"), "/admin/operations/overview");
    assert.equal(sanitizeAdminReturnTo("/admin\\evil"), "/admin/operations/overview");

    const now = 1_800_000_000;
    const stateToken = createOAuthStateToken({
      state: "state-123",
      codeVerifier: "verifier-456",
      nonce: "nonce-789",
      mode: "trusted",
      returnTo: "/admin/content/tasks",
      nowSeconds: now,
      secret: TEST_SECRET,
    });
    const verified = verifyOAuthStateToken(stateToken, { nowSeconds: now + 60, secret: TEST_SECRET });
    assert.ok(verified);
    assert.equal(verified.state, "state-123");
    assert.equal(verified.mode, "trusted");
    assert.equal(verified.returnTo, "/admin/content/tasks");

    assert.equal(verifyOAuthStateToken(stateToken, { nowSeconds: now + 601, secret: TEST_SECRET }), null);
  });

  test("쿠키 파싱과 Same-Origin CSRF 검증이 정상 동작한다", () => {
    assert.equal(
      extractCookieValue(`foo=1; ${ADMIN_SESSION_COOKIE_NAME}=v1.abc.def; bar=2`, ADMIN_SESSION_COOKIE_NAME),
      "v1.abc.def",
    );

    assert.equal(
      isSameOriginStateChange(new Request("https://www.born2smile.co.kr/api/admin/auth/logout", {
        method: "POST",
        headers: { Origin: "https://www.born2smile.co.kr" },
      })),
      true,
    );
    assert.equal(
      isSameOriginStateChange(new Request("https://www.born2smile.co.kr/api/admin/auth/logout", {
        method: "POST",
        headers: { Origin: "https://evil.example" },
      })),
      false,
    );
    // Origin/Referer 없이 Sec-Fetch-Site: same-origin만 있는 요청은 거부
    assert.equal(
      isSameOriginStateChange(new Request("https://www.born2smile.co.kr/api/admin/auth/logout", {
        method: "POST",
        headers: { "Sec-Fetch-Site": "same-origin" },
      })),
      false,
    );
    assert.equal(
      isSameOriginStateChange(new Request("https://www.born2smile.co.kr/api/admin/auth/logout", {
        method: "POST",
        headers: {
          Origin: "https://www.born2smile.co.kr",
          "Sec-Fetch-Site": "same-origin",
        },
      })),
      true,
    );
    assert.equal(
      isSameOriginStateChange(new Request("https://www.born2smile.co.kr/api/admin/auth/logout", {
        method: "POST",
        headers: {
          Origin: "https://www.born2smile.co.kr",
          "Sec-Fetch-Site": "cross-site",
        },
      })),
      false,
    );
    assert.equal(
      isSameOriginStateChange(new Request("https://www.born2smile.co.kr/api/admin/auth/logout", {
        method: "POST",
        headers: { Referer: "https://www.born2smile.co.kr/admin/operations/settings" },
      })),
      true,
    );
    assert.equal(
      isSameOriginStateChange(new Request("https://www.born2smile.co.kr/api/admin/auth/logout", {
        method: "POST",
        headers: { Referer: "https://evil.example/admin" },
      })),
      false,
    );
    assert.equal(
      isSameOriginStateChange(new Request("https://www.born2smile.co.kr/api/admin/auth/logout", {
        method: "POST",
        headers: { Referer: "not-a-valid-url" },
      })),
      false,
    );
    assert.equal(
      isSameOriginStateChange(new Request("https://www.born2smile.co.kr/api/admin/auth/logout", {
        method: "POST",
      })),
      false,
    );
  });
});

describe("admin-google-oauth helpers", () => {
  test("PKCE 쌍과 Google OAuth 인증 URL을 생성한다", () => {
    const pkce = createPkcePair();
    assert.ok(pkce.codeVerifier.length >= 40);
    assert.ok(pkce.codeChallenge.length >= 40);

    const authUrl = new URL(buildGoogleAuthorizationUrl({
      clientId: "google-client-id",
      redirectUri: "https://www.born2smile.co.kr/api/admin/auth/callback",
      state: "st",
      codeChallenge: pkce.codeChallenge,
      nonce: "nn",
    }));
    assert.equal(authUrl.origin, "https://accounts.google.com");
    assert.equal(authUrl.searchParams.get("scope"), "openid email");
    assert.equal(authUrl.searchParams.get("code_challenge_method"), "S256");
    assert.equal(authUrl.searchParams.get("prompt"), "select_account");
    assert.equal(authUrl.searchParams.get("nonce"), "nn");
  });

  test("Google ID 토큰의 iss·aud·nonce·email_verified·exp를 엄격히 검증한다", async () => {
    const now = 1_800_000_000;
    const validToken = makeFakeIdToken({
      iss: "https://accounts.google.com",
      aud: "google-client-id",
      nonce: "expected-nonce",
      email: "Owner@Born2Smile.co.kr",
      email_verified: true,
      exp: now + 3600,
    });
    assert.deepEqual(
      verifyGoogleIdTokenClaims(validToken, {
        clientId: "google-client-id",
        expectedNonce: "expected-nonce",
        nowSeconds: now,
      }),
      { email: "owner@born2smile.co.kr" },
    );

    // nonce 불일치 거부
    assert.throws(() =>
      verifyGoogleIdTokenClaims(validToken, {
        clientId: "google-client-id",
        expectedNonce: "other-nonce",
        nowSeconds: now,
      }),
    );

    // email_verified !== true 거부
    const unverifiedToken = makeFakeIdToken({
      iss: "https://accounts.google.com",
      aud: "google-client-id",
      nonce: "expected-nonce",
      email: "owner@born2smile.co.kr",
      email_verified: false,
      exp: now + 3600,
    });
    assert.throws(() =>
      verifyGoogleIdTokenClaims(unverifiedToken, {
        clientId: "google-client-id",
        expectedNonce: "expected-nonce",
        nowSeconds: now,
      }),
    );

    // JWKS RS256 서명 검증 + 캐시 + 키 로테이션 + 변조 차단
    resetGoogleJwksCache();
    const key1 = createTestRsaJwkPair("kid-1");
    const key2 = createTestRsaJwkPair("kid-2");
    let jwksFetchCount = 0;
    let activeKeys = [key1.jwk];

    const jwksFetch: typeof fetch = async (input) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      if (url === GOOGLE_JWKS_ENDPOINT) {
        jwksFetchCount += 1;
        return Response.json(
          { keys: activeKeys },
          { headers: { "Cache-Control": "public, max-age=3600" } },
        );
      }
      throw new Error(`Unexpected fetch URL: ${url}`);
    };

    const signedByKey1 = key1.signIdToken({
      iss: "https://accounts.google.com",
      aud: "google-client-id",
      nonce: "expected-nonce",
      email: "owner@born2smile.co.kr",
      email_verified: true,
      exp: Math.floor(Date.now() / 1000) + 3600,
    });

    await verifyGoogleIdTokenSignature(signedByKey1, { fetchImpl: jwksFetch, nowMs: 1_000 });
    await verifyGoogleIdTokenSignature(signedByKey1, { fetchImpl: jwksFetch, nowMs: 2_000 });
    assert.equal(jwksFetchCount, 1);

    // 페이로드 변조 → 서명 불일치 거부
    const [hdr, , sig] = signedByKey1.split(".");
    const forgedPayload = Buffer.from(
      JSON.stringify({ email: "attacker@evil.example", email_verified: true }),
    ).toString("base64url");
    await assert.rejects(
      () => verifyGoogleIdTokenSignature(`${hdr}.${forgedPayload}.${sig}`, { fetchImpl: jwksFetch, nowMs: 3_000 }),
      /Invalid Google ID token signature/,
    );

    // 허용되지 않는 알고리즘 거부
    const wrongAlgToken = key1.signIdToken({ email: "owner@born2smile.co.kr" }, { alg: "HS256" });
    await assert.rejects(
      () => verifyGoogleIdTokenSignature(wrongAlgToken, { fetchImpl: jwksFetch, nowMs: 3_000 }),
      /Unsupported Google ID token algorithm/,
    );

    // 키 로테이션(kid-2) → 캐시 미스 시 JWKS 1회 재조회 후 통과
    activeKeys = [key1.jwk, key2.jwk];
    const signedByKey2 = key2.signIdToken({
      iss: "https://accounts.google.com",
      aud: "google-client-id",
      nonce: "expected-nonce",
      email: "owner@born2smile.co.kr",
      email_verified: true,
      exp: Math.floor(Date.now() / 1000) + 3600,
    });
    await verifyGoogleIdTokenSignature(signedByKey2, { fetchImpl: jwksFetch, nowMs: 4_000 });
    assert.equal(jwksFetchCount, 2);

    // exchangeGoogleCodeForEmail 통합 확인 (토큰 교환 + JWKS 서명 검증 + 클레임 검증)
    const exchanged = await exchangeGoogleCodeForEmail({
      code: "auth-code",
      codeVerifier: "verifier",
      redirectUri: "https://www.born2smile.co.kr/api/admin/auth/callback",
      expectedNonce: "expected-nonce",
      clientId: "google-client-id",
      clientSecret: "google-client-secret",
      fetchImpl: async (input) => {
        const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
        if (url === GOOGLE_JWKS_ENDPOINT) {
          return Response.json({ keys: [key2.jwk] });
        }
        return Response.json({ id_token: signedByKey2 });
      },
    });
    assert.deepEqual(exchanged, { email: "owner@born2smile.co.kr" });
  });
});

describe("admin-session-revocation Global Config store", () => {
  test("revokedBefore 이전(iat < revokedBefore) 세션은 회수되고, 동일·이후 세션은 유지된다", async () => {
    resetAdminSessionRevocationCache();
    let reads = 0;
    const readItem = async (key: string) => {
      assert.equal(key, ADMIN_SESSION_REVOKED_BEFORE_KEY);
      reads += 1;
      return 1_800_000_500;
    };

    assert.equal(await isAdminSessionRevoked({ iat: 1_800_000_499 }, { readItem, nowMs: 1000 }), true);
    assert.equal(await isAdminSessionRevoked({ iat: 1_800_000_500 }, { readItem, nowMs: 2000 }), false);
    assert.equal(await isAdminSessionRevoked({ iat: 1_800_000_600 }, { readItem, nowMs: 3000 }), false);
    // 10초 캐시 이내이므로 Global Config 읽기는 1회만 발생
    assert.equal(reads, 1);

    // 캐시 만료(10초 이후) 후 일시적 읽기 오류 시 직전 캐시 값을 보존하고 5초 백오프 적용
    let errorAttempts = 0;
    const failingRead = async () => {
      errorAttempts += 1;
      throw new Error("transient timeout");
    };
    const fallbackVal = await readAdminSessionRevokedBefore({
      nowMs: 15_000,
      readItem: failingRead,
    });
    assert.equal(fallbackVal, 1_800_000_500);
    assert.equal(errorAttempts, 1);

    // 5초 백오프 이내 재요청은 실패한 원격 읽기를 반복 호출하지 않음
    const backedOffVal = await readAdminSessionRevokedBefore({
      nowMs: 18_000,
      readItem: failingRead,
    });
    assert.equal(backedOffVal, 1_800_000_500);
    assert.equal(errorAttempts, 1);
  });

  test("revokeAdminSessionsBefore는 Global Config에 기록하고 캐시를 즉시 갱신하며 미설정 시 전용 오류를 던진다", async () => {
    resetAdminSessionRevocationCache();
    const writes: Array<{ key: string; value: unknown }> = [];

    const written = await revokeAdminSessionsBefore(1_800_001_000, {
      writerFactory: () => async (key, value) => {
        writes.push({ key, value });
      },
      nowMs: 50_000,
    });
    assert.equal(written, 1_800_001_000);
    assert.deepEqual(writes, [{ key: ADMIN_SESSION_REVOKED_BEFORE_KEY, value: 1_800_001_000 }]);

    // 추가 읽기 없이 즉시 새 회수 기준이 캐시에 반영됨
    assert.equal(
      await isAdminSessionRevoked(
        { iat: 1_800_000_999 },
        {
          nowMs: 51_000,
          readItem: async () => {
            throw new Error("should use immediate cache");
          },
        },
      ),
      true,
    );

    await assert.rejects(
      () => revokeAdminSessionsBefore(1_800_002_000, { writerFactory: () => null }),
      (error: unknown) => error instanceof SessionRevocationNotConfiguredError,
    );
  });

  test("동시 읽기 요청은 in-flight Promise로 병합되고, 읽기 도중 발생한 revoke 값을 덮어쓰지 않는다", async () => {
    resetAdminSessionRevocationCache();
    let reads = 0;
    let resolveRead!: (value: unknown) => void;
    const slowRead = () => {
      reads += 1;
      return new Promise<unknown>((resolve) => {
        resolveRead = resolve;
      });
    };

    const p1 = readAdminSessionRevokedBefore({ readItem: slowRead, nowMs: 1_000 });
    const p2 = readAdminSessionRevokedBefore({ readItem: slowRead, nowMs: 1_010 });
    assert.equal(reads, 1);

    resolveRead(1_800_000_700);
    assert.deepEqual(await Promise.all([p1, p2]), [1_800_000_700, 1_800_000_700]);

    // 캐시 만료 후 느린 읽기가 진행 중일 때 revoke가 먼저 완료되면 오래된 읽기 결과가 캐시를 덮어쓰지 않음
    let resolveStaleRead!: (value: unknown) => void;
    const staleReadPromise = readAdminSessionRevokedBefore({
      nowMs: 20_000,
      readItem: () =>
        new Promise<unknown>((resolve) => {
          resolveStaleRead = resolve;
        }),
    });

    await revokeAdminSessionsBefore(1_800_009_000, {
      writerFactory: () => async () => {},
      nowMs: 20_100,
    });

    resolveStaleRead(1_800_000_700);
    assert.equal(await staleReadPromise, 1_800_009_000);
    assert.equal(
      await readAdminSessionRevokedBefore({
        nowMs: 20_200,
        readItem: async () => {
          throw new Error("should still serve newer revoked cache");
        },
      }),
      1_800_009_000,
    );
  });

  test("resolveRequestOrigin은 비정상 x-forwarded-host를 거부하고 정상 프록시 호스트만 수용한다", () => {
    const valid = new Request("http://127.0.0.1:3000/api/admin/auth/login", {
      headers: {
        "x-forwarded-proto": "https",
        "x-forwarded-host": "born2smile.dev.born2smile.co.kr",
      },
    });
    assert.equal(resolveRequestOrigin(valid), "https://born2smile.dev.born2smile.co.kr");

    const validWithPort = new Request("http://127.0.0.1:3000/api/admin/auth/login", {
      headers: {
        "x-forwarded-proto": "http",
        "x-forwarded-host": "localhost:3000",
      },
    });
    assert.equal(resolveRequestOrigin(validWithPort), "http://localhost:3000");

    for (const badHost of [
      "user@evil.example",
      "evil.example/path",
      "evil..example",
      "evil.example:99999",
      "evil.example:0",
      "evil.example\\foo",
      "evil.example evil2.example",
    ]) {
      const req = new Request("https://www.born2smile.co.kr/api/admin/auth/login", {
        headers: {
          "x-forwarded-proto": "https",
          "x-forwarded-host": badHost,
        },
      });
      assert.equal(resolveRequestOrigin(req), "https://www.born2smile.co.kr", badHost);
    }
  });

  test("GET /api/admin/auth-check는 만료·회수된 세션 쿠키가 있으면 401과 함께 Set-Cookie Max-Age=0으로 정리한다", async () => {
    const compiled = ts.transpileModule(readFileSync("app/api/admin/auth-check/route.ts", "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText;

    const exports: { GET?: (request: Request) => Promise<Response> } = {};
    const adminSessionMod = {
      ADMIN_SESSION_COOKIE_NAME,
      createAdminSessionToken,
      hasCookie,
      resolveRequestOrigin,
      serializeAdminSessionCookie,
      serializeClearAdminSessionCookie,
      shouldRefreshAdminSession,
      shouldUseSecureCookie,
    };
    const authLibMock = {
      ADMIN_HEADERS: { "Cache-Control": "private, no-store", Vary: "Cookie, Authorization" },
      adminJson: (body: unknown, init?: ResponseInit) => {
        const headers = new Headers({ "Cache-Control": "private, no-store" });
        if (init?.headers) new Headers(init.headers).forEach((v, k) => headers.set(k, v));
        return Response.json(body, { ...init, headers });
      },
      verifyAdminRequest: async () => ({
        ok: false,
        status: 401,
        error: "UNAUTHORIZED",
        message: "세션이 만료되었거나 유효하지 않습니다",
      }),
    };

    runInNewContext(compiled, {
      exports,
      Headers,
      Response,
      require: (id: string) => {
        if (id === "next/server") return { NextResponse: { json: Response.json.bind(Response) } };
        if (id === "@/lib/admin-session") return adminSessionMod;
        if (id === "../_lib/auth") return authLibMock;
        throw new Error(`Unexpected require in auth-check: ${id}`);
      },
    });

    // 쿠키가 있었던 401 → Max-Age=0으로 쿠키 삭제
    const withStaleCookie = await exports.GET!(
      new Request("https://www.born2smile.co.kr/api/admin/auth-check", {
        headers: { Cookie: `${ADMIN_SESSION_COOKIE_NAME}=v1.expired.sig` },
      }),
    );
    assert.equal(withStaleCookie.status, 401);
    const setCookie = withStaleCookie.headers.get("set-cookie") ?? "";
    assert.ok(setCookie.includes(`${ADMIN_SESSION_COOKIE_NAME}=`));
    assert.ok(setCookie.includes("Max-Age=0"));
    assert.ok(setCookie.includes("Secure"));

    // 쿠키가 없던 401 → 불필요한 Set-Cookie 미전송
    const withoutCookie = await exports.GET!(
      new Request("https://www.born2smile.co.kr/api/admin/auth-check"),
    );
    assert.equal(withoutCookie.status, 401);
    assert.equal(withoutCookie.headers.get("set-cookie"), null);
  });

  test("POST /api/admin/auth/logout은 세션 쿠키와 OAuth 임시 상태 쿠키를 함께 만료시킨다", async () => {
    const compiled = ts.transpileModule(readFileSync("app/api/admin/auth/logout/route.ts", "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText;

    const exports: { POST?: (request: Request) => Promise<Response> } = {};
    const adminSessionMod = {
      isSameOriginStateChange,
      resolveRequestOrigin,
      serializeClearAdminSessionCookie,
      serializeClearOAuthStateCookie,
      shouldUseSecureCookie,
    };

    runInNewContext(compiled, {
      exports,
      Headers,
      Response,
      require: (id: string) => {
        if (id === "@/lib/admin-session") return adminSessionMod;
        throw new Error(`Unexpected require in logout: ${id}`);
      },
    });

    const crossOrigin = await exports.POST!(
      new Request("https://www.born2smile.co.kr/api/admin/auth/logout", {
        method: "POST",
        headers: { Origin: "https://evil.example" },
      }),
    );
    assert.equal(crossOrigin.status, 403);

    const okRes = await exports.POST!(
      new Request("https://www.born2smile.co.kr/api/admin/auth/logout", {
        method: "POST",
        headers: { Origin: "https://www.born2smile.co.kr" },
      }),
    );
    assert.equal(okRes.status, 200);
    const setCookies = okRes.headers.getSetCookie();
    assert.equal(setCookies.length, 2);
    assert.ok(setCookies.some((c) => c.startsWith(`${ADMIN_SESSION_COOKIE_NAME}=`) && c.includes("Path=/;") && c.includes("Max-Age=0")));
    assert.ok(setCookies.some((c) => c.startsWith(`${ADMIN_OAUTH_COOKIE_NAME}=`) && c.includes("Path=/api/admin/auth;") && c.includes("Max-Age=0")));
  });
});

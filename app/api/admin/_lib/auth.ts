import { classifyAgentContentAccess } from "@/lib/agent-content-access";
import { extractBearerToken, timingSafeStringEqual } from "@/lib/secret-compare";
import { canUseAdminApi, OWNER_ACCESS, type AdminAccess } from "@/lib/admin-access";
import { resolveAdminAccess } from "@/lib/admin-account-store";
import {
  ADMIN_SESSION_COOKIE_NAME,
  extractCookieValue,
  isSameOriginStateChange,
  verifyAdminSessionToken,
  type AdminSessionPayload,
} from "@/lib/admin-session";
import { isAdminSessionRevoked } from "@/lib/admin-session-revocation";

interface AuthSuccess {
  ok: true;
  email: string;
  access: AdminAccess | null;
  session?: AdminSessionPayload;
}

interface AuthFailure {
  ok: false;
  status: 401 | 403;
  error: string;
  message: string;
}

export type AuthResult = AuthSuccess | AuthFailure;

export const ADMIN_HEADERS = {
  "Cache-Control": "private, no-store",
  Vary: "Cookie, Authorization",
} as const;

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export interface VerifyAdminOptions {
  requireOwner?: boolean;
  requireAccess?: boolean;
}

export function adminJson(body: unknown, init?: ResponseInit): Response {
  const headers = new Headers(ADMIN_HEADERS);
  if (init?.headers) {
    new Headers(init.headers).forEach((value, key) => headers.set(key, value));
  }
  return Response.json(body, { ...init, headers });
}

export function forbidden(message = "이 작업을 수행할 권한이 없습니다"): AuthFailure {
  return { ok: false, status: 403, error: "FORBIDDEN", message };
}

function enforceAuthOptions(result: AuthSuccess, options?: VerifyAdminOptions): AuthResult {
  if (options?.requireOwner && !result.access?.isOwner) return forbidden();
  if (options?.requireAccess && !result.access) return forbidden();
  return result;
}

export async function verifyAdminRequest(
  request: Request,
  options?: VerifyAdminOptions,
): Promise<AuthResult> {
  const token = extractBearerToken(request.headers.get("Authorization"));
  const pathname = new URL(request.url).pathname;
  const adminCliSecret = process.env.ADMIN_CLI_SECRET ?? "";

  const agent = classifyAgentContentAccess(token, request.method, pathname, {
    content: process.env.AGENT_CONTENT_SECRET,
    admin: adminCliSecret,
  });
  if (agent === "denied" || agent === "misconfigured") {
    return {
      ok: false,
      status: 403,
      error: "FORBIDDEN",
      message: agent === "misconfigured"
        ? "에이전트 키와 관리자 키를 서로 다른 값으로 설정해야 합니다"
        : "에이전트에게 허용되지 않은 작업입니다",
    };
  }
  if (agent !== "none") {
    return enforceAuthOptions({ ok: true, email: agent, access: null }, options);
  }

  if (adminCliSecret && token && timingSafeStringEqual(token, adminCliSecret)) {
    return enforceAuthOptions({ ok: true, email: "cli@admin", access: OWNER_ACCESS }, options);
  }

  // Authorization 헤더가 명시되었는데 CLI/에이전트 키가 아니면 즉시 차단
  if (request.headers.get("Authorization")) {
    return { ok: false, status: 401, error: "UNAUTHORIZED", message: "유효하지 않은 인증 토큰입니다" };
  }

  const sessionToken = extractCookieValue(request.headers.get("cookie"), ADMIN_SESSION_COOKIE_NAME);
  if (!sessionToken) {
    return { ok: false, status: 401, error: "UNAUTHORIZED", message: "로그인이 필요합니다" };
  }

  const session = verifyAdminSessionToken(sessionToken);
  if (!session) {
    return { ok: false, status: 401, error: "UNAUTHORIZED", message: "세션이 만료되었거나 유효하지 않습니다" };
  }

  if (!SAFE_METHODS.has(request.method.toUpperCase()) && !isSameOriginStateChange(request)) {
    return forbidden("허용되지 않은 요청 출처입니다");
  }

  if (await isAdminSessionRevoked(session)) {
    return { ok: false, status: 401, error: "UNAUTHORIZED", message: "다른 기기에서 로그아웃되어 세션이 만료되었습니다" };
  }

  const access = await resolveAdminAccess(session.email);
  if (!access?.isOwner || !canUseAdminApi(access, request.method, pathname)) {
    return forbidden();
  }

  return enforceAuthOptions({ ok: true, email: session.email, access, session }, options);
}

export function unauthorizedResponse(result: AuthFailure): Response {
  return adminJson(
    { error: result.error, message: result.message },
    { status: result.status },
  );
}

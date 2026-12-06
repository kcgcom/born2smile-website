import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { classifyAgentContentAccess } from "@/lib/agent-content-access";
import { extractBearerToken, timingSafeStringEqual } from "@/lib/secret-compare";

import { canUseAdminApi, hasPasswordAuthentication, OWNER_ACCESS, type AdminAccess } from "@/lib/admin-access";
import { resolveAdminAccess } from "@/lib/admin-account-store";

interface AuthSuccess {
  ok: true;
  email: string;
  access: AdminAccess | null;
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
  Vary: "Authorization",
} as const;

const COMPACT_JWT_PATTERN = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
const READ_ONLY_METHODS = new Set(["GET", "HEAD"]);
const LIVE_SESSION_CHECK_PATHS = [
  "/api/admin/auth-check",
  "/api/admin/accounts",
  "/api/dev/env-value",
] as const;

function shouldUseLocalClaimsVerification(method: string, pathname: string): boolean {
  if (!READ_ONLY_METHODS.has(method.toUpperCase())) return false;
  return !LIVE_SESSION_CHECK_PATHS.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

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
    content: process.env.AGENT_CONTENT_SECRET, admin: adminCliSecret,
  });
  if (agent === "denied" || agent === "misconfigured") return { ok: false, status: 403, error: "FORBIDDEN", message: agent === "misconfigured" ? "에이전트 키와 관리자 키를 서로 다른 값으로 설정해야 합니다" : "에이전트에게 허용되지 않은 작업입니다" };
  if (agent !== "none") return enforceAuthOptions({ ok: true, email: agent, access: null }, options);

  if (adminCliSecret && token && timingSafeStringEqual(token, adminCliSecret)) {
    return enforceAuthOptions({ ok: true, email: "cli@admin", access: OWNER_ACCESS }, options);
  }

  if (!token) {
    return { ok: false, status: 401, error: "UNAUTHORIZED", message: "인증 토큰이 없습니다" };
  }

  if (!COMPACT_JWT_PATTERN.test(token)) {
    return { ok: false, status: 401, error: "UNAUTHORIZED", message: "유효하지 않은 인증 토큰입니다" };
  }

  try {
    const supabaseAuth = getSupabaseAdmin().auth;
    let email: string | undefined;
    let verifiedAmr: Parameters<typeof hasPasswordAuthentication>[0];
    let hasVerifiedClaims = false;

    if (shouldUseLocalClaimsVerification(request.method, pathname)) {
      const { data, error } = await supabaseAuth.getClaims(token);
      const claims = data?.claims;
      if (
        error
        || !claims
        || claims.role !== "authenticated"
        || typeof claims.sub !== "string"
        || claims.sub.length === 0
        || typeof claims.email !== "string"
        || claims.email.length === 0
      ) {
        return { ok: false, status: 401, error: "UNAUTHORIZED", message: "유효하지 않은 인증 토큰입니다" };
      }
      email = claims.email;
      verifiedAmr = claims.amr;
      hasVerifiedClaims = true;
    } else {
      const { data: { user }, error } = await supabaseAuth.getUser(token);
      if (error || !user) {
        return { ok: false, status: 401, error: "UNAUTHORIZED", message: "유효하지 않은 인증 토큰입니다" };
      }
      email = user.email;
    }

    const access = await resolveAdminAccess(email);
    if (!email || !access || !canUseAdminApi(access, request.method, pathname)) return forbidden();
    if (!access.isOwner) {
      if (hasVerifiedClaims) {
        if (!hasPasswordAuthentication(verifiedAmr)) {
          return forbidden("직원 계정은 이메일과 비밀번호로 로그인해 주세요.");
        }
      } else {
        const { data, error: claimsError } = await supabaseAuth.getClaims(token);
        if (claimsError || !hasPasswordAuthentication(data?.claims.amr)) {
          return forbidden("직원 계정은 이메일과 비밀번호로 로그인해 주세요.");
        }
      }
    }
    return enforceAuthOptions({ ok: true, email, access }, options);
  } catch {
    return { ok: false, status: 401, error: "UNAUTHORIZED", message: "유효하지 않은 인증 토큰입니다" };
  }
}

export function unauthorizedResponse(result: AuthFailure): Response {
  return adminJson(
    { error: result.error, message: result.message },
    { status: result.status },
  );
}

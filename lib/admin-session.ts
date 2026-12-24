import { createHmac, timingSafeEqual } from "node:crypto";
import { ADMIN_HOME } from "./admin-access";

export const ADMIN_SESSION_COOKIE_NAME = "born2smile-admin-session";
export const ADMIN_OAUTH_COOKIE_NAME = "born2smile-admin-oauth";

export const SHORT_SESSION_TTL_SECONDS = 4 * 60 * 60; // 4 hours (absolute, session cookie)
export const TRUSTED_SESSION_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 days (sliding)
export const TRUSTED_REFRESH_THRESHOLD_SECONDS = 24 * 60 * 60; // Refresh after 24h of activity
export const OAUTH_STATE_TTL_SECONDS = 10 * 60; // 10 minutes

const MIN_SECRET_LENGTH = 16;
const CLOCK_SKEW_SECONDS = 60;
const TOKEN_VERSION = 1;
const TOKEN_PREFIX = `v${TOKEN_VERSION}`;
const SAFE_HOST_PATTERN = /^(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)*[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?::(\d{1,5}))?$/;

export type AdminSessionMode = "short" | "trusted";

export interface AdminSessionPayload {
  v: 1;
  email: string;
  mode: AdminSessionMode;
  iat: number;
  exp: number;
}

export interface AdminOAuthStatePayload {
  v: 1;
  state: string;
  codeVerifier: string;
  nonce: string;
  mode: AdminSessionMode;
  returnTo: string;
  exp: number;
}

export function getAdminSessionSecret(
  env: Record<string, string | undefined> = process.env,
): string | null {
  const secret = env.ADMIN_SESSION_SECRET?.trim();
  if (!secret || secret.length < MIN_SECRET_LENGTH) {
    return null;
  }
  return secret;
}

function signPayload(encodedPayload: string, secret: string): string {
  return createHmac("sha256", secret)
    .update(`${TOKEN_PREFIX}.${encodedPayload}`)
    .digest("base64url");
}

function encodeSignedToken(payload: object, secret: string): string {
  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const signature = signPayload(encodedPayload, secret);
  return `${TOKEN_PREFIX}.${encodedPayload}.${signature}`;
}

function decodeSignedToken(token: string, secret: string): unknown | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [prefix, encodedPayload, providedSig] = parts;
  if (prefix !== TOKEN_PREFIX || !encodedPayload || !providedSig) return null;

  const expectedSig = signPayload(encodedPayload, secret);
  const providedBuf = Buffer.from(providedSig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (providedBuf.length !== expectedBuf.length || !timingSafeEqual(providedBuf, expectedBuf)) {
    return null;
  }

  try {
    const json = Buffer.from(encodedPayload, "base64url").toString("utf8");
    return JSON.parse(json) as unknown;
  } catch {
    return null;
  }
}

export function createAdminSessionToken(params: {
  email: string;
  mode: AdminSessionMode;
  nowSeconds?: number;
  secret?: string;
}): { token: string; payload: AdminSessionPayload } {
  const secret = params.secret ?? getAdminSessionSecret();
  if (!secret) {
    throw new Error("ADMIN_SESSION_SECRET is not configured (minimum 16 characters)");
  }

  const normalizedEmail = params.email.trim().toLowerCase();
  if (!normalizedEmail) {
    throw new Error("Session email is required");
  }

  const iat = Math.floor(params.nowSeconds ?? Date.now() / 1000);
  const ttl = params.mode === "trusted" ? TRUSTED_SESSION_TTL_SECONDS : SHORT_SESSION_TTL_SECONDS;
  const payload: AdminSessionPayload = {
    v: 1,
    email: normalizedEmail,
    mode: params.mode,
    iat,
    exp: iat + ttl,
  };

  return {
    token: encodeSignedToken(payload, secret),
    payload,
  };
}

export function verifyAdminSessionToken(
  token: string | null | undefined,
  options?: { nowSeconds?: number; secret?: string | null },
): AdminSessionPayload | null {
  if (!token) return null;
  const secret = options?.secret !== undefined ? options.secret : getAdminSessionSecret();
  if (!secret) return null;

  const parsed = decodeSignedToken(token, secret);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;

  const record = parsed as Record<string, unknown>;
  if (record.v !== 1) return null;
  if (typeof record.email !== "string" || !record.email.trim()) return null;
  if (record.mode !== "short" && record.mode !== "trusted") return null;
  if (typeof record.iat !== "number" || !Number.isFinite(record.iat)) return null;
  if (typeof record.exp !== "number" || !Number.isFinite(record.exp)) return null;

  const now = Math.floor(options?.nowSeconds ?? Date.now() / 1000);
  if (record.iat > now + CLOCK_SKEW_SECONDS) return null;
  if (record.exp <= now) return null;

  return {
    v: 1,
    email: record.email.trim().toLowerCase(),
    mode: record.mode,
    iat: record.iat,
    exp: record.exp,
  };
}

export function shouldRefreshAdminSession(
  session: AdminSessionPayload,
  nowSeconds = Math.floor(Date.now() / 1000),
): boolean {
  return session.mode === "trusted" && nowSeconds - session.iat >= TRUSTED_REFRESH_THRESHOLD_SECONDS;
}

export function sanitizeAdminReturnTo(raw: string | null | undefined): string {
  const fallback = ADMIN_HOME.operations;
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/admin")) return fallback;
  if (trimmed.startsWith("//") || trimmed.includes("\\")) return fallback;
  if (trimmed === "/admin/login" || trimmed.startsWith("/admin/login?")) return fallback;
  if (trimmed !== "/admin" && !trimmed.startsWith("/admin/")) return fallback;
  return trimmed;
}

export function createOAuthStateToken(params: {
  state: string;
  codeVerifier: string;
  nonce: string;
  mode: AdminSessionMode;
  returnTo: string;
  nowSeconds?: number;
  secret?: string;
}): string {
  const secret = params.secret ?? getAdminSessionSecret();
  if (!secret) {
    throw new Error("ADMIN_SESSION_SECRET is not configured (minimum 16 characters)");
  }

  const now = Math.floor(params.nowSeconds ?? Date.now() / 1000);
  const payload: AdminOAuthStatePayload = {
    v: 1,
    state: params.state,
    codeVerifier: params.codeVerifier,
    nonce: params.nonce,
    mode: params.mode,
    returnTo: sanitizeAdminReturnTo(params.returnTo),
    exp: now + OAUTH_STATE_TTL_SECONDS,
  };

  return encodeSignedToken(payload, secret);
}

export function verifyOAuthStateToken(
  token: string | null | undefined,
  options?: { nowSeconds?: number; secret?: string | null },
): AdminOAuthStatePayload | null {
  if (!token) return null;
  const secret = options?.secret !== undefined ? options.secret : getAdminSessionSecret();
  if (!secret) return null;

  const parsed = decodeSignedToken(token, secret);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;

  const record = parsed as Record<string, unknown>;
  if (record.v !== 1) return null;
  if (typeof record.state !== "string" || !record.state) return null;
  if (typeof record.codeVerifier !== "string" || !record.codeVerifier) return null;
  if (typeof record.nonce !== "string" || !record.nonce) return null;
  if (record.mode !== "short" && record.mode !== "trusted") return null;
  if (typeof record.returnTo !== "string") return null;
  if (typeof record.exp !== "number" || !Number.isFinite(record.exp)) return null;

  const now = Math.floor(options?.nowSeconds ?? Date.now() / 1000);
  if (record.exp <= now) return null;

  return {
    v: 1,
    state: record.state,
    codeVerifier: record.codeVerifier,
    nonce: record.nonce,
    mode: record.mode,
    returnTo: sanitizeAdminReturnTo(record.returnTo),
    exp: record.exp,
  };
}

export function hasCookie(cookieHeader: string | null | undefined, name: string): boolean {
  if (!cookieHeader) return false;
  const prefix = `${name}=`;
  return cookieHeader.split(";").some((part) => part.trim().startsWith(prefix));
}

export function extractCookieValue(cookieHeader: string | null | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  const prefix = `${name}=`;
  for (const part of cookieHeader.split(";")) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      const value = trimmed.slice(prefix.length);
      return value ? decodeURIComponent(value) : null;
    }
  }
  return null;
}

export function shouldUseSecureCookie(requestUrl?: string | null): boolean {
  if (process.env.VERCEL === "1") return true;
  if (!requestUrl) return process.env.NODE_ENV === "production";
  try {
    return new URL(requestUrl).protocol === "https:";
  } catch {
    return process.env.NODE_ENV === "production";
  }
}

export function serializeAdminSessionCookie(
  token: string,
  mode: AdminSessionMode,
  secure: boolean,
): string {
  const parts = [
    `${ADMIN_SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
  ];
  if (mode === "trusted") {
    parts.push(`Max-Age=${TRUSTED_SESSION_TTL_SECONDS}`);
  }
  if (secure) {
    parts.push("Secure");
  }
  return parts.join("; ");
}

export function serializeClearAdminSessionCookie(secure: boolean): string {
  const parts = [
    `${ADMIN_SESSION_COOKIE_NAME}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=0",
  ];
  if (secure) {
    parts.push("Secure");
  }
  return parts.join("; ");
}

export function serializeOAuthStateCookie(token: string, secure: boolean): string {
  const parts = [
    `${ADMIN_OAUTH_COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/api/admin/auth",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${OAUTH_STATE_TTL_SECONDS}`,
  ];
  if (secure) {
    parts.push("Secure");
  }
  return parts.join("; ");
}

export function serializeClearOAuthStateCookie(secure: boolean): string {
  const parts = [
    `${ADMIN_OAUTH_COOKIE_NAME}=`,
    "Path=/api/admin/auth",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=0",
  ];
  if (secure) {
    parts.push("Secure");
  }
  return parts.join("; ");
}

function isValidForwardedHost(host: string): boolean {
  const match = host.match(SAFE_HOST_PATTERN);
  if (!match) return false;
  if (match[1] !== undefined) {
    const port = Number(match[1]);
    if (!Number.isInteger(port) || port < 1 || port > 65535) return false;
  }
  return true;
}

export function resolveRequestOrigin(request: Request): string {
  const parsed = new URL(request.url);
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  if (
    forwardedHost
    && (forwardedProto === "http" || forwardedProto === "https")
    && isValidForwardedHost(forwardedHost)
  ) {
    try {
      return new URL(`${forwardedProto}://${forwardedHost}`).origin;
    } catch {
      return parsed.origin;
    }
  }
  return parsed.origin;
}

export function isSameOriginStateChange(request: Request): boolean {
  const secFetchSite = request.headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (secFetchSite && secFetchSite !== "same-origin") {
    return false;
  }

  const expectedOrigin = resolveRequestOrigin(request);
  const origin = request.headers.get("origin")?.trim();
  if (origin) {
    return origin === expectedOrigin;
  }

  const referer = request.headers.get("referer")?.trim();
  if (referer) {
    try {
      return new URL(referer).origin === expectedOrigin;
    } catch {
      return false;
    }
  }

  return secFetchSite === "same-origin";
}

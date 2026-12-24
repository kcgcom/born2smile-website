import { createHash, createPublicKey, randomBytes, verify } from "node:crypto";

type PublicJwk = Extract<Parameters<typeof createPublicKey>[0], { format: "jwk" }>["key"];

const GOOGLE_AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
export const GOOGLE_JWKS_ENDPOINT = "https://www.googleapis.com/oauth2/v3/certs";
const VALID_GOOGLE_ISSUERS = new Set(["https://accounts.google.com", "accounts.google.com"]);
const OAUTH_FETCH_TIMEOUT_MS = 10_000;
const DEFAULT_JWKS_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour
const MIN_JWKS_CACHE_TTL_MS = 60 * 1000; // 1 minute
const MAX_JWKS_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

interface GoogleJwksCacheEntry {
  keys: Map<string, PublicJwk>;
  expiresAt: number;
}

let cachedGoogleJwks: GoogleJwksCacheEntry | null = null;

export function resetGoogleJwksCache(): void {
  cachedGoogleJwks = null;
}

function parseJwksCacheTtlMs(cacheControl: string | null): number {
  if (!cacheControl) return DEFAULT_JWKS_CACHE_TTL_MS;
  const match = cacheControl.match(/max-age=(\d+)/i);
  if (!match) return DEFAULT_JWKS_CACHE_TTL_MS;
  const seconds = Number(match[1]);
  if (!Number.isFinite(seconds) || seconds <= 0) return DEFAULT_JWKS_CACHE_TTL_MS;
  const ms = seconds * 1000;
  return Math.min(Math.max(ms, MIN_JWKS_CACHE_TTL_MS), MAX_JWKS_CACHE_TTL_MS);
}

async function fetchGoogleJwks(options?: {
  forceRefresh?: boolean;
  fetchImpl?: typeof fetch;
  nowMs?: number;
}): Promise<Map<string, PublicJwk>> {
  const nowMs = options?.nowMs ?? Date.now();
  if (!options?.forceRefresh && cachedGoogleJwks && nowMs < cachedGoogleJwks.expiresAt) {
    return cachedGoogleJwks.keys;
  }

  const fetchFn = options?.fetchImpl ?? fetch;
  const response = await fetchFn(GOOGLE_JWKS_ENDPOINT, {
    method: "GET",
    cache: "no-store",
    signal: AbortSignal.timeout(OAUTH_FETCH_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch Google JWKS (${response.status})`);
  }

  const body = (await response.json()) as { keys?: unknown };
  if (!Array.isArray(body.keys)) {
    throw new Error("Invalid Google JWKS response");
  }

  const keys = new Map<string, PublicJwk>();
  for (const entry of body.keys) {
    if (!entry || typeof entry !== "object") continue;
    const jwk = entry as PublicJwk & { kid?: unknown; kty?: unknown };
    if (typeof jwk.kid === "string" && jwk.kid.trim() && jwk.kty === "RSA") {
      keys.set(jwk.kid, jwk);
    }
  }

  if (keys.size === 0) {
    throw new Error("Google JWKS response contained no RSA keys");
  }

  cachedGoogleJwks = {
    keys,
    expiresAt: nowMs + parseJwksCacheTtlMs(response.headers.get("cache-control")),
  };
  return keys;
}

export async function verifyGoogleIdTokenSignature(
  idToken: string,
  options?: {
    fetchImpl?: typeof fetch;
    nowMs?: number;
  },
): Promise<void> {
  const parts = idToken.split(".");
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    throw new Error("Invalid Google ID token format");
  }

  const [encodedHeader, encodedPayload, encodedSignature] = parts;

  let header: Record<string, unknown>;
  try {
    header = JSON.parse(Buffer.from(encodedHeader, "base64url").toString("utf8")) as Record<string, unknown>;
  } catch {
    throw new Error("Failed to decode Google ID token header");
  }

  if (header.alg !== "RS256") {
    throw new Error("Unsupported Google ID token algorithm");
  }
  if (typeof header.kid !== "string" || !header.kid.trim()) {
    throw new Error("Google ID token missing kid header");
  }

  let keys = await fetchGoogleJwks({ fetchImpl: options?.fetchImpl, nowMs: options?.nowMs });
  let jwk = keys.get(header.kid);
  if (!jwk) {
    keys = await fetchGoogleJwks({ forceRefresh: true, fetchImpl: options?.fetchImpl, nowMs: options?.nowMs });
    jwk = keys.get(header.kid);
  }
  if (!jwk) {
    throw new Error("Unknown Google ID token signing key");
  }

  const publicKey = createPublicKey({ key: jwk, format: "jwk" });
  const signingInput = Buffer.from(`${encodedHeader}.${encodedPayload}`, "utf8");
  const signature = Buffer.from(encodedSignature, "base64url");

  if (!verify("RSA-SHA256", signingInput, publicKey, signature)) {
    throw new Error("Invalid Google ID token signature");
  }
}

export interface GoogleOAuthConfig {
  clientId: string;
  clientSecret: string;
}

export function getGoogleOAuthConfig(
  env: Record<string, string | undefined> = process.env,
): GoogleOAuthConfig | null {
  const clientId = env.GOOGLE_OAUTH_CLIENT_ID?.trim();
  const clientSecret = env.GOOGLE_OAUTH_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    return null;
  }
  return { clientId, clientSecret };
}

export function createRandomOAuthToken(byteLength = 32): string {
  return randomBytes(byteLength).toString("base64url");
}

export function createPkcePair(): { codeVerifier: string; codeChallenge: string } {
  const codeVerifier = createRandomOAuthToken(32);
  const codeChallenge = createHash("sha256").update(codeVerifier).digest("base64url");
  return { codeVerifier, codeChallenge };
}

export function buildGoogleAuthorizationUrl(params: {
  clientId: string;
  redirectUri: string;
  state: string;
  codeChallenge: string;
  nonce: string;
}): string {
  const url = new URL(GOOGLE_AUTH_ENDPOINT);
  url.searchParams.set("client_id", params.clientId);
  url.searchParams.set("redirect_uri", params.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email");
  url.searchParams.set("code_challenge", params.codeChallenge);
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("state", params.state);
  url.searchParams.set("nonce", params.nonce);
  url.searchParams.set("prompt", "select_account");
  url.searchParams.set("access_type", "online");
  return url.toString();
}

export function verifyGoogleIdTokenClaims(
  idToken: string,
  options: {
    clientId: string;
    expectedNonce: string;
    nowSeconds?: number;
  },
): { email: string } {
  const parts = idToken.split(".");
  if (parts.length !== 3 || !parts[1]) {
    throw new Error("Invalid Google ID token format");
  }

  let claims: Record<string, unknown>;
  try {
    claims = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as Record<string, unknown>;
  } catch {
    throw new Error("Failed to decode Google ID token payload");
  }

  if (typeof claims.iss !== "string" || !VALID_GOOGLE_ISSUERS.has(claims.iss)) {
    throw new Error("Unexpected Google ID token issuer");
  }
  if (claims.aud !== options.clientId) {
    throw new Error("Unexpected Google ID token audience");
  }
  if (claims.nonce !== options.expectedNonce) {
    throw new Error("Google ID token nonce mismatch");
  }

  const now = Math.floor(options.nowSeconds ?? Date.now() / 1000);
  if (typeof claims.exp !== "number" || claims.exp <= now) {
    throw new Error("Google ID token expired");
  }
  if (claims.email_verified !== true || typeof claims.email !== "string" || !claims.email.trim()) {
    throw new Error("Verified Google email is required");
  }

  return { email: claims.email.trim().toLowerCase() };
}

export async function exchangeGoogleCodeForEmail(params: {
  code: string;
  codeVerifier: string;
  redirectUri: string;
  expectedNonce: string;
  clientId: string;
  clientSecret: string;
  fetchImpl?: typeof fetch;
}): Promise<{ email: string }> {
  const fetchFn = params.fetchImpl ?? fetch;
  const body = new URLSearchParams({
    code: params.code,
    client_id: params.clientId,
    client_secret: params.clientSecret,
    redirect_uri: params.redirectUri,
    grant_type: "authorization_code",
    code_verifier: params.codeVerifier,
  });

  const response = await fetchFn(GOOGLE_TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
    signal: AbortSignal.timeout(OAUTH_FETCH_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`Google token exchange failed (${response.status})`);
  }

  const payload = (await response.json()) as { id_token?: unknown };
  if (typeof payload.id_token !== "string" || !payload.id_token) {
    throw new Error("Google token response missing id_token");
  }

  await verifyGoogleIdTokenSignature(payload.id_token, {
    fetchImpl: fetchFn,
  });

  return verifyGoogleIdTokenClaims(payload.id_token, {
    clientId: params.clientId,
    expectedNonce: params.expectedNonce,
  });
}

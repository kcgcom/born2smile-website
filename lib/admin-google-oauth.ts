import { createHash, randomBytes } from "node:crypto";

const GOOGLE_AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const VALID_GOOGLE_ISSUERS = new Set(["https://accounts.google.com", "accounts.google.com"]);
const OAUTH_FETCH_TIMEOUT_MS = 10_000;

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

  return verifyGoogleIdTokenClaims(payload.id_token, {
    clientId: params.clientId,
    expectedNonce: params.expectedNonce,
  });
}

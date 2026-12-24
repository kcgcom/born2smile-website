import {
  buildGoogleAuthorizationUrl,
  createPkcePair,
  createRandomOAuthToken,
  getGoogleOAuthConfig,
} from "@/lib/admin-google-oauth";
import {
  createOAuthStateToken,
  getAdminSessionSecret,
  resolveRequestOrigin,
  sanitizeAdminReturnTo,
  serializeOAuthStateCookie,
  shouldUseSecureCookie,
  type AdminSessionMode,
} from "@/lib/admin-session";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = { "Cache-Control": "private, no-store" } as const;

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const origin = resolveRequestOrigin(request);
  const oauthConfig = getGoogleOAuthConfig();
  const sessionSecret = getAdminSessionSecret();

  if (!oauthConfig || !sessionSecret) {
    return new Response(null, {
      status: 302,
      headers: {
        ...NO_STORE_HEADERS,
        Location: new URL("/admin/login?error=config", origin).toString(),
      },
    });
  }

  const remember = requestUrl.searchParams.get("remember") === "1";
  const mode: AdminSessionMode = remember ? "trusted" : "short";
  const returnTo = sanitizeAdminReturnTo(requestUrl.searchParams.get("next"));

  const state = createRandomOAuthToken(24);
  const nonce = createRandomOAuthToken(24);
  const { codeVerifier, codeChallenge } = createPkcePair();

  const stateToken = createOAuthStateToken({
    state,
    codeVerifier,
    nonce,
    mode,
    returnTo,
    secret: sessionSecret,
  });

  const redirectUri = `${origin}/api/admin/auth/callback`;
  const googleUrl = buildGoogleAuthorizationUrl({
    clientId: oauthConfig.clientId,
    redirectUri,
    state,
    codeChallenge,
    nonce,
  });

  const secure = shouldUseSecureCookie(origin);
  return new Response(null, {
    status: 302,
    headers: {
      ...NO_STORE_HEADERS,
      Location: googleUrl,
      "Set-Cookie": serializeOAuthStateCookie(stateToken, secure),
    },
  });
}

import * as Sentry from "@sentry/nextjs";
import { exchangeGoogleCodeForEmail, getGoogleOAuthConfig } from "@/lib/admin-google-oauth";
import { getAdminAccess } from "@/lib/admin-role-server";
import {
  ADMIN_OAUTH_COOKIE_NAME,
  createAdminSessionToken,
  extractCookieValue,
  getAdminSessionSecret,
  resolveRequestOrigin,
  serializeAdminSessionCookie,
  serializeClearOAuthStateCookie,
  shouldUseSecureCookie,
  verifyOAuthStateToken,
} from "@/lib/admin-session";
import { timingSafeStringEqual } from "@/lib/secret-compare";

export const dynamic = "force-dynamic";

function redirectWithCookies(location: string, cookies: string[]): Response {
  const headers = new Headers({
    "Cache-Control": "private, no-store",
    Location: location,
  });
  for (const cookie of cookies) {
    headers.append("Set-Cookie", cookie);
  }
  return new Response(null, { status: 302, headers });
}

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const origin = resolveRequestOrigin(request);
  const secure = shouldUseSecureCookie(origin);
  const clearOAuthCookie = serializeClearOAuthStateCookie(secure);

  const loginErrorUrl = (code: string) =>
    new URL(`/admin/login?error=${encodeURIComponent(code)}`, origin).toString();

  const oauthError = requestUrl.searchParams.get("error");
  if (oauthError) {
    return redirectWithCookies(
      loginErrorUrl(oauthError === "access_denied" ? "cancelled" : "failed"),
      [clearOAuthCookie],
    );
  }

  const oauthConfig = getGoogleOAuthConfig();
  const sessionSecret = getAdminSessionSecret();
  if (!oauthConfig || !sessionSecret) {
    return redirectWithCookies(loginErrorUrl("config"), [clearOAuthCookie]);
  }

  const code = requestUrl.searchParams.get("code")?.trim();
  const returnedState = requestUrl.searchParams.get("state")?.trim();
  const stateCookie = extractCookieValue(request.headers.get("cookie"), ADMIN_OAUTH_COOKIE_NAME);
  const storedState = verifyOAuthStateToken(stateCookie, { secret: sessionSecret });

  if (!code || !returnedState || !storedState || !timingSafeStringEqual(returnedState, storedState.state)) {
    return redirectWithCookies(loginErrorUrl("state"), [clearOAuthCookie]);
  }

  try {
    const redirectUri = `${origin}/api/admin/auth/callback`;
    const { email } = await exchangeGoogleCodeForEmail({
      code,
      codeVerifier: storedState.codeVerifier,
      redirectUri,
      expectedNonce: storedState.nonce,
      clientId: oauthConfig.clientId,
      clientSecret: oauthConfig.clientSecret,
    });

    const access = getAdminAccess(email);
    if (!access?.isOwner) {
      return redirectWithCookies(loginErrorUrl("unauthorized"), [clearOAuthCookie]);
    }

    const { token } = createAdminSessionToken({
      email,
      mode: storedState.mode,
      secret: sessionSecret,
    });

    return redirectWithCookies(new URL(storedState.returnTo, origin).toString(), [
      clearOAuthCookie,
      serializeAdminSessionCookie(token, storedState.mode, secure),
    ]);
  } catch (error) {
    Sentry.captureException(error, {
      tags: { area: "admin-oauth" },
    });
    return redirectWithCookies(loginErrorUrl("failed"), [clearOAuthCookie]);
  }
}

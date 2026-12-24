import { NextResponse } from "next/server";
import {
  ADMIN_SESSION_COOKIE_NAME,
  createAdminSessionToken,
  hasCookie,
  resolveRequestOrigin,
  serializeAdminSessionCookie,
  serializeClearAdminSessionCookie,
  shouldRefreshAdminSession,
  shouldUseSecureCookie,
} from "@/lib/admin-session";
import { ADMIN_HEADERS, adminJson, verifyAdminRequest } from "../_lib/auth";

export async function GET(request: Request) {
  const auth = await verifyAdminRequest(request);
  if (!auth.ok) {
    const headers = new Headers();
    if (hasCookie(request.headers.get("cookie"), ADMIN_SESSION_COOKIE_NAME)) {
      const secure = shouldUseSecureCookie(resolveRequestOrigin(request));
      headers.set("Set-Cookie", serializeClearAdminSessionCookie(secure));
    }
    return adminJson(
      { error: auth.error, message: auth.message },
      { status: auth.status, headers },
    );
  }

  const headers = new Headers(ADMIN_HEADERS);
  if (auth.session && shouldRefreshAdminSession(auth.session)) {
    const { token } = createAdminSessionToken({
      email: auth.session.email,
      mode: auth.session.mode,
    });
    const secure = shouldUseSecureCookie(resolveRequestOrigin(request));
    headers.set("Set-Cookie", serializeAdminSessionCookie(token, auth.session.mode, secure));
  }

  return NextResponse.json(
    {
      ok: true,
      email: auth.email,
      access: auth.access,
      sessionMode: auth.session?.mode ?? null,
    },
    { headers },
  );
}

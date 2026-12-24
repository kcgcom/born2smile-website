import { NextResponse } from "next/server";
import {
  createAdminSessionToken,
  resolveRequestOrigin,
  serializeAdminSessionCookie,
  shouldRefreshAdminSession,
  shouldUseSecureCookie,
} from "@/lib/admin-session";
import { ADMIN_HEADERS, unauthorizedResponse, verifyAdminRequest } from "../_lib/auth";

export async function GET(request: Request) {
  const auth = await verifyAdminRequest(request);
  if (!auth.ok) return unauthorizedResponse(auth);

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

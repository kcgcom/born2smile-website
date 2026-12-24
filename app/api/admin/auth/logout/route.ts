import {
  isSameOriginStateChange,
  resolveRequestOrigin,
  serializeClearAdminSessionCookie,
  serializeClearOAuthStateCookie,
  shouldUseSecureCookie,
} from "@/lib/admin-session";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isSameOriginStateChange(request)) {
    return Response.json(
      { error: "FORBIDDEN", message: "허용되지 않은 요청 출처입니다" },
      { status: 403, headers: { "Cache-Control": "private, no-store" } },
    );
  }

  const secure = shouldUseSecureCookie(resolveRequestOrigin(request));
  const headers = new Headers({
    "Cache-Control": "private, no-store",
  });
  headers.append("Set-Cookie", serializeClearAdminSessionCookie(secure));
  headers.append("Set-Cookie", serializeClearOAuthStateCookie(secure));

  return Response.json({ ok: true }, { headers });
}

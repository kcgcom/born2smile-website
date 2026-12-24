import {
  isSameOriginStateChange,
  resolveRequestOrigin,
  serializeClearAdminSessionCookie,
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
  return Response.json(
    { ok: true },
    {
      headers: {
        "Cache-Control": "private, no-store",
        "Set-Cookie": serializeClearAdminSessionCookie(secure),
      },
    },
  );
}

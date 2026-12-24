import * as Sentry from "@sentry/nextjs";
import {
  createAdminSessionToken,
  resolveRequestOrigin,
  serializeAdminSessionCookie,
  shouldUseSecureCookie,
} from "@/lib/admin-session";
import {
  revokeAdminSessionsBefore,
  SessionRevocationNotConfiguredError,
} from "@/lib/admin-session-revocation";
import { SiteGlobalConfigWriteError } from "@/lib/site-global-config";
import { ADMIN_HEADERS, adminJson, unauthorizedResponse, verifyAdminRequest } from "../../_lib/auth";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await verifyAdminRequest(request, { requireOwner: true });
  if (!auth.ok) return unauthorizedResponse(auth);

  const nowSeconds = Math.floor(Date.now() / 1000);
  const revokedBefore = auth.session
    ? Math.max(nowSeconds, auth.session.iat + 1)
    : nowSeconds + 1;

  try {
    await revokeAdminSessionsBefore(revokedBefore);
  } catch (error) {
    if (error instanceof SessionRevocationNotConfiguredError) {
      return adminJson(
        {
          error: "REVOCATION_NOT_CONFIGURED",
          message: "세션 회수 저장소가 연결되어 있지 않습니다. 운영 환경(Vercel Global Config)에서 사용할 수 있습니다.",
        },
        { status: 503 },
      );
    }
    if (error instanceof SiteGlobalConfigWriteError && error.status === 429) {
      return adminJson(
        {
          error: "RATE_LIMITED",
          message: "잠시 후 다시 시도해 주세요.",
        },
        {
          status: 429,
          headers: error.retryAfterSeconds !== null
            ? { "Retry-After": String(error.retryAfterSeconds) }
            : undefined,
        },
      );
    }
    Sentry.captureException(error, {
      tags: { area: "admin-session-revocation" },
    });
    return adminJson(
      {
        error: "REVOCATION_FAILED",
        message: "다른 기기 로그아웃을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.",
      },
      { status: 502 },
    );
  }

  const headers = new Headers(ADMIN_HEADERS);
  if (auth.session) {
    const { token } = createAdminSessionToken({
      email: auth.session.email,
      mode: auth.session.mode,
      nowSeconds: revokedBefore,
    });
    const secure = shouldUseSecureCookie(resolveRequestOrigin(request));
    headers.set("Set-Cookie", serializeAdminSessionCookie(token, auth.session.mode, secure));
  }

  return Response.json(
    {
      ok: true,
      data: {
        revokedBefore,
        sessionMode: auth.session?.mode ?? null,
      },
    },
    { headers },
  );
}

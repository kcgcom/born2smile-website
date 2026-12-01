import * as Sentry from "@sentry/nextjs";
import { emergencyNoticeSchema, publishEmergencyNotice, readEmergencyNotice } from "@/lib/emergency-notice";
import { adminJson, unauthorizedResponse, verifyAdminRequest } from "../_lib/auth";

async function handleNotice(request: Request) {
  const auth = await verifyAdminRequest(request, { requireAccess: true });
  if (!auth.ok) return unauthorizedResponse(auth);

  try {
    if (request.method === "GET") {
      return adminJson({ data: { notice: await readEmergencyNotice() } });
    }

    let notice = null;
    if (request.method === "PUT") {
      const body = await request.json().catch(() => null);
      const parsed = emergencyNoticeSchema.safeParse(body);
      if (!parsed.success || Date.parse(parsed.data.expiresAt) <= Date.now()) {
        return adminJson(
          { message: "공지 문구를 240자 이내로 입력하고 미래의 종료 시각을 선택해 주세요." },
          { status: 400 },
        );
      }
      notice = parsed.data;
    }

    await publishEmergencyNotice(notice);
    return adminJson({ data: { notice } });
  } catch (error) {
    Sentry.captureException(error);
    console.error("[emergency-notice] Global Config request failed", error instanceof Error ? error.name : "");
    const message = request.method === "GET" ? "긴급 공지를 불러오지 못했습니다." : "긴급 공지 저장을 확인하지 못했습니다. 현재 공지를 다시 확인해 주세요.";
    return adminJson({ message }, { status: 503 });
  }
}

export const GET = handleNotice;
export const PUT = handleNotice;
export const DELETE = handleNotice;

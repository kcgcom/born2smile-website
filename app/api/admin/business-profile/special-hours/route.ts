import { NextResponse } from "next/server";
import * as Sentry from "@sentry/nextjs";
import {
  getSpecialHoursSyncPreview,
  syncBusinessProfileSpecialHours,
} from "@/lib/business-profile-special-hours";
import { unauthorizedResponse, verifyAdminRequest } from "../../_lib/auth";

export async function GET(request: Request) {
  const auth = await verifyAdminRequest(request);
  if (!auth.ok) return unauthorizedResponse(auth);

  const headers = { "Cache-Control": "private, no-store", Vary: "Authorization" };
  try {
    const data = await getSpecialHoursSyncPreview();
    return NextResponse.json({ data }, { headers });
  } catch (error) {
    Sentry.captureException(error, {
      tags: { area: "business-profile-special-hours", method: "GET" },
    });
    return NextResponse.json(
      { message: "휴진일 동기화 상태를 불러오지 못했습니다." },
      { status: 503, headers },
    );
  }
}

export async function POST(request: Request) {
  const auth = await verifyAdminRequest(request);
  if (!auth.ok) return unauthorizedResponse(auth);

  const headers = { "Cache-Control": "private, no-store", Vary: "Authorization" };
  try {
    const body = (await request.json().catch(() => ({}))) as { dryRun?: boolean };
    const result = await syncBusinessProfileSpecialHours({
      dryRun: Boolean(body?.dryRun),
    });

    if (result.status === "skipped") {
      return NextResponse.json(
        { data: result, message: result.message },
        { status: 409, headers },
      );
    }

    return NextResponse.json({ data: result }, { headers });
  } catch (error) {
    Sentry.captureException(error, {
      tags: { area: "business-profile-special-hours", method: "POST" },
    });
    const message = error instanceof Error ? error.message : "구글 비즈니스 프로필 휴진일 반영에 실패했습니다.";
    return NextResponse.json({ message }, { status: 502, headers });
  }
}

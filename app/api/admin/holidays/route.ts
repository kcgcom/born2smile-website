import { revalidatePath } from "next/cache";
import * as Sentry from "@sentry/nextjs";
import { adminJson, unauthorizedResponse, verifyAdminRequest } from "../_lib/auth";
import {
  getSyncedKoreanHolidays,
  revalidateKoreanHolidaysCache,
  syncKoreanHolidaysToSupabase,
} from "@/lib/korean-holidays-sync";
import { siteConfigSource } from "@/lib/site-config-local";

export async function GET(request: Request) {
  const auth = await verifyAdminRequest(request, { requireAccess: true });
  if (!auth.ok) return unauthorizedResponse(auth);

  try {
    const result = await getSyncedKoreanHolidays();
    return adminJson({ data: result });
  } catch (error) {
    Sentry.captureException(error);
    return adminJson(
      { message: "공휴일 정보를 불러오지 못했습니다." },
      { status: 503 },
    );
  }
}

export async function POST(request: Request) {
  const auth = await verifyAdminRequest(request, { requireAccess: true });
  if (!auth.ok) return unauthorizedResponse(auth);

  try {
    if (siteConfigSource() !== "live") {
      const result = await getSyncedKoreanHolidays();
      return adminJson({ data: result });
    }

    const synced = await syncKoreanHolidaysToSupabase("admin-manual");
    revalidateKoreanHolidaysCache();
    revalidatePath("/", "layout");
    return adminJson({ data: synced.data, synced: synced.ok });
  } catch (error) {
    Sentry.captureException(error);
    return adminJson(
      { message: "공휴일 동기화에 실패했습니다. 잠시 후 다시 시도해 주세요." },
      { status: 503 },
    );
  }
}

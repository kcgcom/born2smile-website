import { BLOG_SLUG_REGEX } from "@/lib/blog-validation";
import { getIndexNowHistory } from "@/lib/indexnow";
import { adminJson, verifyAdminRequest, unauthorizedResponse } from "../_lib/auth";

export async function GET(request: Request) {
  const auth = await verifyAdminRequest(request);
  if (!auth.ok) return unauthorizedResponse(auth);

  const slug = new URL(request.url).searchParams.get("slug")?.trim();
  if (slug && !BLOG_SLUG_REGEX.test(slug)) {
    return adminJson(
      { error: "INVALID_SLUG", message: "게시물 슬러그를 확인해 주세요." },
      { status: 400 },
    );
  }

  try {
    return adminJson({ data: await getIndexNowHistory(slug) });
  } catch {
    return adminJson(
      { error: "INDEXNOW_STATUS_ERROR", message: "IndexNow 기록을 불러올 수 없습니다." },
      { status: 500 },
    );
  }
}

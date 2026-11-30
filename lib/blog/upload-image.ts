import type { BlogCategorySlug } from "./types";
import { getAccessToken } from "../supabase";

export const MAX_BLOG_IMAGE_BYTES = 5 * 1024 * 1024;

export interface UploadedBlogImage {
  url: string;
  width?: number;
  height?: number;
  size?: number;
  contentType?: string;
  optimized?: boolean;
}

export type BlogImageUploadResult =
  | { ok: true; data: UploadedBlogImage }
  | { ok: false; error: string };

export async function uploadBlogImage(
  file: File,
  context?: { category?: BlogCategorySlug | string; slug?: string },
): Promise<BlogImageUploadResult> {
  if (!file.type.startsWith("image/")) {
    return { ok: false, error: "이미지 파일만 업로드 가능합니다" };
  }
  if (file.size > MAX_BLOG_IMAGE_BYTES) {
    return { ok: false, error: "파일 크기는 5MB 이하여야 합니다" };
  }

  try {
    const token = await getAccessToken();
    const fd = new FormData();
    fd.append("file", file);
    if (context?.category) fd.append("category", context.category);
    if (context?.slug) fd.append("slug", context.slug);

    const res = await fetch("/api/admin/upload", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: fd,
    });
    const json = (await res.json()) as { data?: UploadedBlogImage; message?: string };
    if (!res.ok || !json.data?.url) {
      return { ok: false, error: json.message ?? "업로드 실패" };
    }
    return { ok: true, data: json.data };
  } catch {
    return { ok: false, error: "업로드 중 오류가 발생했습니다" };
  }
}

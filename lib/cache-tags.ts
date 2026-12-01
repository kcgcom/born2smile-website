import { revalidateTag } from "next/cache";

export function safeRevalidateTag(
  tag: string,
  context: string,
  profile: Parameters<typeof revalidateTag>[1] = "max",
) {
  try {
    revalidateTag(tag, profile);
  } catch (error) {
    console.warn(`[${context}] failed to revalidate tag '${tag}'`, error);
  }
}

import { revalidateTag } from "next/cache";
import * as Sentry from "@sentry/nextjs";

export type CacheTagProfile = Parameters<typeof revalidateTag>[1];
export const IMMEDIATE_REVALIDATE_PROFILE: CacheTagProfile = { expire: 0 };

export function safeRevalidateTag(
  tag: string,
  context: string,
  profile: CacheTagProfile = IMMEDIATE_REVALIDATE_PROFILE,
): boolean {
  try {
    revalidateTag(tag, profile);
    return true;
  } catch (error) {
    console.warn(`[${context}] failed to revalidate tag '${tag}'`, error);
    Sentry.captureException(error, {
      tags: { area: "cache-revalidation", context },
      extra: { tag },
    });
    return false;
  }
}

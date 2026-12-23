import { revalidatePath, revalidateTag } from "next/cache";
import * as Sentry from "@sentry/nextjs";
import { IMMEDIATE_REVALIDATE_PROFILE } from "@/lib/cache-tags";
import {
  expireSiteConfigCache,
  INSURANCE_INSURERS_TYPE,
  type SiteConfigCacheType,
} from "@/lib/site-config-supabase";
import { HOURS_EXCEPTIONS_TYPE } from "@/lib/site-hours-storage";
import type { CacheRevalidationResult } from "./blog-cache";

export const PUBLIC_SITE_CONFIG_CACHE_TYPES: readonly SiteConfigCacheType[] = [
  "links",
  "clinic",
  "hours",
  HOURS_EXCEPTIONS_TYPE,
  "holidays",
  INSURANCE_INSURERS_TYPE,
  "theme",
];

export function revalidateSiteConfigCaches(
  types: readonly SiteConfigCacheType[] = PUBLIC_SITE_CONFIG_CACHE_TYPES,
) {
  const uniqueTypes = new Set(types);
  for (const configType of uniqueTypes) {
    expireSiteConfigCache(configType);
  }
  if (uniqueTypes.has(INSURANCE_INSURERS_TYPE)) {
    revalidatePath("/insurance");
  }
  const hasLayoutConfig = [...uniqueTypes].some(
    (configType) => configType !== "schedule" && configType !== INSURANCE_INSURERS_TYPE,
  );
  if (hasLayoutConfig) {
    revalidatePath("/", "layout");
    if (
      [...uniqueTypes].some(
        (configType) =>
          configType !== "schedule"
          && configType !== INSURANCE_INSURERS_TYPE
          && configType !== "theme",
      )
    ) {
      revalidatePath("/llms.txt");
    }
  }
}

export function tryRevalidateSiteConfigCaches(
  types: readonly SiteConfigCacheType[] = PUBLIC_SITE_CONFIG_CACHE_TYPES,
  context = "site-config-cache",
): CacheRevalidationResult {
  try {
    revalidateSiteConfigCaches(types);
    return { ok: true };
  } catch (error) {
    console.error(`[${context}] failed to revalidate site-config caches`, error);
    Sentry.captureException(error, {
      tags: { area: "cache-revalidation", context, targetType: "site-config" },
      extra: { types: [...new Set(types)] },
    });
    return { ok: false };
  }
}

export function revalidateResearchCaches(slug?: string) {
  revalidatePath("/research");
  revalidatePath("/sitemap.xml");
  if (slug) {
    revalidatePath(`/research/${slug}`);
  }
}

export function revalidateSitemapCache() {
  revalidateTag("blog-posts", IMMEDIATE_REVALIDATE_PROFILE);
  revalidatePath("/sitemap.xml");
}

export function tryRevalidateResearchCaches(
  slug?: string,
  context = "research-cache",
): CacheRevalidationResult {
  try {
    revalidateResearchCaches(slug);
    return { ok: true };
  } catch (error) {
    console.error(`[${context}] failed to revalidate research caches`, error);
    Sentry.captureException(error, {
      tags: { area: "cache-revalidation", context, targetType: "research" },
      extra: { hasSlug: Boolean(slug) },
    });
    return { ok: false };
  }
}

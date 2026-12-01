import { revalidatePath, revalidateTag } from "next/cache";
import * as Sentry from "@sentry/nextjs";
import { ALL_CATEGORY_SLUGS, getBlogPostUrl, getCategorySlug, getRelatedTreatmentId } from "@/lib/blog";
import { expireBlogPostCache } from "@/lib/blog-supabase";
import { IMMEDIATE_REVALIDATE_PROFILE, type CacheTagProfile } from "@/lib/cache-tags";
import type { BlogCategorySlug, BlogCategoryValue } from "@/lib/blog/types";

export interface BlogCacheTarget {
  slug?: string;
  category?: BlogCategoryValue;
  previousCategory?: BlogCategoryValue;
}

export interface CacheRevalidationResult {
  ok: boolean;
}

function revalidateCategoryRoutes(
  categorySlug: BlogCategorySlug,
  revalidatedCategories: Set<BlogCategorySlug>,
) {
  if (revalidatedCategories.has(categorySlug)) return;
  revalidatedCategories.add(categorySlug);

  revalidatePath(`/blog/${categorySlug}`);
  const treatmentId = getRelatedTreatmentId(categorySlug);
  if (treatmentId) {
    revalidatePath(`/treatments/${treatmentId}`);
  }
}

function revalidatePostRoutes(
  slug: string,
  category: BlogCategoryValue,
  revalidatedPaths: Set<string>,
) {
  const postUrl = getBlogPostUrl(slug, category);
  for (const path of [postUrl, `${postUrl}/opengraph-image`]) {
    if (revalidatedPaths.has(path)) continue;
    revalidatedPaths.add(path);
    revalidatePath(path);
  }
}

export function revalidateBlogCaches(
  target: BlogCacheTarget | BlogCacheTarget[] = {},
  profile: CacheTagProfile = IMMEDIATE_REVALIDATE_PROFILE,
) {
  const targets = Array.isArray(target) ? target : [target];
  const hasSpecificTarget = targets.some((item) => Boolean(item.slug || item.category || item.previousCategory));

  revalidateTag("blog-posts", profile);
  revalidatePath("/blog");
  revalidatePath("/sitemap.xml");
  revalidatePath("/feed.xml");

  const revalidatedCategories = new Set<BlogCategorySlug>();
  const revalidatedSlugs = new Set<string>();
  const revalidatedPaths = new Set<string>();

  if (!hasSpecificTarget) {
    for (const categorySlug of ALL_CATEGORY_SLUGS) {
      revalidateCategoryRoutes(categorySlug, revalidatedCategories);
    }
    return;
  }

  for (const item of targets) {
    if (item.slug && !revalidatedSlugs.has(item.slug)) {
      revalidatedSlugs.add(item.slug);
      expireBlogPostCache(item.slug);
    }

    if (item.category) {
      const categorySlug = getCategorySlug(item.category);
      revalidateCategoryRoutes(categorySlug, revalidatedCategories);
      if (item.slug) {
        revalidatePostRoutes(item.slug, categorySlug, revalidatedPaths);
      }
    }

    if (item.previousCategory && item.previousCategory !== item.category) {
      const previousCategorySlug = getCategorySlug(item.previousCategory);
      revalidateCategoryRoutes(previousCategorySlug, revalidatedCategories);
      if (item.slug) {
        revalidatePostRoutes(item.slug, previousCategorySlug, revalidatedPaths);
      }
    }
  }
}

export function tryRevalidateBlogCaches(
  target: BlogCacheTarget | BlogCacheTarget[] = {},
  context = "blog-cache",
  profile: CacheTagProfile = IMMEDIATE_REVALIDATE_PROFILE,
): CacheRevalidationResult {
  try {
    revalidateBlogCaches(target, profile);
    return { ok: true };
  } catch (error) {
    const targets = Array.isArray(target) ? target : [target];
    console.error(`[${context}] failed to revalidate blog caches`, error);
    Sentry.captureException(error, {
      tags: { area: "cache-revalidation", context, targetType: "blog" },
      extra: { targetCount: targets.length },
    });
    return { ok: false };
  }
}

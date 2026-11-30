import { ALL_CATEGORY_SLUGS, BLOG_CATEGORY_LABELS } from "@/lib/blog/category-slugs";
import type { BlogCategorySlug } from "@/lib/blog/types";
import { createStandardOgImage, OG_CATEGORY_COLORS } from "@/lib/og-image";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export function generateStaticParams() {
  return ALL_CATEGORY_SLUGS.map((category) => ({ category }));
}

const CATEGORY_SUBTITLES: Record<BlogCategorySlug, string> = {
  prevention: "스케일링, 불소 도포, 구강 관리 가이드",
  restorative: "충치 치료, 신경 치료, 크라운 정보",
  prosthetics: "틀니, 라미네이트, 심미 보철 정보",
  implant: "임플란트 과정, 비용, 관리 가이드",
  orthodontics: "교정 종류, 기간, 관리 방법 안내",
  pediatric: "유아 구강 관리, 소아 치과 정보",
  "health-tips": "치과 건강 상식과 생활 속 구강 관리",
};

export default async function Image({
  params,
}: {
  params: Promise<{ category: string }>;
}) {
  const { category } = await params;
  const slug = category as BlogCategorySlug;
  const categoryLabel = BLOG_CATEGORY_LABELS[slug] ?? category;

  return createStandardOgImage({
    accentColor: OG_CATEGORY_COLORS[slug] ?? "#2563EB",
    brandLabel: "서울본치과 · 블로그",
    badge: categoryLabel,
    title: categoryLabel,
    titleSize: 80,
    subtitle: CATEGORY_SUBTITLES[slug] ?? "",
    subtitleSize: 26,
    footerText: `www.born2smile.co.kr/blog/${category}`,
  });
}

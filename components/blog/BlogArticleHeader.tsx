import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, Clock } from "lucide-react";
import { FadeIn } from "@/components/ui/Motion";
import BlogListReturnLink from "@/components/blog/BlogListReturnLink";
import { categoryColors } from "@/lib/blog";
import type { BlogCategorySlug } from "@/lib/blog";
import { CLINIC, DOCTORS } from "@/lib/constants";
import { formatDate } from "@/lib/format";

export function BlogArticleHeader({
  title,
  subtitle,
  category,
  categoryLabel,
  date,
  readTime,
  variant = "public",
  alignWithToc = false,
  topSlot,
  afterAuthor,
}: {
  title: string;
  subtitle: string;
  category: BlogCategorySlug;
  categoryLabel: string;
  date: string;
  readTime?: string;
  variant?: "public" | "preview";
  alignWithToc?: boolean;
  topSlot?: ReactNode;
  afterAuthor?: ReactNode;
}) {
  const isPublic = variant === "public";
  const categoryHref = `/blog/${category}`;
  const badgeColor =
    categoryColors[category as keyof typeof categoryColors] ??
    (isPublic ? "bg-[var(--background)] text-[var(--muted)]" : "bg-gray-100 text-gray-600");

  return (
    <header
      className={
        isPublic
          ? "bg-gradient-to-b from-blue-50 to-white pt-28 pb-6 md:pt-32 md:pb-8"
          : "bg-gradient-to-b from-blue-50 to-white pt-12 pb-16"
      }
    >
      {topSlot}
      <div
        className={
          alignWithToc
            ? "mx-auto max-w-3xl px-4 md:px-6 lg:grid lg:max-w-6xl lg:grid-cols-[220px_minmax(0,768px)] lg:justify-center lg:gap-x-8 lg:px-8"
            : "mx-auto max-w-3xl px-4"
        }
      >
        <div className={alignWithToc ? "min-w-0 lg:col-start-2" : undefined}>
        <FadeIn>
          {isPublic ? (
            <BlogListReturnLink
              href={categoryHref}
              className="mb-3 inline-flex min-h-11 items-center gap-1 text-sm text-[var(--muted)] hover:text-[var(--color-primary)]"
            >
              <ArrowLeft size={14} />
              칼럼 목록
            </BlogListReturnLink>
          ) : (
            <Link
              href={categoryHref}
              className="mb-6 inline-flex items-center gap-1 text-sm text-gray-500 hover:text-[var(--color-primary)]"
            >
              <ArrowLeft size={14} />
              {categoryLabel} 목록
            </Link>
          )}

          <div className="mb-4 flex flex-wrap items-center gap-3">
            {isPublic ? (
              <Link
                href={categoryHref}
                className={`inline-flex min-h-11 items-center rounded-full px-3 py-1 text-sm font-medium ${badgeColor}`}
              >
                {categoryLabel}
              </Link>
            ) : (
              <span className={`rounded-full px-3 py-1 text-sm font-medium ${badgeColor}`}>
                {categoryLabel}
              </span>
            )}
            <span className={isPublic ? "text-sm text-[var(--muted)]" : "text-sm text-gray-500"}>
              {formatDate(date)}
            </span>
            <span
              className={
                isPublic
                  ? "flex items-center gap-1 text-sm text-[var(--muted)]"
                  : "flex items-center gap-1 text-sm text-gray-500"
              }
            >
              <Clock size={13} />
              {readTime ?? "1분"} 읽기
            </span>
          </div>

          <h1
            className={`font-headline text-3xl font-bold leading-tight sm:text-4xl md:text-5xl ${
              isPublic ? "text-[var(--foreground)]" : "text-gray-900"
            }`}
          >
            {title}
          </h1>
          <p
            className={`blog-post-excerpt mt-3 text-lg md:text-xl ${
              isPublic ? "text-[var(--muted)]" : "text-gray-600"
            }`}
          >
            {subtitle}
          </p>
          <p className={`mt-4 text-sm ${isPublic ? "text-[var(--muted)]" : "text-gray-500"}`}>
            {isPublic ? (
              <Link
                href="/about"
                className="inline-flex min-h-11 items-center font-medium text-[var(--foreground)] hover:text-[var(--color-primary)]"
              >
                {CLINIC.name} 원장 {DOCTORS[0].name}
              </Link>
            ) : (
              <span className="font-medium text-gray-700">
                {CLINIC.name} 원장 {DOCTORS[0].name}
              </span>
            )}
            <span className="mx-1.5">·</span>
            {DOCTORS[0].position}
          </p>

          {afterAuthor}
        </FadeIn>
        </div>
      </div>
    </header>
  );
}

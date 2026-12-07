import Link from "next/link";
import { Clock } from "lucide-react";
import { categoryColors, getBlogPostUrl, getCategoryLabel } from "@/lib/blog";
import type { BlogPostMeta } from "@/lib/blog";
import { formatDate } from "@/lib/format";

export function BlogPostCard({
  post,
  surface = "surface",
  showExcerpt = true,
  linkAttributes,
}: {
  post: Pick<BlogPostMeta, "slug" | "category" | "title" | "subtitle" | "excerpt" | "date" | "readTime">;
  surface?: "surface" | "background";
  showExcerpt?: boolean;
  linkAttributes?: Record<string, string | number | undefined>;
}) {
  const href = getBlogPostUrl(post.slug, post.category);
  const articleSurfaceClass =
    surface === "surface"
      ? "bg-[var(--surface)] hover:border-[var(--color-primary)]/20"
      : "bg-[var(--background)] hover:border-[var(--border)]";
  const badgeFallbackClass =
    surface === "surface"
      ? "bg-[var(--background)] text-[var(--muted)]"
      : "bg-gray-100 text-gray-600";

  return (
    <Link {...linkAttributes} href={href} className="block h-full">
      <article
        className={`flex h-full flex-col rounded-2xl border border-[var(--border)] p-6 transition-all hover:shadow-lg ${articleSurfaceClass}`}
      >
        <span
          className={`mb-3 w-fit rounded-md px-2 py-0.5 text-xs font-semibold ${categoryColors[post.category as keyof typeof categoryColors] ?? badgeFallbackClass}`}
        >
          {getCategoryLabel(post.category)}
        </span>
        <h3 className="mb-1 text-base font-bold leading-snug text-[var(--foreground)]">
          {post.title}
        </h3>
        <p className={showExcerpt ? "mb-2 text-sm text-[var(--muted)]" : "mb-3 text-sm text-[var(--muted)]"}>
          {post.subtitle}
        </p>
        {showExcerpt && (
          <p className="mb-4 flex-1 text-sm leading-relaxed text-[var(--foreground)] line-clamp-2">
            {post.excerpt}
          </p>
        )}
        <div
          className={`${showExcerpt ? "" : "mt-auto "}flex items-center gap-3 border-t border-[var(--border)] pt-3 text-sm text-[var(--muted)]`}
        >
          <span>{formatDate(post.date)}</span>
          <span className="flex items-center gap-1">
            <Clock size={14} />
            {post.readTime} 읽기
          </span>
        </div>
      </article>
    </Link>
  );
}

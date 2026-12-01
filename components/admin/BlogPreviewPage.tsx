import { notFound, redirect } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { BASE_URL, TREATMENTS } from "@/lib/constants";
import {
  getCategoryLabel,
  getCategoryFromSlug,
  getBlogPostUrl,
  getRelatedTreatmentId,
} from "@/lib/blog";
import { FadeIn } from "@/components/ui/Motion";
import { CTABanner } from "@/components/ui/CTABanner";
import { getPostBySlugFresh } from "@/lib/blog-supabase";
import { getResearchPageAdmin } from "@/lib/research/papers";
import TableOfContents from "@/components/blog/TableOfContents";
import { getHeadingList } from "@/components/blog/BlogPostRenderer";
import InlineBlocksEditor from "@/components/blog/InlineBlocksEditor";
import { BlogEditProvider } from "@/components/blog/BlogEditProvider";
import { BlogArticleHeader } from "@/components/blog/BlogArticleHeader";
import { InlineBlogEditButton } from "@/components/admin/InlineBlogEditButton";
import { getResearchCalloutNotices } from "@/lib/blog/research-callout-notices";
import { getAdminAccessServer } from "@/lib/server-admin-check";

// ----------------------------------------------------------------
// 프리뷰 페이지
// ----------------------------------------------------------------

export async function BlogPreviewPage({
  params,
  staff = false,
}: {
  params: Promise<{ category: string; slug: string }>;
  staff?: boolean;
}) {
  // Validate the session and administrator role before reading unpublished data.
  const access = await getAdminAccessServer();
  if (!access || (!staff && !access.isOwner)) redirect(staff ? "/staff/login" : access ? "/staff" : "/admin/login");

  const { category, slug } = await params;

  const categorySlug = getCategoryFromSlug(category);
  if (!categorySlug) notFound();

  const post = await getPostBySlugFresh(slug);
  if (!post) notFound();
  const researchNotices = await getResearchCalloutNotices(post.blocks, getResearchPageAdmin);

  const categoryLabel = getCategoryLabel(post.category);
  const headings = getHeadingList(post);

  const relatedTreatmentId = getRelatedTreatmentId(post.category);
  const relatedTreatment = relatedTreatmentId
    ? (TREATMENTS.find((t) => t.id === relatedTreatmentId) ?? null)
    : null;

  const publicUrl = `${BASE_URL}${getBlogPostUrl(slug, post.category)}`;

  return (
    <BlogEditProvider slug={slug} initialBlocks={post.blocks} initialResearchNotices={researchNotices}>
      <article>
        {/* 헤더 */}
        <BlogArticleHeader
          title={post.title}
          subtitle={post.subtitle}
          category={post.category}
          categoryLabel={categoryLabel}
          date={post.date}
          readTime={post.readTime}
          variant="preview"
          topSlot={
            !staff ? (
              <InlineBlogEditButton
                post={{
                  slug,
                  title: post.title,
                  subtitle: post.subtitle,
                  excerpt: post.excerpt,
                  category: post.category,
                  tags: post.tags,
                  date: post.date,
                  published: false,
                  publicUrl,
                }}
              />
            ) : undefined
          }
        />

        {/* 본문 */}
        <section className="bg-white px-4 pt-10 pb-16 md:px-6 md:pt-12 md:pb-20 lg:px-8 lg:pb-24">
          <div className="mx-auto max-w-3xl">
            {headings.length >= 3 && (
              <FadeIn>
                <TableOfContents headings={headings} />
              </FadeIn>
            )}
            <div className="space-y-10">
              <InlineBlocksEditor
                post={{
                  slug,
                  title: post.title,
                  subtitle: post.subtitle,
                  excerpt: post.excerpt,
                  category: post.category,
                  tags: post.tags,
                  date: post.date,
                }}
              />
            </div>
          </div>
        </section>
      </article>

      {/* 관련 진료 배너 */}
      {relatedTreatment && (
        <section className="bg-white px-4 py-4">
          <FadeIn className="mx-auto max-w-3xl">
            <div className="flex items-center justify-between rounded-2xl border border-blue-100 bg-blue-50/50 p-5">
              <div>
                <span className="mb-1 block text-sm font-medium text-[var(--color-gold)]">
                  관련 진료
                </span>
                <span className="text-base font-bold text-gray-900">
                  {relatedTreatment.name}
                </span>
                <span className="ml-2 text-sm text-gray-500">
                  {relatedTreatment.shortDesc}
                </span>
              </div>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--color-primary)] text-white">
                <ArrowRight size={16} />
              </span>
            </div>
          </FadeIn>
        </section>
      )}

      {/* CTA (미리보기용 — 실제 전화 연결 없음) */}
      <CTABanner
        heading="미리보기 — CTA 영역"
        description="발행 후 카테고리에 맞는 CTA 문구가 표시됩니다."
      />
    </BlogEditProvider>
  );
}

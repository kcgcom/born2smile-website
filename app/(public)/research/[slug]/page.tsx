import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { BASE_URL } from "@/lib/constants";
import { getResearchPageFresh, getResearchPageAdmin } from "@/lib/research/papers";
import { getBreadcrumbJsonLd, serializeJsonLd } from "@/lib/jsonld";
import { FadeIn } from "@/components/ui/Motion";
import { InlineResearchEditButton } from "@/components/admin/InlineResearchEditButton";
import { ResearchEditProvider } from "@/components/admin/ResearchEditContext";
import { ResearchPapersView } from "@/components/research/ResearchPapersView";
import { ResearchDisclaimer } from "@/components/research/ResearchDisclaimer";
import { getIsAdminServer } from "@/lib/server-admin-check";

// 공개 검증 상태(verified) 즉시 반영과 관리자 미검증 미리보기를 위해 동적 렌더링한다.
export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const page = await getResearchPageFresh(slug);
  if (!page) return {};

  return {
    title: page.title,
    description: page.description,
    alternates: { canonical: `${BASE_URL}/research/${slug}` },
    openGraph: {
      title: page.title,
      description: page.description,
      url: `${BASE_URL}/research/${slug}`,
    },
  };
}

export default async function ResearchPageDetail({ params }: Props) {
  const { slug } = await params;
  const isAdmin = await getIsAdminServer();

  let page;
  let verified: boolean;

  if (isAdmin) {
    const result = await getResearchPageAdmin(slug);
    if (!result) notFound();
    page = result.page;
    verified = result.verified;
  } else {
    page = await getResearchPageFresh(slug);
    if (!page) notFound();
    verified = true;
  }

  const breadcrumbJsonLd = getBreadcrumbJsonLd([
    { name: "홈", href: "/" },
    { name: "연구 자료", href: "/research" },
    { name: page.title, href: `/research/${slug}` },
  ]);

  return (
    <ResearchEditProvider>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbJsonLd) }}
      />
      <InlineResearchEditButton page={page} verified={verified} />

      {/* 히어로 */}
      <section className="bg-gradient-to-b from-blue-50 to-white pt-32 pb-12 text-center md:pb-14">
        <div className="mx-auto max-w-3xl px-4">
          <FadeIn>
            <Link
              href="/research"
              className="mb-3 inline-flex min-h-11 items-center gap-1 text-sm text-[var(--muted)] hover:text-[var(--color-primary)]"
            >
              <ArrowLeft size={14} aria-hidden="true" />
              임상 연구 자료실
            </Link>
            <p className="mb-2 text-sm font-medium tracking-widest text-[var(--color-gold-text)] uppercase">
              {page.category} · Clinical Research
            </p>
            <h1 className="font-headline text-3xl font-bold leading-snug text-[var(--foreground)] md:text-4xl">
              {page.title}
            </h1>
            <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-[var(--muted)] md:text-lg">
              {page.subtitle}
            </p>
          </FadeIn>
        </div>
      </section>

      <ResearchDisclaimer maxWidth="3xl" />

      {/* 논문 목록 */}
      <section className="section-padding bg-[var(--surface)]">
        <div className="mx-auto max-w-3xl px-4">
          <ResearchPapersView page={page} />
        </div>
      </section>

      {/* 관련 블로그 */}
      {page.relatedBlogSlugs.length > 0 && (
        <section className="section-padding bg-[var(--background)]">
          <div className="mx-auto max-w-3xl px-4">
            <FadeIn>
              <h2 className="font-headline mb-6 text-xl font-bold text-[var(--foreground)]">
                환자분께 드리는 관련 글
              </h2>
              <div className="space-y-3">
                {page.relatedBlogSlugs.map((post) => (
                  <Link
                    key={post.slug}
                    href={`/blog/${post.category}/${post.slug}`}
                    className="group flex items-center justify-between gap-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-5 py-4 transition-all hover:border-[var(--color-primary)]/30 hover:shadow-sm"
                  >
                    <span className="text-sm font-medium text-[var(--foreground)] transition-colors group-hover:text-[var(--color-primary)]">
                      {post.title}
                    </span>
                    <ArrowRight className="h-4 w-4 shrink-0 text-[var(--muted)] transition-colors group-hover:text-[var(--color-primary)]" />
                  </Link>
                ))}
              </div>
            </FadeIn>
          </div>
        </section>
      )}
    </ResearchEditProvider>
  );
}

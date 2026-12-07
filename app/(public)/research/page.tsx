import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, ArrowRight, EyeOff } from "lucide-react";
import { BASE_URL } from "@/lib/constants";
import { getAllResearchPagesFresh, getAllResearchPagesAdmin } from "@/lib/research/papers";
import { getBreadcrumbJsonLd, serializeJsonLd } from "@/lib/jsonld";
import { FadeIn, StaggerContainer, StaggerItem } from "@/components/ui/Motion";
import { getIsAdminServer } from "@/lib/server-admin-check";
import { ResearchDisclaimer } from "@/components/research/ResearchDisclaimer";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "임상 연구 자료실",
  description:
    "서울본치과가 진료 근거로 삼는 국제 학술 논문을 환자 눈높이에 맞게 요약합니다. 임플란트 생존율, 신경치료 통증, 당뇨·흡연과 구강건강 등 주요 주제별 메타분석 결과를 확인하세요.",
  alternates: { canonical: `${BASE_URL}/research` },
  openGraph: {
    title: "임상 연구 자료실 | 서울본치과",
    description:
      "국제 학술 논문을 환자 눈높이에 맞게 요약한 임상 연구 페이지 모음입니다.",
    url: `${BASE_URL}/research`,
  },
};

const CATEGORY_COLOR: Record<string, string> = {
  임플란트: "bg-blue-50 text-blue-700",
  보존치료: "bg-sky-50 text-sky-700",
  보철치료: "bg-slate-100 text-slate-700",
  소아치료: "bg-[var(--color-gold-bg)] text-[var(--color-gold-text)]",
  치아교정: "bg-blue-50 text-[var(--color-primary-dark)]",
  예방관리: "bg-emerald-50 text-emerald-700",
  건강상식: "bg-slate-100 text-slate-700",
};

export default async function ResearchHubPage() {
  const isAdmin = await getIsAdminServer();

  const pages = isAdmin
    ? await getAllResearchPagesAdmin()
    : (await getAllResearchPagesFresh()).map((page) => ({ page, verified: true }));

  const breadcrumbJsonLd = getBreadcrumbJsonLd([
    { name: "홈", href: "/" },
    { name: "연구 자료", href: "/research" },
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbJsonLd) }}
      />

      {/* 히어로 */}
      <section className="bg-gradient-to-b from-blue-50 to-white pt-32 pb-12 text-center md:pb-14">
        <div className="mx-auto max-w-3xl px-4">
          <FadeIn>
            <p className="mb-2 text-sm font-medium tracking-widest text-[var(--color-gold-text)] uppercase">
              Clinical Research
            </p>
            <h1 className="font-headline text-4xl font-bold leading-tight text-[var(--foreground)] md:text-5xl">
              임상 연구 자료실
            </h1>
            <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-[var(--muted)] md:text-lg">
              국제 학술지에 발표된 메타분석과 체계적 문헌고찰을 환자 눈높이에
              맞게 요약했습니다. 숫자 뒤에 있는 맥락을 함께 확인하세요.
            </p>
          </FadeIn>
        </div>
      </section>

      <ResearchDisclaimer />

      {/* 연구 목록 */}
      <section className="section-padding bg-[var(--surface)]">
        <div className="mx-auto max-w-5xl px-4">
          {pages.length === 0 && (
            <p className="py-16 text-center text-[var(--muted)]">연구 자료를 준비 중입니다.</p>
          )}
          <StaggerContainer className="space-y-4">
            {pages.map(({ page, verified }) => (
              <StaggerItem key={page.slug}>
                <Link
                  href={`/research/${page.slug}`}
                  className={`group flex flex-col gap-4 rounded-2xl border px-6 py-5 transition-all hover:shadow-sm sm:flex-row sm:items-center ${
                    verified
                      ? "border-[var(--border)] hover:border-[var(--color-primary)]/30"
                      : "border-dashed border-amber-300 bg-amber-50/40 hover:border-amber-400"
                  }`}
                >
                  <div className="flex-1">
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-md px-2 py-0.5 text-xs font-semibold ${CATEGORY_COLOR[page.category] ?? "bg-slate-100 text-slate-600"}`}
                      >
                        {page.category}
                      </span>
                      <span className="text-xs text-[var(--muted)]">
                        논문 {page.paperCount}편
                      </span>
                      {!verified && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
                          <EyeOff className="h-3 w-3" />
                          검증 전 (비공개)
                        </span>
                      )}
                    </div>
                    <h2 className="text-base font-bold leading-snug text-[var(--foreground)] transition-colors group-hover:text-[var(--color-primary)]">
                      {page.title}
                    </h2>
                    <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-[var(--muted)]">
                      {page.hubSummary ?? page.description}
                    </p>
                    <div className="mt-4 rounded-xl bg-blue-50/60 px-4 py-3">
                      {page.hubHighlightStat && page.hubHighlightLabel ? (
                        <>
                          <p className="text-2xl font-bold leading-none text-blue-700">
                            {page.hubHighlightStat}
                          </p>
                          <p className="mt-1 text-sm font-semibold text-slate-900">
                            {page.hubHighlightLabel}
                          </p>
                          {page.hubHighlightContext && (
                            <p className="mt-1 text-xs text-slate-500">
                              {page.hubHighlightContext}
                            </p>
                          )}
                        </>
                      ) : (
                        (() => {
                          const fallback = page.firstFinding;
                          return fallback ? (
                            <>
                              <p className="text-2xl font-bold leading-none text-blue-700">
                                {fallback.stat}
                              </p>
                              <p className="mt-1 text-sm font-semibold text-slate-900">
                                {fallback.label}
                              </p>
                              {fallback.context && (
                                <p className="mt-1 text-xs text-slate-500">
                                  {fallback.context}
                                </p>
                              )}
                            </>
                          ) : (
                            <p className="text-sm text-slate-500">
                              대표 근거를 준비 중입니다.
                            </p>
                          );
                        })()
                      )}
                    </div>
                  </div>
                  <div className="shrink-0 flex items-center gap-1 self-start sm:self-end text-sm font-medium text-blue-600 transition-all group-hover:gap-2">
                    <BookOpen className="w-4 h-4" />
                    연구 보기
                    <ArrowRight className="w-4 h-4" />
                  </div>
                </Link>
              </StaggerItem>
            ))}
          </StaggerContainer>
        </div>
      </section>
    </>
  );
}


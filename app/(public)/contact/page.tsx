import type { Metadata } from "next";
import { Clock, MapPin, MessageCircle } from "lucide-react";
import { BASE_URL } from "@/lib/constants";
import { getOpeningHoursJsonLd } from "@/lib/opening-hours-jsonld";
import { getBreadcrumbJsonLd, serializeJsonLd } from "@/lib/jsonld";
import { getSiteClinic, getSiteHours, getSiteLinks } from "@/lib/site-config-supabase";
import { TrackedAnchor } from "@/components/analytics/TrackedAnchor";
import { ClinicDirections } from "@/components/ui/ClinicDirections";
import { EmergencyNoticeBanner } from "@/components/EmergencyNoticeBanner";
import { ClinicHoursCard } from "@/components/clinic-status/ClinicHoursCard";
import { ContactCtaCards } from "@/components/clinic-status/ContactCtaCards";

export async function generateMetadata(): Promise<Metadata> {
  const clinic = await getSiteClinic();
  return {
    title: "문의·예약",
    description: `${clinic.name} 문의·예약 페이지입니다. 대표전화 ${clinic.phone}, ${clinic.address}. 요일별 진료시간과 점심시간, 카카오맵 길찾기, 네이버 예약과 전화 상담 방법을 빠르게 확인하실 수 있습니다. 체크포인트도 함께 안내합니다.`,
    keywords: ["김포치과 예약", "김포한강신도시 치과 상담", "장기동 치과 전화", "서울본치과 상담"],
    alternates: { canonical: `${BASE_URL}/contact` },
    openGraph: {
      title: `문의·예약 | ${clinic.name}`,
      description: `대표전화, 진료시간, 네이버 예약과 길찾기 안내를 ${clinic.name} 문의·예약 페이지에서 확인하세요.`,
      siteName: clinic.name,
      locale: "ko_KR",
      type: "website",
      url: `${BASE_URL}/contact`,
      images: [
        {
          url: "/images/og-waiting-room.jpg",
          width: 1200,
          height: 630,
          alt: `${clinic.name} 대기실`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: `문의·예약 | ${clinic.name}`,
      description: `대표전화, 진료시간, 네이버 예약과 길찾기 안내를 ${clinic.name} 문의·예약 페이지에서 확인하세요.`,
      images: ["/images/og-waiting-room.jpg"],
    },
  };
}

function getContactJsonLd(
  clinic: Awaited<ReturnType<typeof getSiteClinic>>,
  hours: Awaited<ReturnType<typeof getSiteHours>>,
) {
  return {
    "@context": "https://schema.org",
    "@type": "ContactPage",
    name: `문의·예약 | ${clinic.name}`,
    description: `${clinic.name} 예약 및 전화 상담 안내`,
    url: `${BASE_URL}/contact`,
    mainEntity: {
      "@type": "Dentist",
      "@id": `${BASE_URL}/#organization`,
      ...getOpeningHoursJsonLd(hours),
      name: clinic.name,
      telephone: clinic.phoneIntl,
      address: {
        "@type": "PostalAddress",
        streetAddress: clinic.addressShort,
        addressLocality: "김포시 장기동",
        addressRegion: "경기도",
        addressCountry: "KR",
      },
      contactPoint: {
        "@type": "ContactPoint",
        telephone: clinic.phoneIntl,
        contactType: "예약 및 상담",
        availableLanguage: "Korean",
      },
    },
  };
}

export default async function ContactPage() {
  const [clinic, hours, links] = await Promise.all([
    getSiteClinic(),
    getSiteHours(),
    getSiteLinks(),
  ]);
  const contactJsonLd = getContactJsonLd(clinic, hours);
  const breadcrumbJsonLd = getBreadcrumbJsonLd([
    { name: "홈", href: "/" },
    { name: "문의·예약", href: "/contact" },
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(contactJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbJsonLd) }}
      />
      <section className="bg-gradient-to-b from-blue-50 to-white pt-22 pb-0 text-center md:pt-28">
        <div className="mx-auto max-w-2xl px-4">
          <EmergencyNoticeBanner />
          <div className="sr-only md:not-sr-only">
            <p className="mb-2 text-sm font-medium tracking-widest text-[var(--color-gold-text)] uppercase">
              Contact
            </p>
            <h1 className="font-headline text-4xl font-bold leading-tight text-[var(--foreground)] md:text-5xl">
              문의·예약
            </h1>
            <p className="mx-auto mt-4 max-w-xl break-keep text-base leading-relaxed text-[var(--muted)] md:text-lg">
              작은 불편함도 편하게 물어보세요.
              <br className="sm:hidden" />
              {" "}꼭 필요한 치료만 안내합니다.
            </p>
          </div>
        </div>
      </section>

      <section className="bg-[var(--surface)] px-4 pt-0 pb-16 md:px-6 md:pt-10 md:pb-20 lg:px-8 lg:pb-24">
        <div className="container-narrow">
          <div className="grid gap-10 md:grid-cols-2">
            {/* 진료시간 + 예약·전화 CTA */}
            <div className="flex flex-col gap-4 md:gap-6">
              <h2 className="font-headline flex items-center gap-2 text-2xl font-bold leading-snug text-[var(--foreground)] md:gap-2.5 md:text-3xl">
                <Clock
                  aria-hidden="true"
                  className="h-6 w-6 shrink-0 text-[var(--color-gold)] md:h-7 md:w-7"
                />
                진료시간
              </h2>

              {/* 진료시간 */}
              <ClinicHoursCard hours={hours} showHeading={false} />

              <ContactCtaCards clinic={clinic} />

              {links.kakaoChannel && (
                <TrackedAnchor
                  href={links.kakaoChannel}
                  event="contact_kakao_click"
                  properties={{ cta_location: "contact_kakao", page_type: "contact" }}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="카카오톡 채널로 상담하기 (새 창)"
                  className="flex items-center gap-4 rounded-2xl border border-[var(--border)] bg-[#FEE500] p-6 text-[var(--foreground)] transition-colors hover:bg-[#FDD835]"
                >
                  <div className="flex h-14 w-14 items-center justify-center rounded-full bg-white/60">
                    <MessageCircle
                      size={28}
                      aria-hidden="true"
                      className="text-[var(--foreground)]"
                    />
                  </div>
                  <div>
                    <div className="text-sm text-[var(--foreground)]">카카오톡 상담</div>
                    <div className="text-sm font-bold">채널 바로가기</div>
                  </div>
                </TrackedAnchor>
              )}
            </div>

            {/* 오시는 길 + 지도 */}
            <div
              id="directions"
              className="flex scroll-mt-20 flex-col gap-6 border-t border-[var(--border)] pt-6 md:scroll-mt-28 md:border-t-0 md:pt-0"
            >
              <h2 className="font-headline flex items-center gap-2 text-2xl font-bold leading-snug text-[var(--foreground)] md:gap-2.5 md:text-3xl">
                <MapPin
                  aria-hidden="true"
                  className="h-6 w-6 shrink-0 text-[var(--color-primary)] md:h-7 md:w-7"
                />
                오시는 길
              </h2>
              <ClinicDirections
                clinic={clinic}
                links={links}
                pageType="contact"
                ctaLocation="contact_map"
                surface="muted"
                className="md:flex-1"
                mapClassName="aspect-[4/3] md:aspect-auto md:min-h-[340px] md:flex-1"
              />
            </div>
          </div>
        </div>
      </section>

      <div className="h-16 md:hidden" />
    </>
  );
}

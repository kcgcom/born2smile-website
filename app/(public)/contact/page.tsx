import type { Metadata } from "next";
import { Phone, MessageCircle, MapPin, Clock, ChevronRight } from "lucide-react";
import { BASE_URL, NAVER_BOOKING_URL } from "@/lib/constants";
import { getOpeningHoursJsonLd } from "@/lib/opening-hours-jsonld";
import { getBreadcrumbJsonLd, serializeJsonLd } from "@/lib/jsonld";
import { getSiteClinic, getSiteHours, getSiteLinks } from "@/lib/site-config-supabase";
import { TrackedAnchor } from "@/components/analytics/TrackedAnchor";
import { FadeIn } from "@/components/ui/Motion";
import { KakaoMap } from "@/components/ui/KakaoMap";
import { NaverBookingIcon } from "@/components/ui/NaverBookingIcon";
import { EmergencyNoticeBanner } from "@/components/EmergencyNoticeBanner";

export async function generateMetadata(): Promise<Metadata> {
  const clinic = await getSiteClinic();
  return {
    title: "상담 안내",
    description: `${clinic.name} 상담 안내 페이지입니다. 대표전화 ${clinic.phone}, ${clinic.address}. 요일별 진료시간과 점심시간, 카카오맵 길찾기, 첫 내원 전 준비사항과 예약 문의 방법을 빠르게 확인해 상담을 시작하실 수 있습니다. 체크포인트도 함께 안내합니다.`,
    keywords: ["김포치과 예약", "김포한강신도시 치과 상담", "장기동 치과 전화", "서울본치과 상담"],
    alternates: { canonical: `${BASE_URL}/contact` },
    openGraph: {
      title: `상담 안내 | ${clinic.name}`,
      description: `대표전화, 진료시간, 길찾기와 첫 내원 전 확인할 내용을 ${clinic.name} 상담 안내 페이지에서 확인하세요.`,
      siteName: clinic.name,
      locale: "ko_KR",
      type: "website",
      url: `${BASE_URL}/contact`,
      images: [
        {
          url: "/images/facility/exterior.jpg",
          alt: `${clinic.name} 오시는 길 안내`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: `상담 안내 | ${clinic.name}`,
      description: `대표전화, 진료시간, 길찾기와 첫 내원 전 확인할 내용을 ${clinic.name} 상담 안내 페이지에서 확인하세요.`,
      images: ["/images/facility/exterior.jpg"],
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
    name: `상담 안내 | ${clinic.name}`,
    description: `${clinic.name} 전화 상담 안내`,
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
    { name: "상담 안내", href: "/contact" },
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
          <FadeIn className="sr-only md:not-sr-only">
            <p className="mb-2 text-sm font-medium tracking-widest text-[var(--color-gold-text)] uppercase">
              Contact
            </p>
            <h1 className="font-headline text-4xl font-bold leading-tight text-[var(--foreground)] md:text-5xl">
              상담 안내
            </h1>
            <p className="mx-auto mt-4 max-w-xl break-keep text-base leading-relaxed text-[var(--muted)] md:text-lg">
              작은 불편함도 편하게 물어보세요.
              <br className="sm:hidden" />
              {" "}꼭 필요한 치료만 안내합니다.
            </p>
          </FadeIn>
        </div>
      </section>

      <section className="bg-[var(--surface)] px-4 pt-0 pb-16 md:px-6 md:pt-10 md:pb-20 lg:px-8 lg:pb-24">
        <div className="container-narrow">
          <div className="grid gap-10 md:grid-cols-2">
            {/* 진료 예약 및 상담 */}
            <FadeIn direction="left" className="flex flex-col gap-3.5 md:gap-6">
              <h2 className="sr-only font-headline text-2xl font-bold text-[var(--foreground)] md:not-sr-only">
                진료 예약 및 상담
              </h2>

              {/* 진료시간 */}
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--background)] p-5 md:p-6">
                <h3 className="mb-3 flex items-center gap-2 text-lg font-bold text-[var(--foreground)] md:mb-4">
                  <Clock
                    size={18}
                    aria-hidden="true"
                    className="text-[var(--color-gold)]"
                  />
                  진료시간
                </h3>
                <ul className="space-y-1.5 text-sm md:space-y-2">
                  {hours.schedule.map((item) => (
                    <li
                      key={item.day}
                      className="flex justify-between text-[var(--foreground)]"
                    >
                      <span>
                        {item.day}
                        {"note" in item && item.note && (
                          <span className="ml-1 text-sm text-[var(--color-gold-text)]">
                            ({item.note})
                          </span>
                        )}
                      </span>
                      <span
                        className={item.open ? "font-medium text-[var(--foreground)]" : "text-[var(--muted)]"}
                      >
                        {item.time}
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-sm text-[var(--muted)]">
                  점심시간: {hours.lunchTime} | {hours.closedDays}
                </p>
                {hours.notice && (
                  <p className="mt-1 text-sm text-[var(--muted)]">{hours.notice}</p>
                )}
                {hours.needsVisitConfirmation && (
                  <p className="mt-2 text-sm font-medium text-[var(--foreground)]">
                    최근 휴진·시간 변경이 반영되지 않았을 수 있습니다. 방문 전 전화로 확인해 주세요.
                  </p>
                )}
                {hours.exceptions.length > 0 && (
                  <div className="mt-3 border-t border-[var(--border)] pt-3">
                    <p className="text-sm font-medium text-[var(--foreground)]">임시 휴진 · 진료시간 변경 안내</p>
                    <ul className="mt-2 space-y-1.5 text-sm text-[var(--muted)]">
                      {hours.exceptions.map((exception, index) => (
                        <li key={`${exception.date}-${index}`}>
                          <span className="font-medium text-[var(--foreground)]">{exception.date}</span>
                          <span className="ml-2">
                            {exception.time || (exception.open ? "변경 진료 (전화 문의)" : "휴진")}
                          </span>
                          {exception.note ? <span className="ml-2 text-[var(--muted)]">· {exception.note}</span> : null}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              <TrackedAnchor
                href={NAVER_BOOKING_URL}
                event="naver_booking_click"
                properties={{ cta_location: "contact_main", page_type: "contact" }}
                aria-label="네이버 예약"
                className="naver-booking-button group flex items-center gap-4 rounded-2xl p-4 shadow-xs md:p-6"
              >
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary/5 md:h-14 md:w-14">
                  <NaverBookingIcon size={24} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-[var(--muted)] md:text-sm">
                    24시간 온라인 간편 예약
                  </div>
                  <div className="text-xl font-bold text-[var(--color-primary)] md:text-2xl">
                    네이버 예약
                  </div>
                </div>
                <ChevronRight
                  size={20}
                  aria-hidden="true"
                  className="shrink-0 text-[var(--color-primary)]/70 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
                />
              </TrackedAnchor>

              <TrackedAnchor
                href={clinic.phoneHref}
                event="contact_phone_click"
                properties={{ cta_location: "contact_main", page_type: "contact" }}
                aria-label={`대표전화 ${clinic.phone}`}
                className="group flex items-center gap-4 rounded-2xl bg-[var(--color-primary)] p-4 text-white shadow-xs transition-colors hover:bg-[var(--color-primary-dark)] motion-reduce:transition-none md:p-6"
              >
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/20 md:h-14 md:w-14">
                  <Phone className="h-6 w-6 md:h-7 md:w-7" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs text-blue-50 md:text-sm">대표전화</div>
                  <div className="text-xl font-bold tabular-nums md:text-2xl">{clinic.phone}</div>
                </div>
                <ChevronRight
                  size={20}
                  aria-hidden="true"
                  className="shrink-0 text-white/75 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
                />
              </TrackedAnchor>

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
            </FadeIn>

            {/* 오시는 길 + 지도 */}
            <FadeIn direction="right" delay={0.2} className="flex flex-col gap-6">
              <h2 className="font-headline text-2xl font-bold text-[var(--foreground)]">
                <MapPin
                  size={22}
                  aria-hidden="true"
                  className="mr-2 inline-block text-[var(--color-primary)]"
                />
                오시는 길
              </h2>
              <KakaoMap
                className="aspect-square md:aspect-auto md:min-h-64 md:flex-1"
                zoomLevel={4}
                markerOffsetY={0.18}
                showZoomControl
                labelPlacement="right"
                clinicName={clinic.name}
                clinicAddress={clinic.address}
              />
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--background)] p-6">
                <p className="font-medium text-[var(--foreground)]">{clinic.name}</p>
                <p className="mt-1 text-sm text-[var(--muted)]">{clinic.address}</p>
                <TrackedAnchor
                  href={clinic.phoneHref}
                  event="contact_phone_click"
                  properties={{ cta_location: "contact_bottom", page_type: "contact" }}
                  className="-mt-1 -mb-3 inline-flex min-h-11 items-center text-sm font-medium text-[var(--color-primary)]"
                  aria-label={`전화 상담 ${clinic.phone}`}
                >
                  {clinic.phone}
                </TrackedAnchor>
              </div>
            </FadeIn>
          </div>
        </div>
      </section>

      <div className="h-16 md:hidden" />
    </>
  );
}

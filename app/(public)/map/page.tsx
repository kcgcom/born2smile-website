import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ChevronRight, MapPin, Phone } from "lucide-react";
import { BASE_URL } from "@/lib/constants";
import { getBreadcrumbJsonLd, serializeJsonLd } from "@/lib/jsonld";
import { getSiteClinic, getSiteLinks } from "@/lib/site-config-supabase";
import { TrackedAnchor } from "@/components/analytics/TrackedAnchor";
import { EmergencyNoticeBanner } from "@/components/EmergencyNoticeBanner";
import { ClinicLocationCard } from "@/components/ui/ClinicDirections";
import { KakaoMap } from "@/components/ui/KakaoMap";

export async function generateMetadata(): Promise<Metadata> {
  const clinic = await getSiteClinic();
  return {
    title: "오시는 길",
    description: `${clinic.name} 오시는 길 안내입니다. ${clinic.address}. 위치·주차 정보와 길찾기 안내를 확인하실 수 있습니다.`,
    robots: { index: false, follow: true },
    alternates: { canonical: `${BASE_URL}/map` },
    openGraph: {
      title: `오시는 길 | ${clinic.name}`,
      description: `${clinic.address}. 위치·주차 정보와 길찾기 안내를 확인하세요.`,
      siteName: clinic.name,
      locale: "ko_KR",
      type: "website",
      url: `${BASE_URL}/map`,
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
      title: `오시는 길 | ${clinic.name}`,
      description: `${clinic.address}. 위치·주차 정보와 길찾기 안내를 확인하세요.`,
      images: ["/images/og-waiting-room.jpg"],
    },
  };
}

export default async function MapPage() {
  const [clinic, links] = await Promise.all([
    getSiteClinic(),
    getSiteLinks(),
  ]);
  const breadcrumbJsonLd = getBreadcrumbJsonLd([
    { name: "홈", href: "/" },
    { name: "문의·예약", href: "/contact" },
    { name: "오시는 길", href: "/map" },
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbJsonLd) }}
      />
      <section className="bg-gradient-to-b from-blue-50 to-white pt-22 pb-4 md:pt-28 md:pb-8">
        <div className="container-narrow px-4 md:px-6 lg:px-8">
          <EmergencyNoticeBanner />
          <div className="flex flex-col gap-1.5 md:items-center md:text-center">
            <p className="hidden text-sm font-medium tracking-widest text-[var(--color-gold-text)] uppercase md:block">
              Directions
            </p>
            <h1 className="font-headline flex items-center gap-2 text-2xl font-bold leading-tight text-[var(--foreground)] md:justify-center md:text-4xl">
              <MapPin
                aria-hidden="true"
                className="h-6 w-6 shrink-0 text-[var(--color-primary)] md:h-8 md:w-8"
              />
              오시는 길
            </h1>
          </div>
        </div>
      </section>

      <section className="bg-[var(--surface)] px-4 pt-2 pb-16 md:px-6 md:pt-6 md:pb-20 lg:px-8 lg:pb-24">
        <div className="container-narrow">
          <div className="grid gap-6 md:grid-cols-12 md:items-start">
            {/* 지도 */}
            <div className="md:col-span-7">
              <KakaoMap
                className="aspect-[4/3] w-full md:aspect-[16/11]"
                zoomLevel={4}
                markerOffsetX={0.01}
                mobileMarkerOffsetX={0}
                markerOffsetY={0.08}
                mobileMarkerOffsetY={-0.11}
                labelPlacement="right"
                clinicName={clinic.name}
                clinicAddress={clinic.address}
              />
            </div>

            {/* 주소 + 주차 + 길찾기 + 도착 문의 전화 */}
            <div className="flex flex-col gap-4 md:col-span-5">
              <ClinicLocationCard
                clinic={clinic}
                links={links}
                pageType="map"
                ctaLocation="map_page"
                surface="muted"
              />

              <TrackedAnchor
                href={clinic.phoneHref}
                event="contact_phone_click"
                properties={{ cta_location: "map_phone", page_type: "map" }}
                aria-label={`길 안내·도착 문의 대표전화 ${clinic.phone}`}
                className="group flex items-center gap-3 rounded-2xl border border-[var(--color-primary)]/25 bg-[var(--color-primary)]/[0.04] p-3.5 shadow-xs transition-[border-color,background-color,box-shadow] hover:border-[var(--color-primary)]/50 hover:bg-[var(--color-primary)]/[0.08] hover:shadow-sm motion-reduce:transition-none sm:gap-4 sm:p-4 md:p-5"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--color-primary)] text-white transition-colors group-hover:bg-[var(--color-primary-dark)] motion-reduce:transition-none sm:h-12 sm:w-12">
                  <Phone className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-xs leading-snug font-medium text-[var(--muted)] break-keep sm:text-sm">
                    길 찾기 어렵거나 예약 시간에 늦으실 때
                  </div>
                  <div className="mt-0.5 whitespace-nowrap text-lg font-bold tracking-tight tabular-nums text-[var(--foreground)] transition-colors group-hover:text-[var(--color-primary-dark)] motion-reduce:transition-none sm:text-xl">
                    {clinic.phone}
                  </div>
                </div>
                <ChevronRight
                  size={20}
                  aria-hidden="true"
                  className="shrink-0 text-[var(--color-primary)]/65 transition-[color,transform] group-hover:translate-x-0.5 group-hover:text-[var(--color-primary)] motion-reduce:transition-none"
                />
              </TrackedAnchor>

              <Link
                href="/contact"
                className="inline-flex min-h-11 items-center justify-center gap-1.5 self-start px-1 text-sm font-medium text-[var(--muted)] transition-colors hover:text-[var(--color-primary)]"
              >
                <span>진료시간·예약 전체 안내 보기</span>
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      <div className="h-16 md:hidden" />
    </>
  );
}

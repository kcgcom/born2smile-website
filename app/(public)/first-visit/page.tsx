import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Clock,
  CreditCard,
  MapPin,
  Phone,
  Pill,
  ShieldCheck,
} from "lucide-react";
import { BASE_URL } from "@/lib/constants";
import { getSiteClinic, getSiteHours } from "@/lib/site-config-supabase";
import { EmergencyNoticeBanner } from "@/components/EmergencyNoticeBanner";
import { ClinicHoursCard } from "@/components/clinic-status/ClinicHoursCard";

export async function generateMetadata(): Promise<Metadata> {
  const clinic = await getSiteClinic();
  const title = `처음 오시는 분 안내 | ${clinic.name}`;
  const description = `${clinic.name} 초진·예약 내원 전 확인 사항입니다. 신분증 지참, 복용 약물 확인, 진행 순서 및 오시는 길을 안내합니다.`;
  return {
    title: { absolute: title },
    description,
    robots: { index: false, follow: false },
    openGraph: {
      title,
      description,
      siteName: clinic.name,
      locale: "ko_KR",
      type: "website",
      url: `${BASE_URL}/first-visit`,
      images: [
        {
          url: "/images/og-waiting-room.jpg",
          width: 1200,
          height: 630,
          alt: `${clinic.name} 초진 안내`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: ["/images/og-waiting-room.jpg"],
    },
  };
}

const CHECKLIST_ITEMS = [
  {
    icon: CreditCard,
    badge: "필수 준비물",
    title: "신분증 또는 모바일 건강보험증",
    description:
      "건강보험 진료를 위해 실물 신분증(주민등록증·운전면허증·여권)이나 모바일 신분증·건강보험증 QR을 지참해 주세요. (사진·사본은 사용할 수 없습니다.)",
    note: "만 19세 미만 미성년자 등은 신분증 확인 대상에서 제외됩니다.",
  },
  {
    icon: Pill,
    badge: "안전한 진료",
    title: "복용 중인 약 · 전신질환 확인",
    description:
      "항혈전제(아스피린·와파린 등 피 묽게 하는 약), 골다공증 약·주사, 혈압·당뇨약, 약물 알레르기가 있다면 약 이름이나 약봉투·처방전 사진을 찍어 오시면 확인이 빠릅니다.",
    note: "안전한 진료를 위해 꼭 필요하며, 드시는 약은 임의로 중단하지 마세요.",
  },
  {
    icon: Clock,
    badge: "진행 안내",
    title: "초진 검진 및 치료 계획 상담",
    description:
      "접수 및 문진표 작성 후 치과 X-ray(파노라마)·필요 시 3D CT 촬영, 구강검진과 원장님 상담이 순서대로 진행됩니다.",
    note: "문진표 작성을 위해 예약 시간 5~10분 전 도착을 권장하며, 당일 진료 상황에 따라 소요 시간은 달라질 수 있습니다.",
  },
];

export default async function FirstVisitPage() {
  const [clinic, hours] = await Promise.all([getSiteClinic(), getSiteHours()]);

  return (
    <>
      <section className="bg-gradient-to-b from-blue-50 to-white pt-22 pb-6 md:pt-28 md:pb-10">
        <div className="container-narrow px-4 md:px-6 lg:px-8">
          <EmergencyNoticeBanner />
          <div className="flex flex-col gap-2 md:items-center md:text-center">
            <p className="text-xs font-semibold tracking-widest text-[var(--color-gold-text)] uppercase md:text-sm">
              First Visit Guide
            </p>
            <h1 className="font-headline flex items-center gap-2 text-2xl font-bold leading-tight text-[var(--foreground)] break-keep md:justify-center md:text-4xl">
              <ShieldCheck
                aria-hidden="true"
                className="h-6 w-6 shrink-0 text-[var(--color-primary)] md:h-8 md:w-8"
              />
              처음 오시는 분 안내
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-[var(--muted)] break-keep md:text-base">
              편안하고 정확한 진료를 위해 내원 전 아래 3가지만 가볍게 확인해 주세요.
            </p>
          </div>
        </div>
      </section>

      <section className="bg-[var(--surface)] px-4 pt-2 pb-16 md:px-6 md:pt-4 md:pb-24 lg:px-8">
        <div className="container-narrow space-y-6">
          <div className="grid gap-4 md:grid-cols-3">
            {CHECKLIST_ITEMS.map(({ icon: Icon, badge, title, description, note }) => (
              <div
                key={title}
                className="flex flex-col justify-between rounded-2xl border border-[var(--border)] bg-[var(--background)] p-5 shadow-2xs"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-primary)]/10 text-[var(--color-primary)]">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="shrink-0 whitespace-nowrap rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-[var(--color-primary)]">
                      {badge}
                    </span>
                  </div>
                  <h2 className="mt-4 text-lg font-bold text-[var(--foreground)] break-keep">
                    {title}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--foreground)]/85 break-keep">
                    {description}
                  </p>
                </div>
                <p className="mt-4 border-t border-[var(--border)] pt-3 text-xs leading-relaxed text-[var(--muted)] break-keep">
                  {note}
                </p>
              </div>
            ))}
          </div>

          <div className="grid gap-4 md:grid-cols-12">
            <ClinicHoursCard hours={hours} className="md:col-span-7" />

            <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[var(--color-primary)]/20 bg-[var(--color-primary)]/[0.04] p-5 md:col-span-5">
              <div>
                <h2 className="text-base font-bold text-[var(--foreground)]">빠른 안내</h2>
                <p className="mt-1.5 text-sm font-medium leading-relaxed text-[var(--foreground)] break-keep">
                  {clinic.address}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[var(--muted)] break-keep">
                  내원 전 위치·주차 정보와 전화 문의를 바로 확인하실 수 있습니다.
                </p>
              </div>
              <div className="grid gap-2">
                <Link
                  href="/map"
                  className="inline-flex items-center justify-between rounded-xl bg-[var(--color-primary)] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[var(--color-primary-dark)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]"
                >
                  <span className="inline-flex items-center gap-2">
                    <MapPin className="h-4 w-4" aria-hidden="true" />
                    오시는 길 · 주차 안내
                  </span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <a
                  href={clinic.phoneHref}
                  className="inline-flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-sm font-semibold text-[var(--foreground)] transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]"
                >
                  <span className="inline-flex items-center gap-2">
                    <Phone className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
                    대표전화 {clinic.phone}
                  </span>
                  <ArrowRight className="h-4 w-4 text-[var(--muted)]" aria-hidden="true" />
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

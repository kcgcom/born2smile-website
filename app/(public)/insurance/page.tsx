import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  FileCheck2,
  Info,
  MapPin,
  Phone,
  Users,
} from "lucide-react";
import { BASE_URL } from "@/lib/constants";
import { getSiteClinic } from "@/lib/site-config-supabase";
import { readInsuranceInsurers } from "@/lib/insurance-insurers";
import { EmergencyNoticeBanner } from "@/components/EmergencyNoticeBanner";
import { InsurerLookupCard } from "@/components/insurance/InsurerLookupCard";

export const revalidate = 3600;

export async function generateMetadata(): Promise<Metadata> {
  const clinic = await getSiteClinic();
  const title = `보험 청구 · 서류 안내 | ${clinic.name}`;
  const description = `${clinic.name} 치아보험 청구 및 제증명 서류 발급 안내입니다. 원내 구비 보험사 양식과 방문 시 확인 사항을 안내합니다.`;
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
      url: `${BASE_URL}/insurance`,
      images: [
        {
          url: "/images/og-waiting-room.jpg",
          width: 1200,
          height: 630,
          alt: `${clinic.name} 보험 서류 안내`,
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

const DOCUMENT_TYPES = [
  {
    icon: FileCheck2,
    badge: "치아보험",
    title: "치아보험(보철·보존) 청구",
    items: [
      "보험사 전용 치과치료확인서 양식 (위 목록에 없는 보험사는 사전 출력 권장)",
      "진료확인서 또는 진단서 (보험사 기준에 따름)",
      "치료 전·후 방사선 사진(X-ray) 사본 (요청 시)",
      "진료비 영수증 및 세부내역서",
    ],
    note: "보험사마다 요구 양식이 다르므로 청구 전 고객센터·앱 안내를 먼저 확인해 오시면 좋습니다.",
  },
  {
    icon: Info,
    badge: "제증명·연말정산",
    title: "학교·회사 제출 및 연말정산",
    items: [
      "진료확인서 / 통원확인서 (병가·공결 제출용)",
      "진료비 납입확인서 (연말정산 간소화에서도 조회 가능)",
      "진단서 또는 소견서 (원장님 진료 후 발급)",
    ],
    note: "제증명 서류 및 영상 사본은 의료법 기준에 따라 발급 수수료가 발생할 수 있습니다.",
  },
];

export default async function InsurancePage() {
  const [clinic, insurers] = await Promise.all([
    getSiteClinic(),
    readInsuranceInsurers(),
  ]);

  return (
    <>
      <section className="bg-gradient-to-b from-blue-50 to-white pt-22 pb-6 md:pt-28 md:pb-10">
        <div className="container-narrow px-4 md:px-6 lg:px-8">
          <EmergencyNoticeBanner />
          <div className="flex flex-col gap-2 md:items-center md:text-center">
            <p className="text-xs font-semibold tracking-widest text-[var(--color-gold-text)] uppercase md:text-sm">
              Insurance &amp; Documents
            </p>
            <h1 className="font-headline flex items-center gap-2 text-2xl font-bold leading-tight text-[var(--foreground)] break-keep md:justify-center md:text-4xl">
              <FileCheck2
                aria-hidden="true"
                className="h-6 w-6 shrink-0 text-[var(--color-primary)] md:h-8 md:w-8"
              />
              보험 청구 · 서류 발급 안내
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-[var(--muted)] break-keep md:text-base">
              치아보험 청구와 각종 제증명 서류 발급 시 필요한 안내 사항을 확인해 주세요.
            </p>
          </div>
        </div>
      </section>

      <section className="bg-[var(--surface)] px-4 pt-2 pb-16 md:px-6 md:pt-4 md:pb-24 lg:px-8">
        <div className="container-narrow space-y-6">
          <InsurerLookupCard insurers={insurers} />

          <div className="grid gap-4 md:grid-cols-2">
            {DOCUMENT_TYPES.map(({ icon: Icon, badge, title, items, note }) => (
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
                  <ul className="mt-3 space-y-1.5 text-sm text-[var(--foreground)]/85">
                    {items.map((item) => (
                      <li key={item} className="flex items-start gap-2 break-keep">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--color-primary)]" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <p className="mt-4 border-t border-[var(--border)] pt-3 text-xs leading-relaxed text-[var(--muted)] break-keep">
                  {note}
                </p>
              </div>
            ))}
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="flex flex-col justify-between rounded-2xl border border-[var(--border)] bg-[var(--background)] p-5">
              <div>
                <div className="flex items-center gap-2">
                  <Users className="h-5 w-5 text-[var(--color-primary)]" aria-hidden="true" />
                  <h2 className="text-base font-bold text-[var(--foreground)] break-keep">
                    방문 발급 시 본인 확인 서류 (의료법 기준)
                  </h2>
                </div>
                <div className="mt-3 rounded-xl bg-[var(--surface)] p-3.5">
                  <p className="text-sm font-bold text-[var(--foreground)]">환자 본인 방문 시</p>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--muted)] break-keep">
                    본인 신분증(주민등록증·운전면허증·여권·모바일 신분증) 지참
                  </p>
                </div>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-[var(--muted)] break-keep">
                가족·대리인 또는 미성년자 서류 발급은 대상별로 구비 서류가 다르므로 방문 전 전화로 먼저 확인해 주세요. 서류 종류에 따라 원장님 확인이 필요할 수 있어 미리 연락하시면 대기 시간을 줄일 수 있습니다.
              </p>
            </div>

            <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[var(--color-primary)]/20 bg-[var(--color-primary)]/[0.04] p-5">
              <div>
                <h2 className="text-base font-bold text-[var(--foreground)]">
                  방문 전 미리 연락해 주세요
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[var(--muted)] break-keep">
                  필요 서류와 수령 가능 시간을 먼저 안내받으시면 빠르게 수령하실 수 있습니다.
                </p>
              </div>
              <div className="grid gap-2">
                <a
                  href={clinic.phoneHref}
                  className="inline-flex items-center justify-between rounded-xl bg-[var(--color-primary)] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[var(--color-primary-dark)]"
                >
                  <span className="inline-flex items-center gap-2">
                    <Phone className="h-4 w-4" aria-hidden="true" />
                    서류 발급 문의 {clinic.phone}
                  </span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </a>
                <Link
                  href="/map"
                  className="inline-flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-sm font-semibold text-[var(--foreground)] transition-colors hover:bg-slate-50"
                >
                  <span className="inline-flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
                    오시는 길 · 주차 안내
                  </span>
                  <ArrowRight className="h-4 w-4 text-[var(--muted)]" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

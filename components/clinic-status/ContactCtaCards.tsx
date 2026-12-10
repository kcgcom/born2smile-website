"use client";

import { ArrowUpRight, ChevronRight, Info, Phone } from "lucide-react";
import { NAVER_BOOKING_URL } from "@/lib/constants";
import type { ResolvedSiteClinic } from "@/lib/site-config-supabase";
import { TrackedAnchor } from "@/components/analytics/TrackedAnchor";
import { NaverBookingIcon } from "@/components/ui/NaverBookingIcon";
import { useClinicStatus } from "./ClinicStatusProvider";

export function ContactCtaCards({
  clinic,
  pageType = "contact",
  ctaLocation = "contact_main",
  surface = "muted",
}: {
  clinic: Pick<ResolvedSiteClinic, "phone" | "phoneHref">;
  pageType?: "contact" | "about";
  ctaLocation?: string;
  surface?: "muted" | "white";
}) {
  const { status } = useClinicStatus();
  const visibleStatus = status && !status.hideBadge ? status : null;
  const isAfterHours = Boolean(visibleStatus && !visibleStatus.isPhoneLikelyAvailable);
  const hintBg = surface === "white" ? "bg-[var(--surface)]" : "bg-[var(--background)]";
  const bookingAfterHoursBg =
    surface === "white"
      ? "bg-[var(--surface)] hover:bg-[var(--color-primary)]/[0.04]"
      : "bg-[var(--color-primary)]/[0.03] hover:bg-[var(--color-primary)]/[0.06]";
  const phoneEvent = pageType === "contact" ? "contact_phone_click" : "cta_phone_click";

  const phoneSublabel = !visibleStatus
    ? "대표전화"
    : visibleStatus.status === "closing_soon"
      ? `대표전화 · ${visibleStatus.summary}`
      : visibleStatus.isPhoneLikelyAvailable
        ? "당일 진료·닫힌 시간대도 전화 예약 가능"
        : visibleStatus.status === "lunch"
          ? `현재 점심시간 · ${visibleStatus.summary}`
          : visibleStatus.nextOpenLabel
            ? `현재 ${visibleStatus.badgeLabel} · ${visibleStatus.nextOpenLabel}`
            : `현재 ${visibleStatus.badgeLabel} · 방문 전 전화 확인`;

  return (
    <div className="flex flex-col gap-2.5 md:gap-3">
      <p
        data-testid="contact-booking-phone-hint"
        className={`flex items-start gap-2 rounded-xl border border-[var(--border)] ${hintBg} px-3.5 py-2.5 text-sm leading-relaxed break-keep text-[var(--foreground)]/85`}
      >
        <Info
          size={15}
          aria-hidden="true"
          className="mt-1 shrink-0 text-[var(--color-primary)]"
        />
        <span>
          원하시는 시간이 닫혀 있거나 당일 진료가 필요하시면 전화로 예약을 도와드리겠습니다.
        </span>
      </p>

      <TrackedAnchor
        href={NAVER_BOOKING_URL}
        event="naver_booking_click"
        properties={{ cta_location: ctaLocation, page_type: pageType }}
        aria-label="네이버 예약"
        className={`group flex items-center gap-4 rounded-2xl border p-4 transition-[border-color,background-color,box-shadow] motion-reduce:transition-none md:p-5 ${
          isAfterHours
            ? `border-[var(--color-primary)]/50 ${bookingAfterHoursBg} shadow-sm ring-1 ring-[var(--color-primary)]/15 hover:border-[var(--color-primary)]`
            : "border-[var(--border)] bg-[var(--surface)] shadow-xs hover:border-[var(--color-primary)]/50 hover:bg-[var(--color-primary)]/[0.02] hover:shadow-sm"
        }`}
      >
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#03C75A] text-white shadow-2xs md:h-14 md:w-14">
          <NaverBookingIcon size={22} variant="inverted" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5 text-[13px] font-medium text-[var(--muted)] md:gap-2 md:text-sm">
            <span>24시간 온라인 간편 예약</span>
            {isAfterHours && (
              <span
                data-testid="contact-booking-priority-badge"
                className="rounded-md bg-[var(--color-primary)]/10 px-1.5 py-0.5 text-[11px] font-semibold text-[var(--color-primary-dark)]"
              >
                지금 예약 가능
              </span>
            )}
          </div>
          <div className="mt-0.5 text-xl font-bold tracking-tight text-[var(--foreground)] transition-colors group-hover:text-[var(--color-primary)] motion-reduce:transition-none md:text-2xl">
            네이버 예약
          </div>
        </div>
        <ArrowUpRight
          size={20}
          aria-hidden="true"
          className="shrink-0 text-[var(--muted-light)] transition-[color,transform] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--color-primary)] motion-reduce:transition-none"
        />
      </TrackedAnchor>

      <TrackedAnchor
        href={clinic.phoneHref}
        event={phoneEvent}
        properties={{ cta_location: ctaLocation, page_type: pageType }}
        aria-label={`대표전화 ${clinic.phone}`}
        className="group flex items-center gap-4 rounded-2xl bg-[var(--color-primary)] p-4 text-white shadow-xs transition-colors hover:bg-[var(--color-primary-dark)] motion-reduce:transition-none md:p-5"
      >
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/18 md:h-14 md:w-14">
          <Phone className="h-6 w-6 md:h-7 md:w-7" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <div
            data-testid="contact-phone-status-hint"
            className="text-[13px] text-blue-50 break-keep md:text-sm"
          >
            {phoneSublabel}
          </div>
          <div className="mt-0.5 text-xl font-bold tracking-tight tabular-nums md:text-2xl">
            {clinic.phone}
          </div>
        </div>
        <ChevronRight
          size={20}
          aria-hidden="true"
          className="shrink-0 text-white/75 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
        />
      </TrackedAnchor>
    </div>
  );
}

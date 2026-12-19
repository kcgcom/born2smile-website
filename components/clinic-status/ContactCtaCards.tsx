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
  className = "",
  actionCardClassName = "",
}: {
  clinic: Pick<ResolvedSiteClinic, "phone" | "phoneHref">;
  pageType?: "contact" | "about";
  ctaLocation?: string;
  surface?: "muted" | "white";
  className?: string;
  actionCardClassName?: string;
}) {
  const { status } = useClinicStatus();
  const visibleStatus = status && !status.hideBadge ? status : null;
  const isAfterHours = Boolean(visibleStatus && !visibleStatus.isPhoneLikelyAvailable);
  const phoneEvent = pageType === "contact" ? "contact_phone_click" : "cta_phone_click";

  const compactNextOpen = visibleStatus?.nextOpenLabel?.replace(/^오늘\s+/, "");
  const phoneSublabel = !visibleStatus
    ? "대표전화"
    : visibleStatus.status === "closing_soon"
      ? visibleStatus.summary
      : visibleStatus.isPhoneLikelyAvailable
        ? "당일·전화 예약 가능"
        : visibleStatus.status === "lunch"
          ? `점심시간 · ${visibleStatus.summary}`
          : compactNextOpen
            ? `${visibleStatus.badgeLabel} · ${compactNextOpen}`
            : `${visibleStatus.badgeLabel} · 방문 전 전화 확인`;

  return (
    <div className={`flex flex-col gap-2.5 md:gap-3 ${className}`}>
      <p
        data-testid="contact-booking-phone-hint"
        className="flex items-start gap-2.5 rounded-xl border border-[var(--color-gold)]/35 border-l-4 border-l-[var(--color-gold)] bg-[var(--color-gold-bg)]/85 px-4 py-3 text-sm leading-relaxed font-medium break-keep text-[var(--foreground)] shadow-2xs md:text-[15px]"
      >
        <span
          aria-hidden="true"
          className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--color-gold)]/18 text-[var(--color-gold-text)]"
        >
          <Info size={14} />
        </span>
        <span>
          원하시는 시간이 닫혀 있거나 당일 진료가 필요하시면{" "}
          <strong className="font-semibold text-[var(--color-gold-text)]">
            전화로 예약을 도와드리겠습니다.
          </strong>
        </span>
      </p>

      <TrackedAnchor
        href={NAVER_BOOKING_URL}
        event="naver_booking_click"
        properties={{ cta_location: ctaLocation, page_type: pageType }}
        aria-label="네이버 예약"
        className={`group flex items-center gap-3 rounded-2xl border p-3.5 transition-[border-color,background-color,box-shadow] motion-reduce:transition-none sm:gap-4 sm:p-4 md:p-5 ${actionCardClassName} ${
          isAfterHours
            ? "border-[#03C75A]/55 bg-[#F2FBF5] shadow-sm ring-1 ring-[#03C75A]/15 hover:border-[#03C75A] hover:bg-[#E9F7EE]"
            : "border-[#03C75A]/30 bg-[#F7FCF9] shadow-xs hover:border-[#03C75A]/55 hover:bg-[#EFF9F3] hover:shadow-sm"
        }`}
      >
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#03C75A] text-white transition-colors group-hover:bg-[#029E48] motion-reduce:transition-none sm:h-12 sm:w-12 md:h-14 md:w-14">
          <NaverBookingIcon size={20} variant="inverted" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-[var(--muted)] sm:text-[13px] md:gap-2 md:text-sm">
            <span>24시간 온라인 간편 예약</span>
            {isAfterHours && (
              <span
                data-testid="contact-booking-priority-badge"
                className="rounded-md bg-[#03C75A]/14 px-1.5 py-0.5 text-[11px] font-semibold text-[#027A38]"
              >
                지금 예약 가능
              </span>
            )}
          </div>
          <div className="mt-0.5 text-lg font-bold tracking-tight text-[var(--foreground)] transition-colors group-hover:text-[#027A38] motion-reduce:transition-none sm:text-xl md:text-2xl">
            네이버 예약
          </div>
        </div>
        <ArrowUpRight
          size={20}
          aria-hidden="true"
          className="shrink-0 text-[#029E48]/70 transition-[color,transform] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#027A38] motion-reduce:transition-none"
        />
      </TrackedAnchor>

      <TrackedAnchor
        href={clinic.phoneHref}
        event={phoneEvent}
        properties={{ cta_location: ctaLocation, page_type: pageType }}
        aria-label={`대표전화 ${clinic.phone}`}
        className={`group flex items-center gap-3 rounded-2xl border border-[var(--color-primary)]/25 bg-[var(--color-primary)]/[0.04] p-3.5 shadow-xs transition-[border-color,background-color,box-shadow] hover:border-[var(--color-primary)]/50 hover:bg-[var(--color-primary)]/[0.08] hover:shadow-sm motion-reduce:transition-none sm:gap-4 sm:p-4 md:p-5 ${actionCardClassName}`}
      >
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--color-primary)] text-white transition-colors group-hover:bg-[var(--color-primary-dark)] motion-reduce:transition-none sm:h-12 sm:w-12 md:h-14 md:w-14">
          <Phone className="h-5 w-5 md:h-6 md:w-6" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <div
            data-testid="contact-phone-status-hint"
            className="text-xs leading-snug font-medium text-[var(--muted)] break-keep sm:text-[13px] md:text-sm"
          >
            {phoneSublabel}
          </div>
          <div className="mt-0.5 whitespace-nowrap text-lg font-bold tracking-tight tabular-nums text-[var(--foreground)] transition-colors group-hover:text-[var(--color-primary-dark)] motion-reduce:transition-none sm:text-xl md:text-2xl">
            {clinic.phone}
          </div>
        </div>
        <ChevronRight
          size={20}
          aria-hidden="true"
          className="shrink-0 text-[var(--color-primary)]/65 transition-[color,transform] group-hover:translate-x-0.5 group-hover:text-[var(--color-primary)] motion-reduce:transition-none"
        />
      </TrackedAnchor>
    </div>
  );
}

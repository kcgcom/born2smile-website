"use client";

import { ChevronRight, Phone } from "lucide-react";
import { NAVER_BOOKING_URL } from "@/lib/constants";
import type { ResolvedSiteClinic } from "@/lib/site-config-supabase";
import { TrackedAnchor } from "@/components/analytics/TrackedAnchor";
import { NaverBookingIcon } from "@/components/ui/NaverBookingIcon";
import { useClinicStatus } from "./ClinicStatusProvider";

export function ContactCtaCards({
  clinic,
}: {
  clinic: Pick<ResolvedSiteClinic, "phone" | "phoneHref">;
}) {
  const { status } = useClinicStatus();
  const visibleStatus = status && !status.hideBadge ? status : null;
  const isAfterHours = Boolean(visibleStatus && !visibleStatus.isPhoneLikelyAvailable);

  const phoneSublabel = !visibleStatus
    ? "대표전화"
    : visibleStatus.status === "closing_soon"
      ? `대표전화 · ${visibleStatus.summary}`
      : visibleStatus.isPhoneLikelyAvailable
        ? "대표전화 · 당일 진료·마감 시간대 전화 문의 가능"
        : visibleStatus.status === "lunch"
          ? `현재 점심시간 · ${visibleStatus.summary}`
          : visibleStatus.nextOpenLabel
            ? `현재 ${visibleStatus.badgeLabel} · ${visibleStatus.nextOpenLabel}`
            : `현재 ${visibleStatus.badgeLabel} · 방문 전 전화 확인`;

  return (
    <>
      <TrackedAnchor
        href={NAVER_BOOKING_URL}
        event="naver_booking_click"
        properties={{ cta_location: "contact_main", page_type: "contact" }}
        aria-label="네이버 예약"
        className={`naver-booking-button group flex items-center gap-4 rounded-2xl p-4 shadow-xs md:p-6 ${
          isAfterHours ? "ring-2 ring-[var(--color-primary)]/20" : ""
        }`}
      >
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary/5 md:h-14 md:w-14">
          <NaverBookingIcon size={24} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-[var(--muted)] md:gap-2 md:text-sm">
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
          <div className="text-xl font-bold text-[var(--color-primary)] md:text-2xl">
            네이버 예약
          </div>
          <p
            data-testid="contact-booking-phone-hint"
            className="mt-1 text-xs leading-relaxed break-keep text-[var(--muted)]"
          >
            당일 진료 · 원하시는 시간이 보이지 않으면 전화로 문의해 주세요
          </p>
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
          <div
            data-testid="contact-phone-status-hint"
            className="text-xs text-blue-50 break-keep md:text-sm"
          >
            {phoneSublabel}
          </div>
          <div className="text-xl font-bold tabular-nums md:text-2xl">{clinic.phone}</div>
        </div>
        <ChevronRight
          size={20}
          aria-hidden="true"
          className="shrink-0 text-white/75 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
        />
      </TrackedAnchor>
    </>
  );
}

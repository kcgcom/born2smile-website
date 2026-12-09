"use client";

import { ArrowUpRight, ChevronRight, Info, Phone } from "lucide-react";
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
      : visibleStatus.reason === "before_open" && visibleStatus.isPhoneLikelyAvailable
        ? `대표전화 · 지금 전화 예약 가능 (${visibleStatus.summary})`
        : visibleStatus.isPhoneLikelyAvailable
          ? "당일 진료·닫힌 시간대도 전화 예약 가능"
          : visibleStatus.reason === "before_open"
            ? `현재 진료 전 · 오전 9시부터 전화 연결 (${visibleStatus.summary})`
            : visibleStatus.status === "lunch"
              ? `현재 점심시간 · ${visibleStatus.summary}`
              : visibleStatus.nextOpenLabel
                ? `현재 ${visibleStatus.badgeLabel} · ${visibleStatus.nextOpenLabel}`
                : `현재 ${visibleStatus.badgeLabel} · 방문 전 전화 확인`;

  return (
    <>
      <div className="flex flex-col gap-2">
        <TrackedAnchor
          href={NAVER_BOOKING_URL}
          event="naver_booking_click"
          properties={{ cta_location: "contact_main", page_type: "contact" }}
          aria-label="네이버 예약"
          className={`group flex items-center gap-4 rounded-2xl border p-4 transition-[border-color,background-color,box-shadow] motion-reduce:transition-none md:p-5 ${
            isAfterHours
              ? "border-[var(--color-primary)]/50 bg-[var(--color-primary)]/[0.03] shadow-sm ring-1 ring-[var(--color-primary)]/15 hover:border-[var(--color-primary)] hover:bg-[var(--color-primary)]/[0.06]"
              : "border-[var(--border)] bg-[var(--surface)] shadow-xs hover:border-[var(--color-primary)]/50 hover:bg-[var(--color-primary)]/[0.02] hover:shadow-sm"
          }`}
        >
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#03C75A] text-white shadow-2xs md:h-14 md:w-14">
            <NaverBookingIcon size={22} variant="inverted" />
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

        <p
          data-testid="contact-booking-phone-hint"
          className="flex items-start gap-2 rounded-xl border border-[var(--border)]/70 bg-[var(--background)] px-3.5 py-2.5 text-xs leading-relaxed break-keep text-[var(--muted)]"
        >
          <Info
            size={14}
            aria-hidden="true"
            className="mt-0.5 shrink-0 text-[var(--color-primary)]"
          />
          <span>
            원하시는 시간이 닫혀 있거나 당일 진료가 필요하실 경우 아래 전화로 연락 주시면 예약을 도와드리겠습니다.
          </span>
        </p>
      </div>

      <TrackedAnchor
        href={clinic.phoneHref}
        event="contact_phone_click"
        properties={{ cta_location: "contact_main", page_type: "contact" }}
        aria-label={`대표전화 ${clinic.phone}`}
        className="group flex items-center gap-4 rounded-2xl bg-[var(--color-primary)] p-4 text-white shadow-xs transition-colors hover:bg-[var(--color-primary-dark)] motion-reduce:transition-none md:p-5"
      >
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/18 md:h-14 md:w-14">
          <Phone className="h-6 w-6 md:h-7 md:w-7" aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <div
            data-testid="contact-phone-status-hint"
            className="text-xs text-blue-50 break-keep md:text-sm"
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
    </>
  );
}

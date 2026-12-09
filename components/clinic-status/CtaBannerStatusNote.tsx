"use client";

import { NAVER_BOOKING_URL } from "@/lib/constants";
import { TrackedAnchor } from "@/components/analytics/TrackedAnchor";
import { useClinicStatus } from "./ClinicStatusProvider";
import { getStatusTone } from "./ClinicStatusBadge";

export function CtaBannerStatusNote({
  pageType,
  slug,
}: {
  pageType?: string;
  slug?: string;
}) {
  const { status } = useClinicStatus();

  if (!status || status.hideBadge) {
    return <div className="mt-5 min-h-6" aria-hidden="true" />;
  }

  const tone = getStatusTone(status);

  return (
    <div
      data-testid="cta-banner-clinic-status"
      className="mt-5 flex min-h-6 flex-col items-center justify-center gap-y-1 text-sm text-blue-50/95 sm:flex-row sm:flex-wrap sm:gap-x-2"
    >
      <span className="inline-flex items-center gap-1.5 font-semibold text-white">
        <span
          className={`inline-block h-2 w-2 shrink-0 rounded-full ${tone.onPrimaryDot}`}
          aria-hidden="true"
        />
        <span>{status.badgeLabel}</span>
      </span>
      <span aria-hidden="true" className="hidden text-white/50 sm:inline">·</span>
      <span className="break-keep">
        {status.isPhoneLikelyAvailable
          ? `당일 진료·상담 전화 가능합니다 (${status.summary})`
          : status.reason === "before_open"
            ? `${status.summary} · 전화는 오전 9시부터, 네이버 예약은 24시간 가능합니다`
            : `${status.summary} · 네이버 예약은 24시간 가능합니다`}
      </span>
      {!status.isPhoneLikelyAvailable && (
        <TrackedAnchor
          href={NAVER_BOOKING_URL}
          event="naver_booking_click"
          properties={{ cta_location: "cta_banner_status", page_type: pageType, slug }}
          className="inline-flex min-h-11 items-center font-semibold text-white underline underline-offset-4 hover:text-blue-100 sm:min-h-0"
        >
          네이버 예약 바로가기
        </TrackedAnchor>
      )}
    </div>
  );
}

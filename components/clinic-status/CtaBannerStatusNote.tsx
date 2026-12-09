"use client";

import { NAVER_BOOKING_URL } from "@/lib/constants";
import { TrackedAnchor } from "@/components/analytics/TrackedAnchor";
import { useClinicStatus } from "./ClinicStatusProvider";
import { getStatusDotClass } from "./ClinicStatusBadge";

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

  const dotClass = getStatusDotClass(status);

  return (
    <div
      data-testid="cta-banner-clinic-status"
      className="mt-5 flex min-h-6 flex-wrap items-center justify-center gap-x-2 gap-y-1 text-sm text-blue-50/95"
    >
      <span className="inline-flex items-center gap-1.5 font-medium">
        <span className={`inline-block h-2 w-2 rounded-full ${dotClass}`} aria-hidden="true" />
        <span>{status.badgeLabel}</span>
      </span>
      <span aria-hidden="true" className="text-white/50">·</span>
      <span className="break-keep">
        {status.isPhoneLikelyAvailable
          ? `지금 전화 상담 가능합니다 (${status.summary})`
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

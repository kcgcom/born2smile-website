import { Car, ExternalLink } from "lucide-react";
import { CLINIC_PARKING, CLINIC_PARKING_OVERFLOW, splitClinicLandmarks } from "@/lib/constants";
import type { ResolvedSiteClinic, SiteLinks } from "@/lib/site-config-supabase";
import { TrackedAnchor } from "@/components/analytics/TrackedAnchor";
import { KakaoMap } from "@/components/ui/KakaoMap";

type ClinicDirectionsPageType = "contact" | "about" | "map";

interface ClinicLocationCardProps {
  clinic: Pick<ResolvedSiteClinic, "name" | "address" | "landmarks">;
  links: Pick<SiteLinks, "naverMap" | "kakaoMap">;
  pageType: ClinicDirectionsPageType;
  ctaLocation: string;
  surface?: "muted" | "white";
  className?: string;
}

/** 병원명, 주소, 랜드마크, 주차 안내와 지도 앱 링크를 묶어 표시하는 위치 카드. */
export function ClinicLocationCard({
  clinic,
  links,
  pageType,
  ctaLocation,
  surface = "muted",
  className = "",
}: ClinicLocationCardProps) {
  const landmarkLines = splitClinicLandmarks(clinic.landmarks);
  const cardBg = surface === "white" ? "bg-[var(--surface)]" : "bg-[var(--background)]";
  const buttonBg = surface === "white" ? "bg-[var(--background)]" : "bg-[var(--surface)]";
  const naverMapEvent = pageType === "about" ? "about_naver_map_click" : "contact_naver_map_click";
  const kakaoMapEvent = pageType === "about" ? "about_kakao_map_click" : "contact_kakao_map_click";

  return (
    <div className={`rounded-2xl border border-[var(--border)] ${cardBg} p-5 md:p-6 ${className}`}>
      <p className="text-base font-bold text-[var(--foreground)] md:text-lg">{clinic.name}</p>
      <p className="mt-1 text-[15px] text-[var(--foreground)]/85 md:text-base">{clinic.address}</p>
      {landmarkLines.length > 0 && (
        <p className="mt-1.5 text-[13px] leading-relaxed break-keep text-[var(--muted)] md:text-sm">
          {landmarkLines.map((line, index) => (
            <span key={`${line}-${index}`} className="block">
              {line}
            </span>
          ))}
        </p>
      )}
      <div className="mt-2 flex items-start gap-1.5 text-[13px] leading-relaxed break-keep md:text-sm">
        <Car size={15} aria-hidden="true" className="mt-1 shrink-0 text-[var(--color-primary)]" />
        <div className="min-w-0">
          <p className="font-medium text-[var(--foreground)]/90">{CLINIC_PARKING}</p>
          <p className="text-xs text-[var(--muted)] md:text-[13px]">{CLINIC_PARKING_OVERFLOW}</p>
        </div>
      </div>
      {(links.naverMap || links.kakaoMap) && (
        <div className="mt-4 flex flex-wrap gap-2 border-t border-[var(--border)] pt-3.5">
          {links.naverMap && (
            <TrackedAnchor
              href={links.naverMap}
              event={naverMapEvent}
              properties={{ cta_location: ctaLocation, page_type: pageType }}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] ${buttonBg} px-3.5 py-2 text-sm font-semibold text-[var(--foreground)] transition-colors hover:border-[var(--color-primary)]/40 hover:text-[var(--color-primary)] motion-reduce:transition-none`}
            >
              네이버 지도
              <span className="sr-only"> (새 창)</span>
              <ExternalLink size={14} aria-hidden="true" className="text-[var(--muted)]" />
            </TrackedAnchor>
          )}
          {links.kakaoMap && (
            <TrackedAnchor
              href={links.kakaoMap}
              event={kakaoMapEvent}
              properties={{ cta_location: ctaLocation, page_type: pageType }}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--border)] ${buttonBg} px-3.5 py-2 text-sm font-semibold text-[var(--foreground)] transition-colors hover:border-[var(--color-primary)]/40 hover:text-[var(--color-primary)] motion-reduce:transition-none`}
            >
              카카오맵
              <span className="sr-only"> (새 창)</span>
              <ExternalLink size={14} aria-hidden="true" className="text-[var(--muted)]" />
            </TrackedAnchor>
          )}
        </div>
      )}
    </div>
  );
}

export function ClinicDirections({
  clinic,
  links,
  pageType,
  ctaLocation,
  surface = "muted",
  className = "",
  detailsClassName = "",
  mapClassName = "aspect-[4/3] md:flex-none",
}: {
  clinic: Pick<ResolvedSiteClinic, "name" | "address" | "landmarks">;
  links: Pick<SiteLinks, "naverMap" | "kakaoMap">;
  pageType: ClinicDirectionsPageType;
  ctaLocation: string;
  surface?: "muted" | "white";
  className?: string;
  detailsClassName?: string;
  mapClassName?: string;
}) {
  return (
    <div className={`flex flex-col gap-6 ${className}`}>
      <KakaoMap
        className={mapClassName}
        zoomLevel={4}
        markerOffsetX={0.01}
        mobileMarkerOffsetX={0}
        markerOffsetY={0.08}
        mobileMarkerOffsetY={-0.11}
        labelPlacement="right"
        clinicName={clinic.name}
        clinicAddress={clinic.address}
      />
      <ClinicLocationCard
        clinic={clinic}
        links={links}
        pageType={pageType}
        ctaLocation={ctaLocation}
        surface={surface}
        className={detailsClassName}
      />
    </div>
  );
}

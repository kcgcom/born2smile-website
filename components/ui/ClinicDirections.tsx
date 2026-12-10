import { ExternalLink } from "lucide-react";
import { splitClinicLandmarks } from "@/lib/constants";
import type { ResolvedSiteClinic, SiteLinks } from "@/lib/site-config-supabase";
import { TrackedAnchor } from "@/components/analytics/TrackedAnchor";
import { KakaoMap } from "@/components/ui/KakaoMap";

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
  pageType: "contact" | "about";
  ctaLocation: string;
  surface?: "muted" | "white";
  className?: string;
  detailsClassName?: string;
  mapClassName?: string;
}) {
  const landmarkLines = splitClinicLandmarks(clinic.landmarks);
  const cardBg = surface === "white" ? "bg-[var(--surface)]" : "bg-[var(--background)]";
  const buttonBg = surface === "white" ? "bg-[var(--background)]" : "bg-[var(--surface)]";
  const naverMapEvent = pageType === "contact" ? "contact_naver_map_click" : "about_naver_map_click";
  const kakaoMapEvent = pageType === "contact" ? "contact_kakao_map_click" : "about_kakao_map_click";

  return (
    <div className={`flex flex-col gap-6 ${className}`}>
      <KakaoMap
        className={mapClassName}
        zoomLevel={4}
        markerOffsetX={0.01}
        mobileMarkerOffsetX={0}
        markerOffsetY={0.08}
        mobileMarkerOffsetY={-0.11}
        showZoomControl
        labelPlacement="right"
        clinicName={clinic.name}
        clinicAddress={clinic.address}
      />
      <div className={`rounded-2xl border border-[var(--border)] ${cardBg} p-5 md:p-6 ${detailsClassName}`}>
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
    </div>
  );
}

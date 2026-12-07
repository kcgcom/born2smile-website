import Link from "next/link";
import { Instagram, MessageCircle, BookOpen, MapPin, Star, ExternalLink, Clock, Phone, CalendarCheck } from "lucide-react";
import { GOOGLE_REVIEW, NAVER_BOOKING_URL, NAVER_REVIEW } from "@/lib/constants";
import { TrackedAnchor } from "@/components/analytics/TrackedAnchor";
import { FooterLayout } from "@/components/layout/FooterLayout";
import type { ResolvedSiteClinic, PublicSiteHours, SiteLinks } from "@/lib/site-config-supabase";

export function Footer({ clinic, hours, links }: {
  clinic: ResolvedSiteClinic; hours: PublicSiteHours; links: SiteLinks;
}) {
  const footerClinicName = clinic.name === "서울본치과" ? "서울본치과의원" : clinic.name;

  return (
    <FooterLayout>
      <div className="px-4 md:px-6">
        <div className="mx-auto max-w-7xl pt-12 pb-[calc(7rem+env(safe-area-inset-bottom,0px))] group-data-[compact-mobile]/footer:max-md:pt-6 group-data-[compact-mobile]/footer:max-md:pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] md:pb-12">
        {/* 병원명 + 진료예약 · 전화번호 */}
        <div className="mb-8 flex flex-col items-center gap-4 group-data-[compact-mobile]/footer:max-md:hidden sm:flex-row sm:justify-between">
          <span className="text-xl font-bold text-white">{footerClinicName}</span>
          <div className="grid w-full max-w-sm grid-cols-2 gap-2.5 sm:inline-grid sm:w-auto sm:max-w-none sm:grid-flow-col sm:auto-cols-fr sm:gap-3">
            <TrackedAnchor
              href={NAVER_BOOKING_URL}
              event="naver_booking_click"
              properties={{ cta_location: "footer_booking", page_type: "global" }}
              className="inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-gray-700 bg-gray-800/70 px-3 py-2 text-sm font-medium text-gray-100 transition-colors hover:border-gray-600 hover:bg-gray-800 hover:text-white motion-reduce:transition-none sm:px-5 sm:text-base"
              aria-label="네이버 진료예약"
            >
              <CalendarCheck size={17} aria-hidden="true" className="shrink-0 text-[var(--color-gold-light)]" />
              네이버 예약
            </TrackedAnchor>
            <TrackedAnchor
              href={clinic.phoneHref}
              event="footer_phone_click"
              properties={{ cta_location: "footer_phone", page_type: "global" }}
              className="inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-full border border-gray-700 bg-gray-800/70 px-3 py-2 text-sm font-medium tabular-nums text-gray-100 transition-colors hover:border-gray-600 hover:bg-gray-800 hover:text-white motion-reduce:transition-none sm:px-5 sm:text-base"
              aria-label={`전화 상담 ${clinic.phone}`}
            >
              <Phone size={17} aria-hidden="true" className="shrink-0 text-[var(--color-gold-light)]" />
              {clinic.phone}
            </TrackedAnchor>
          </div>
        </div>

        <div className="grid gap-8 group-data-[compact-mobile]/footer:max-md:hidden sm:grid-cols-2 md:grid-cols-3 md:[&:not(:has(>[data-footer-reviews]))]:grid-cols-2">
          {/* 오시는 길 */}
          <div>
            <h3 className="mb-4 flex items-center gap-2 text-xl md:text-lg font-bold text-white">
              <MapPin size={18} className="text-[var(--color-gold-light)]" />
              오시는 길
            </h3>
            <ul className="space-y-2 text-lg md:text-base">
              <li>
                {links.naverMap ? (
                  <TrackedAnchor
                    href={links.naverMap}
                    event="footer_naver_map_click"
                    properties={{ cta_location: "footer_address", page_type: "global" }}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center text-white hover:underline"
                  >
                    {clinic.address}
                    <span className="sr-only"> (새 창)</span>
                  </TrackedAnchor>
                ) : (
                  <span>{clinic.address}</span>
                )}
              </li>
              <li className="text-gray-400 text-base md:text-sm">한강센트럴자이 아파트 101동 대각선</li>
              <li className="text-gray-400 text-base md:text-sm">커피빈(김포장기DT점) 맞은편</li>
              {links.naverMap && (
                <li className="pt-1">
                  <TrackedAnchor
                    href={links.naverMap}
                    event="footer_naver_map_click"
                    properties={{ cta_location: "footer_naver_map", page_type: "global" }}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center gap-1.5 text-[var(--color-gold-light)] hover:underline"
                  >
                    <MapPin size={14} className="shrink-0" />
                    네이버 지도에서 보기
                    <span className="sr-only"> (새 창)</span>
                    <ExternalLink size={12} className="shrink-0" />
                  </TrackedAnchor>
                </li>
              )}
              {links.kakaoMap && (
                <li>
                  <TrackedAnchor
                    href={links.kakaoMap}
                    event="footer_kakao_map_click"
                    properties={{ cta_location: "footer_kakao_map", page_type: "global" }}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center gap-1.5 text-[var(--color-gold-light)] hover:underline"
                  >
                    <MapPin size={14} className="shrink-0" />
                    카카오맵에서 보기
                    <span className="sr-only"> (새 창)</span>
                    <ExternalLink size={12} className="shrink-0" />
                  </TrackedAnchor>
                </li>
              )}
            </ul>
          </div>

          {/* 진료시간 */}
          <div>
            <h3 className="mb-4 flex items-center gap-2 text-xl md:text-lg font-bold text-white">
              <Clock size={18} className="text-[var(--color-gold-light)]" />
              진료시간
            </h3>
            <ul className="space-y-1.5 text-lg md:max-w-80 md:text-base">
              {hours.schedule.map((item) => (
                <li key={item.day} className="flex justify-between">
                  <span>
                    {item.day}
                    {"note" in item && item.note && (
                      <span className="ml-1 text-[var(--color-gold-light)]">
                        ({item.note})
                      </span>
                    )}
                  </span>
                  <span className={`tabular-nums ${item.open ? "text-white" : "text-gray-400"}`}>
                    {item.time}
                  </span>
                </li>
              ))}
              <li className="mt-2 border-t border-gray-700 pt-2 tabular-nums text-gray-400">
                점심시간 {hours.lunchTime}
                {hours.closedDays ? ` · ${hours.closedDays}` : ""}
              </li>
              {hours.notice && (
                <li className="text-gray-400">{hours.notice}</li>
              )}
              {hours.needsVisitConfirmation && (
                <li className="text-sm font-medium text-white">
                  최근 휴진·시간 변경이 반영되지 않았을 수 있습니다. 방문 전 전화로 확인해 주세요.
                </li>
              )}
              {hours.exceptions.length > 0 && (
                <li className="border-t border-gray-700 pt-2 text-gray-400">
                  <div className="mb-1 text-white">임시 휴진 · 변경 진료</div>
                  <ul className="space-y-1 text-sm">
                    {hours.exceptions.map((exception, index) => (
                      <li key={`${exception.date}-${index}`}>
                        <span className="tabular-nums text-white">{exception.date}</span>
                        <span className="ml-2 tabular-nums">
                          {exception.time || (exception.open ? "변경 진료 (전화 문의)" : "휴진")}
                        </span>
                        {exception.note ? <span className="ml-1 text-[var(--color-gold-light)]">({exception.note})</span> : null}
                      </li>
                    ))}
                  </ul>
                </li>
              )}
            </ul>
          </div>

          {/* 리뷰 남기기 */}
          {(GOOGLE_REVIEW.writeReviewUrl || NAVER_REVIEW.writeReviewUrl) && (
            <div data-footer-reviews>
              <h3 className="mb-2 flex items-center gap-2 text-xl md:text-lg font-bold text-white">
                <Star size={18} className="text-[var(--color-gold-light)]" />
                리뷰 남기기
              </h3>
              <p className="mb-3 text-base md:text-sm leading-relaxed text-gray-400">
                소중한 후기가 다른 분들에게 큰 도움이 됩니다.
              </p>
              <div className="space-y-3">
                {GOOGLE_REVIEW.writeReviewUrl && (
                  <TrackedAnchor
                    href={GOOGLE_REVIEW.writeReviewUrl}
                    event="footer_google_review_click"
                    properties={{ cta_location: "footer_google_review", page_type: "global" }}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-3 rounded-xl bg-gray-800 p-4 transition-colors hover:bg-gray-700"
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--color-gold-bg)]">
                      <Star size={18} className="fill-[var(--color-gold)] text-[var(--color-gold)]" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-base md:text-sm text-gray-400">치료 후기</div>
                      <div className="text-lg md:text-base font-medium text-white">Google 리뷰 남기기 <span className="sr-only">(새 창)</span></div>
                    </div>
                    <ExternalLink size={14} className="shrink-0 text-gray-500" />
                  </TrackedAnchor>
                )}
                {NAVER_REVIEW.writeReviewUrl && (
                  <TrackedAnchor
                    href={NAVER_REVIEW.writeReviewUrl}
                    event="footer_naver_review_click"
                    properties={{ cta_location: "footer_naver_review", page_type: "global" }}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-3 rounded-xl bg-gray-800 p-4 transition-colors hover:bg-gray-700"
                  >
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#E8F5E9]">
                      <Star size={18} className="fill-[#03C75A] text-[#03C75A]" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-base md:text-sm text-gray-400">치료 후기</div>
                      <div className="text-lg md:text-base font-medium text-white">Naver 리뷰 남기기 <span className="sr-only">(새 창)</span></div>
                    </div>
                    <ExternalLink size={14} className="shrink-0 text-gray-500" />
                  </TrackedAnchor>
                )}
              </div>
            </div>
          )}
        </div>

        {/* SNS 링크 */}
        {(links.kakaoChannel || links.instagram || links.naverBlog) && (
          <div className="mt-8 flex items-center justify-center gap-4 group-data-[compact-mobile]/footer:max-md:hidden">
            {links.kakaoChannel && (
              <TrackedAnchor
                href={links.kakaoChannel}
                event="footer_kakao_channel_click"
                properties={{ cta_location: "footer_kakao_channel", page_type: "global" }}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="카카오톡 채널 (새 창)"
                className="flex h-11 w-11 items-center justify-center rounded-full bg-gray-800 text-gray-400 transition-colors hover:bg-[#FEE500] hover:text-gray-900"
              >
                <MessageCircle size={18} />
              </TrackedAnchor>
            )}
            {links.instagram && (
              <a
                href={links.instagram}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="인스타그램 (새 창)"
                className="flex h-11 w-11 items-center justify-center rounded-full bg-gray-800 text-gray-400 transition-colors hover:bg-gradient-to-tr hover:from-[#f9ce34] hover:via-[#ee2a7b] hover:to-[#6228d7] hover:text-white"
              >
                <Instagram size={18} />
              </a>
            )}
            {links.naverBlog && (
              <a
                href={links.naverBlog}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="네이버 블로그 (새 창)"
                className="flex h-11 w-11 items-center justify-center rounded-full bg-gray-800 text-gray-400 transition-colors hover:bg-[#03C75A] hover:text-white"
              >
                <BookOpen size={18} />
              </a>
            )}
            {links.naverMap && (
              <TrackedAnchor
                href={links.naverMap}
                event="footer_naver_map_click"
                properties={{ cta_location: "footer_naver_map_icon", page_type: "global" }}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="네이버 지도 (새 창)"
                className="flex h-11 w-11 items-center justify-center rounded-full bg-gray-800 text-gray-400 transition-colors hover:bg-[#03C75A] hover:text-white"
              >
                <MapPin size={18} />
              </TrackedAnchor>
            )}
          </div>
        )}

        {/* 하단 카피라이트 */}
        <div className="mt-10 border-t border-gray-700 pt-6 text-center text-sm text-gray-400 group-data-[compact-mobile]/footer:max-md:mt-0 group-data-[compact-mobile]/footer:max-md:border-t-0 group-data-[compact-mobile]/footer:max-md:pt-0">
          <p>
            대표 {clinic.representative} · 사업자등록번호 {clinic.businessNumber}
          </p>
          <p className="mt-1 max-md:flex max-md:flex-col max-md:items-center">
            &copy; 2017–{new Date().getFullYear()} {footerClinicName}. All rights reserved.
            <span aria-hidden="true" className="max-md:hidden">{" · "}</span>
            <Link
              href="/privacy"
              className="inline-flex min-h-11 items-center underline underline-offset-2 hover:text-gray-200 group-data-[compact-mobile]/footer:max-md:hidden"
            >
              개인정보처리방침
            </Link>
          </p>
        </div>
      </div>
      </div>
    </FooterLayout>
  );
}


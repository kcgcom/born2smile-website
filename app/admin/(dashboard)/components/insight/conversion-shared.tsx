"use client";

import type { MousePointerClick } from "lucide-react";
import { AdminNotice } from "@/components/admin/AdminNotice";
import { AdminErrorState } from "../AdminErrorState";
import { AdminLoadingSkeleton } from "../AdminLoadingSkeleton";
import type { ConversionData } from "@/lib/admin-posthog";

export const PERIOD_LABELS: Record<ConversionData["period"], string> = {
  "7d": "7일",
  "28d": "28일",
  "30d": "30일",
  "90d": "90일",
  "180d": "180일",
};

export const SHARE_SOURCE_LABELS: Record<string, string> = {
  header_cta: "상단 CTA",
  footer_cta: "하단 CTA",
  mobile_sticky_cta: "모바일 고정 CTA",
  blog_bottom: "블로그 하단",
  blog_top: "블로그 상단",
  list_card: "목록 카드",
  "(unknown)": "미확인",
};

export const CTA_LOCATION_LABELS: Record<string, string> = {
  ...SHARE_SOURCE_LABELS,
  floating_cta: "고정 문의 버튼",
  contact_page: "상담 안내 페이지",
  blog_bottom: "블로그 하단",
  hero: "첫 화면",
  header_desktop: "PC 상단 문의",
  header_mobile: "모바일 상단 문의",
  mobile_menu_phone: "모바일 메뉴 전화",
  floating_mobile_nav: "모바일 고정 문의",
  floating_desktop_phone: "PC 고정 전화",
  cta_banner: "문의 안내 배너",
  contact_main: "상담 페이지 전화",
  contact_kakao: "상담 페이지 카카오",
  contact_bottom: "상담 페이지 하단",
  footer_phone: "하단 전화",
  footer_address: "하단 주소",
  footer_naver_map: "하단 네이버 지도",
  footer_kakao_map: "하단 카카오 지도",
  footer_google_review: "하단 Google 리뷰",
  footer_naver_review: "하단 네이버 리뷰",
  footer_kakao_channel: "하단 카카오 채널",
  footer_naver_map_icon: "하단 지도 아이콘",
};

export const MOBILE_LOCATIONS = new Set([
  "mobile_sticky_cta",
  "mobile_menu_phone",
  "floating_mobile_nav",
]);

export function ConversionSectionTitle({
  icon: Icon,
  title,
  subtitle,
  as = "h2",
  className = "mb-3",
}: {
  icon: typeof MousePointerClick;
  title: string;
  subtitle?: string;
  as?: "h2" | "h3";
  className?: string;
}) {
  const Heading = as;
  return (
    <div className={`flex items-start justify-between gap-3 ${className}`}>
      <div>
        <Heading className={`flex items-center gap-2 font-bold text-[var(--foreground)] ${as === "h3" ? "text-base" : "text-lg"}`}>
          <Icon className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
          {title}
        </Heading>
        {subtitle && <p className="mt-1 text-xs text-[var(--muted)]">{subtitle}</p>}
      </div>
    </div>
  );
}

export function formatCompactDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("ko-KR", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function formatFetchedAt(value: string): string {
  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

export function PostHogToolbarStatus({
  data,
  period,
  fallbackLabel,
  loading,
  isValidating,
  disabled,
  onRefresh,
}: {
  data: ConversionData | null;
  period: ConversionData["period"];
  fallbackLabel: string;
  loading: boolean;
  isValidating: boolean;
  disabled: boolean;
  onRefresh: () => void;
}) {
  return (
    <div className="flex w-full flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 lg:w-auto lg:flex-1">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {data ? (
          <span className="tabular-nums">
            현재 {PERIOD_LABELS[data.period]} 데이터 · {formatFetchedAt(data.meta.fetchedAt)} 조회
          </span>
        ) : (
          <span className="text-[var(--muted)]">{fallbackLabel}</span>
        )}
        {isValidating && !loading && (
          <span className="font-medium text-[var(--color-primary)]">
            {data?.period !== period ? `${PERIOD_LABELS[period]} 데이터 불러오는 중…` : "최신 데이터 확인 중…"}
          </span>
        )}
      </div>
      <button
        type="button"
        onClick={onRefresh}
        disabled={disabled}
        className="min-h-11 shrink-0 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:opacity-60 lg:min-h-9"
      >
        {isValidating ? "갱신 중…" : "데이터 다시 확인"}
      </button>
    </div>
  );
}

export function PostHogReportStates({
  data,
  loading,
  error,
  retryError,
  retryingDetails,
  onRefetch,
  onRetryDetails,
}: {
  data: ConversionData | null;
  loading: boolean;
  error: string | null;
  retryError: string | null;
  retryingDetails: boolean;
  onRefetch: () => void;
  onRetryDetails: () => void;
}) {
  return (
    <>
      {data && data.warnings.length > 0 && (
        <AdminNotice tone="warning">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-semibold">일부 상세 데이터를 불러오지 못했습니다.</p>
              <ul className="mt-1 space-y-1 text-xs">{data.warnings.map((warning) => <li key={warning}>• {warning}</li>)}</ul>
            </div>
            <button
              type="button"
              disabled={retryingDetails}
              onClick={onRetryDetails}
              className="rounded-xl border border-amber-300 bg-white/70 px-3 py-2 text-xs font-semibold hover:bg-white disabled:opacity-50"
            >
              {retryingDetails ? "다시 불러오는 중…" : "상세 데이터 다시 시도"}
            </button>
          </div>
        </AdminNotice>
      )}

      {retryError && (
        <AdminNotice tone="error">
          <div>
            <p className="font-semibold">상세 데이터 재시도에 실패했습니다.</p>
            <p className="mt-1 text-xs">{retryError}</p>
          </div>
        </AdminNotice>
      )}

      {error && <AdminErrorState message={error} onRetry={onRefetch} />}

      {loading && <AdminLoadingSkeleton variant="metrics" />}

      {!loading && !error && data && !data.configured && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-4 text-sm text-amber-800">
          PostHog 관리자 조회용 환경변수(<code className="font-mono text-xs">POSTHOG_PROJECT_ID</code>,{" "}
          <code className="font-mono text-xs">POSTHOG_API_KEY</code>,{" "}
          <code className="font-mono text-xs">POSTHOG_BASE_URL</code>)를 설정하면 전환 리포트를 표시합니다.
        </div>
      )}
    </>
  );
}

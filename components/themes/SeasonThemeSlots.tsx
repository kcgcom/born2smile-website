"use client";

import dynamic from "next/dynamic";
import type { ComponentType, ReactNode } from "react";
import {
  useActiveSeasonTheme,
  type ActiveSeasonThemeId,
} from "./season-registry";

const ATMOSPHERE_COMPONENTS: Record<ActiveSeasonThemeId, ComponentType> = {
  "winter-night": dynamic(
    () => import("./winter-night/WinterNightTheme").then((m) => m.WinterNightAtmosphere),
    { ssr: false },
  ),
  "spring-blossom": dynamic(
    () => import("./spring-blossom/SpringBlossomTheme").then((m) => m.SpringBlossomAtmosphere),
    { ssr: false },
  ),
  "summer-ocean": dynamic(
    () => import("./summer-ocean/SummerOceanTheme").then((m) => m.SummerOceanAtmosphere),
    { ssr: false },
  ),
  "autumn-foliage": dynamic(
    () => import("./autumn-foliage/AutumnFoliageTheme").then((m) => m.AutumnFoliageAtmosphere),
    { ssr: false },
  ),
};

const LETTER_TOP_ACCENT_COMPONENTS: Record<ActiveSeasonThemeId, ComponentType> = {
  "winter-night": dynamic(
    () => import("./winter-night/WinterNightTheme").then((m) => m.WinterNightLetterTopAccent),
    { ssr: false },
  ),
  "spring-blossom": dynamic(
    () => import("./spring-blossom/SpringBlossomTheme").then((m) => m.SpringBlossomLetterTopAccent),
    { ssr: false },
  ),
  "summer-ocean": dynamic(
    () => import("./summer-ocean/SummerOceanTheme").then((m) => m.SummerOceanLetterTopAccent),
    { ssr: false },
  ),
  "autumn-foliage": dynamic(
    () => import("./autumn-foliage/AutumnFoliageTheme").then((m) => m.AutumnFoliageLetterTopAccent),
    { ssr: false },
  ),
};

const LETTER_SEAL_COMPONENTS: Record<ActiveSeasonThemeId, ComponentType> = {
  "winter-night": dynamic(
    () => import("./winter-night/WinterNightTheme").then((m) => m.WinterNightLetterSeal),
    { ssr: false },
  ),
  "spring-blossom": dynamic(
    () => import("./spring-blossom/SpringBlossomTheme").then((m) => m.SpringBlossomLetterSeal),
    { ssr: false },
  ),
  "summer-ocean": dynamic(
    () => import("./summer-ocean/SummerOceanTheme").then((m) => m.SummerOceanLetterSeal),
    { ssr: false },
  ),
  "autumn-foliage": dynamic(
    () => import("./autumn-foliage/AutumnFoliageTheme").then((m) => m.AutumnFoliageLetterSeal),
    { ssr: false },
  ),
};

/**
 * 히어로 섹션 래퍼.
 * 각 테마의 배경 그라데이션은 .hero-season-surface CSS 규칙으로 첫 페인트(0ms)에 즉시 적용된다.
 */
export function SeasonHeroSection({ children }: { children: ReactNode }) {
  return (
    <div className="hero-season-surface relative flex min-h-[100dvh] items-center justify-center overflow-hidden bg-gradient-to-b from-[var(--color-primary)]/5 to-[var(--surface)] pt-22 pb-28 md:pt-18 md:pb-0">
      {children}
    </div>
  );
}

/**
 * 히어로 상단 시즌 인사 배지 (초경량 텍스트 전용, 첫 페인트에 즉시 표시해 CLS 방지)
 */
export function SeasonHeroBadge() {
  return (
    <>
      <div className="mb-4 hidden items-center gap-2 rounded-full border border-[#D4B869]/45 bg-[#0B1E45]/75 px-3.5 py-1.5 text-xs font-medium text-[#FDE68A] shadow-sm backdrop-blur-sm [[data-season-theme='winter-night']_&]:inline-flex sm:text-sm">
        <span className="h-1.5 w-1.5 rounded-full bg-[#F87171]" aria-hidden="true" />
        <span>따뜻한 성탄절 · 행복한 연말 보내세요</span>
        <span className="h-1.5 w-1.5 rounded-full bg-[#4ADE80]" aria-hidden="true" />
      </div>
      <div className="mb-4 hidden items-center gap-2 rounded-full border border-[#E8B4C4]/75 bg-white/82 px-3.5 py-1.5 text-xs font-medium text-[#8B3A52] shadow-xs backdrop-blur-sm [[data-season-theme='spring-blossom']_&]:inline-flex sm:text-sm">
        <span className="h-1.5 w-1.5 rounded-full bg-[#F493B2]" aria-hidden="true" />
        <span>따뜻한 봄날 · 건강하고 활짝 웃는 계절 되세요</span>
        <span className="h-1.5 w-1.5 rounded-full bg-[#D4A351]" aria-hidden="true" />
      </div>
      <div className="mb-4 hidden items-center gap-2 rounded-full border border-[#9AD4E6]/80 bg-white/85 px-3.5 py-1.5 text-xs font-medium text-[#0E5A73] shadow-xs backdrop-blur-sm [[data-season-theme='summer-ocean']_&]:inline-flex sm:text-sm">
        <span className="h-1.5 w-1.5 rounded-full bg-[#38BDF8]" aria-hidden="true" />
        <span>시원한 여름 · 건강하고 상쾌한 하루 보내세요</span>
        <span className="h-1.5 w-1.5 rounded-full bg-[#2DD4BF]" aria-hidden="true" />
      </div>
      <div className="mb-4 hidden items-center gap-2 rounded-full border border-[#E8C5A0]/80 bg-white/85 px-3.5 py-1.5 text-xs font-medium text-[#9A3F1B] shadow-xs backdrop-blur-sm [[data-season-theme='autumn-foliage']_&]:inline-flex sm:text-sm">
        <span className="h-1.5 w-1.5 rounded-full bg-[#D96B38]" aria-hidden="true" />
        <span>깊어가는 가을 · 평안하고 따뜻한 계절 보내세요</span>
        <span className="h-1.5 w-1.5 rounded-full bg-[#EBB03E]" aria-hidden="true" />
      </div>
    </>
  );
}

/**
 * 히어로 배경 장식 (활성 테마 1개만 동적 로드; 평상시 DOM·JS 0)
 */
export function SeasonHeroAtmosphere() {
  const theme = useActiveSeasonTheme();
  if (theme === "default") return null;
  const Component = ATMOSPHERE_COMPONENTS[theme];
  return (
    <div data-season-slot="atmosphere" data-season-theme-loaded={theme} className="pointer-events-none absolute inset-0">
      <Component />
    </div>
  );
}

/**
 * 인사말 편지 카드 상단 장식 (활성 테마 1개만 동적 로드)
 */
export function SeasonLetterTopAccent() {
  const theme = useActiveSeasonTheme();
  if (theme === "default") return null;
  const Component = LETTER_TOP_ACCENT_COMPONENTS[theme];
  return <Component />;
}

/**
 * 인사말 편지 카드 봉랍 씰 (활성 테마 1개만 동적 로드)
 */
export function SeasonLetterSeal() {
  const theme = useActiveSeasonTheme();
  if (theme === "default") return null;
  const Component = LETTER_SEAL_COMPONENTS[theme];
  return <Component />;
}

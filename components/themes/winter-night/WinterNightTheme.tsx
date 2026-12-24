"use client";

import { useEffect, useRef } from "react";
import {
  useIsSeasonThemeActive,
  usePrefersReducedMotion,
} from "@/components/themes/season-registry";

/**
 * winter-night 테마 히어로 배경 (겨울 밤하늘·별무리·유성·눈송이·눈 언덕)
 * 캔버스 파티클 엔진은 테마 활성 시에만 동적 import로 지연 로드한다.
 */
export function WinterNightAtmosphere() {
  const isActive = useIsSeasonThemeActive("winter-night");
  const reducedMotion = usePrefersReducedMotion();
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const bethlehemRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isActive || reducedMotion) return;

    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    let cancelled = false;
    let cleanup: (() => void) | undefined;

    void import("./winter-night-canvas").then(({ mountWinterNightCanvas }) => {
      if (cancelled) return;
      cleanup = mountWinterNightCanvas({
        container,
        canvas,
        getBethlehemEl: () => bethlehemRef.current,
      });
    });

    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [isActive, reducedMotion]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 hidden overflow-hidden [[data-season-theme='winter-night']_&]:block"
    >
      {/* 깊고 차분한 겨울 밤하늘(서울본치과 엠블럼 네이비 계열) + 은은한 성운 그라데이션 */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(circle at 22% 14%, rgba(212, 184, 105, 0.14) 0%, transparent 42%), radial-gradient(circle at 82% 74%, rgba(96, 165, 250, 0.12) 0%, transparent 45%), linear-gradient(180deg, #071633 0%, #092252 46%, #13377A 82%, #1E468F 100%)",
        }}
      />

      {isActive && !reducedMotion && (
        <canvas
          ref={canvasRef}
          className="absolute inset-0 h-full w-full opacity-0 transition-opacity duration-700 motion-reduce:transition-none data-[ready=true]:opacity-100"
        />
      )}

      {/* 우상단 금빛 십자 별빛 (유성 직전에 맑게 반짝임) */}
      <div
        ref={bethlehemRef}
        className="christmas-bethlehem-wrap absolute top-[16%] right-[10%] sm:top-[17%] sm:right-[13%]"
      >
        <div className="relative flex h-12 w-9 items-center justify-center sm:h-16 sm:w-11">
          <div
            className="christmas-bethlehem-halo absolute inset-0 rounded-full blur-md"
            style={{
              background:
                "radial-gradient(circle, rgba(254, 240, 138, 0.7) 0%, rgba(217, 119, 6, 0.25) 50%, transparent 75%)",
            }}
          />
          <svg
            viewBox="0 0 48 64"
            className="christmas-bethlehem-star relative h-full w-full"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <defs>
              <linearGradient id="bethlehemRayV" x1="24" y1="2" x2="24" y2="62" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FDE047" stopOpacity="0" />
                <stop offset="28%" stopColor="#FEF08A" stopOpacity="0.92" />
                <stop offset="40%" stopColor="#FFFFFF" stopOpacity="1" />
                <stop offset="62%" stopColor="#FDE68A" stopOpacity="0.85" />
                <stop offset="100%" stopColor="#D97706" stopOpacity="0" />
              </linearGradient>
              <linearGradient id="bethlehemRayH" x1="4" y1="24" x2="44" y2="24" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FDE047" stopOpacity="0" />
                <stop offset="30%" stopColor="#FEF08A" stopOpacity="0.9" />
                <stop offset="50%" stopColor="#FFFFFF" stopOpacity="1" />
                <stop offset="70%" stopColor="#FEF08A" stopOpacity="0.9" />
                <stop offset="100%" stopColor="#D97706" stopOpacity="0" />
              </linearGradient>
            </defs>

            <path
              d="M24 22.4L30.5 16.5L25.4 24L30.5 31.5L24 25.6L17.5 31.5L22.6 24L17.5 16.5L24 22.4Z"
              fill="#FEF9C3"
              fillOpacity="0.55"
            />
            <path
              d="M24 2L25.8 23.2L24 62L22.2 23.2L24 2Z"
              fill="url(#bethlehemRayV)"
            />
            <path
              d="M4 24L24 22.3L44 24L24 25.7L4 24Z"
              fill="url(#bethlehemRayH)"
            />
            <circle cx="24" cy="24" r="2.6" fill="#FFFFFF" />
          </svg>
        </div>
      </div>

      {/* 히어로 하단 완만한 눈 언덕 & 소나무 실루엣 (#greeting 배경 #FFFFFF와 자연스럽게 연결) */}
      <svg
        viewBox="0 0 1440 120"
        preserveAspectRatio="none"
        className="absolute inset-x-0 bottom-0 h-16 w-full sm:h-24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M0 78C260 44 520 96 820 62C1080 34 1280 54 1440 42V120H0V78Z"
          fill="#E2EEFC"
          fillOpacity="0.22"
        />

        <g opacity="0.88">
          <path d="M96 58L82 86H110L96 58Z" fill="#0F295C" />
          <path d="M96 58L89 72L96 70L103 72L96 58Z" fill="#DCE9FA" fillOpacity="0.7" />
          <path d="M124 66L113 88H135L124 66Z" fill="#133370" />
          <path d="M124 66L119 77L124 75.5L129 77L124 66Z" fill="#DCE9FA" fillOpacity="0.65" />
        </g>

        <g opacity="0.88">
          <path d="M1320 56L1306 86H1334L1320 56Z" fill="#0F295C" />
          <path d="M1320 56L1313 71L1320 69L1327 71L1320 56Z" fill="#DCE9FA" fillOpacity="0.7" />
          <path d="M1352 64L1340 88H1364L1352 64Z" fill="#133370" />
          <path d="M1352 64L1346.5 76L1352 74.5L1357.5 76L1352 64Z" fill="#DCE9FA" fillOpacity="0.65" />
        </g>

        <path
          d="M0 84C310 112 620 64 980 92C1190 108 1330 82 1440 74V120H0V84Z"
          fill="#FFFFFF"
        />
      </svg>
    </div>
  );
}

/**
 * 히어로 상단 연말 인사 배지
 */
export function WinterNightBadge() {
  return (
    <div className="mb-4 hidden items-center gap-2 rounded-full border border-[#D4B869]/45 bg-[#0B1E45]/75 px-3.5 py-1.5 text-xs font-medium text-[#FDE68A] shadow-sm backdrop-blur-sm [[data-season-theme='winter-night']_&]:inline-flex sm:text-sm">
      <span className="h-1.5 w-1.5 rounded-full bg-[#F87171]" aria-hidden="true" />
      <span>따뜻한 성탄절 · 행복한 연말 보내세요</span>
      <span className="h-1.5 w-1.5 rounded-full bg-[#4ADE80]" aria-hidden="true" />
    </div>
  );
}

/**
 * 인사말 편지 카드 상단 골드 라인 중앙 호랑가시나무(홀리) 포인트
 */
export function WinterNightLetterTopAccent() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute -top-3 left-1/2 z-10 hidden -translate-x-1/2 select-none [[data-season-theme='winter-night']_&]:block"
    >
      <svg
        viewBox="0 0 72 30"
        className="h-7 w-16 drop-shadow-[0_1px_2px_rgba(0,0,0,0.08)]"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M32 15C28.5 11.2 25.5 9.2 21.5 9.8C22.2 12 20.6 13.5 17.5 13.2C18.8 15.2 17.8 17.4 14.5 18.2C18.5 19.6 21.2 18.8 23.2 20.4C26.5 18.4 29.2 17 32 15Z"
          fill="#166534"
        />
        <path
          d="M16.5 17.2C21.5 15.8 26.2 15.2 31 15"
          stroke="#86EFAC"
          strokeOpacity="0.5"
          strokeWidth="0.9"
          strokeLinecap="round"
        />

        <path
          d="M40 15C43.5 11.2 46.5 9.2 50.5 9.8C49.8 12 51.4 13.5 54.5 13.2C53.2 15.2 54.2 17.4 57.5 18.2C53.5 19.6 50.8 18.8 48.8 20.4C45.5 18.4 42.8 17 40 15Z"
          fill="#15803D"
        />
        <path
          d="M55.5 17.2C50.5 15.8 45.8 15.2 41 15"
          stroke="#86EFAC"
          strokeOpacity="0.5"
          strokeWidth="0.9"
          strokeLinecap="round"
        />

        <circle cx="36" cy="12.5" r="3" fill="#B91C1C" />
        <circle cx="33.1" cy="16.6" r="2.7" fill="#991B1B" />
        <circle cx="38.9" cy="16.6" r="2.7" fill="#DC2626" />
        <circle cx="35.1" cy="11.5" r="0.8" fill="#FECACA" />
        <circle cx="32.4" cy="15.7" r="0.7" fill="#FECACA" />
        <circle cx="38.2" cy="15.7" r="0.7" fill="#FECACA" />
      </svg>
    </div>
  );
}

/**
 * 인사말 편지 카드용 버건디 & 골드 크리스마스 씰(봉랍 도장)
 */
export function WinterNightLetterSeal() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none hidden select-none items-center gap-3 [[data-season-theme='winter-night']_&]:inline-flex"
    >
      <svg
        viewBox="0 0 96 96"
        className="h-16 w-16 -rotate-6 drop-shadow-[0_3px_8px_rgba(127,29,29,0.28)] sm:h-20 sm:w-20"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <radialGradient id="christmasWaxBurgundy" cx="35%" cy="30%" r="72%">
            <stop offset="0%" stopColor="#DC2626" />
            <stop offset="50%" stopColor="#991B1B" />
            <stop offset="100%" stopColor="#6B1010" />
          </radialGradient>
          <linearGradient id="christmasGoldFoil" x1="20%" y1="15%" x2="80%" y2="85%">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="50%" stopColor="#E6C260" />
            <stop offset="100%" stopColor="#B8860B" />
          </linearGradient>
        </defs>

        <path
          d="M48 6C56.2 6 62 9.2 67.8 11.8C73.9 14.5 79.8 17.9 82.8 23.8C85.8 29.7 88 37.2 87.2 45.4C86.4 53.5 84 61.1 79.3 67.5C74.6 73.9 67.6 79.3 59.6 82.1C51.6 84.9 42.5 85.7 34.6 83C26.7 80.3 20.1 74.5 15.6 67.4C11.1 60.3 8.6 51.9 9.1 43.4C9.6 34.9 12.9 26.4 18.6 19.9C24.3 13.4 32.7 9.1 41.1 7.1C43.5 6.5 45.8 6 48 6Z"
          fill="url(#christmasWaxBurgundy)"
        />

        <circle
          cx="48"
          cy="47.5"
          r="29"
          stroke="url(#christmasGoldFoil)"
          strokeWidth="2"
        />
        <circle
          cx="48"
          cy="47.5"
          r="25.5"
          stroke="#FDE68A"
          strokeOpacity="0.65"
          strokeWidth="0.9"
          strokeDasharray="2.2 2.6"
        />

        <circle cx="48" cy="24.5" r="1.4" fill="#FEF08A" />
        <circle cx="41.5" cy="25.8" r="0.9" fill="#FDE68A" fillOpacity="0.85" />
        <circle cx="54.5" cy="25.8" r="0.9" fill="#FDE68A" fillOpacity="0.85" />

        <path
          d="M48 29L38.5 42H43.5L35.5 52.5H42L33.5 62H62.5L54 52.5H60.5L52.5 42H57.5L48 29Z"
          fill="url(#christmasGoldFoil)"
          fillOpacity="0.92"
        />
        <rect x="45.8" y="62" width="4.4" height="5" rx="1" fill="#FDE68A" />

        <path
          d="M48 69.5L49.1 72L51.6 73.1L49.1 74.2L48 76.7L46.9 74.2L44.4 73.1L46.9 72L48 69.5Z"
          fill="#FEF08A"
        />
        <circle cx="41" cy="72.6" r="1.1" fill="#FDE68A" fillOpacity="0.85" />
        <circle cx="55" cy="72.6" r="1.1" fill="#FDE68A" fillOpacity="0.85" />
      </svg>

      <div className="hidden text-left sm:block">
        <p className="font-greeting text-xs font-semibold tracking-wider text-[#881337]">
          Season&apos;s Greetings
        </p>
        <p className="text-[11px] text-[var(--muted)]">
          따뜻한 성탄과 건강한 새해를 기원합니다
        </p>
      </div>
    </div>
  );
}

"use client";

import { useEffect, useRef } from "react";
import { usePrefersReducedMotion } from "@/components/themes/season-registry";

/**
 * summer-ocean 테마 히어로 장식 배경 (여름 햇살 · 수면 윤슬 캔버스 · 3중 바다 파도)
 * 히어로 그라데이션은 CSS(.hero-season-surface)가 첫 페인트에 즉시 적용하고,
 * 이 컴포넌트는 summer-ocean 활성 시에만 동적 로드된다.
 */
export function SummerOceanAtmosphere() {
  const reducedMotion = usePrefersReducedMotion();
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (reducedMotion) return;

    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    let cancelled = false;
    let cleanup: (() => void) | undefined;

    void import("./summer-ocean-canvas").then(({ mountSummerOceanCanvas }) => {
      if (cancelled) return;
      cleanup = mountSummerOceanCanvas({ container, canvas });
    });

    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [reducedMotion]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      {!reducedMotion && (
        <canvas
          ref={canvasRef}
          className="absolute inset-0 h-full w-full opacity-0 transition-opacity duration-700 motion-reduce:transition-none data-[ready=true]:opacity-100"
        />
      )}

      {/* 우상단 은은한 여름 햇살 아크 & 먼 바다 갈매기 실루엣 */}
      <svg
        viewBox="0 0 360 220"
        className="absolute top-14 right-0 w-56 opacity-80 sm:top-16 sm:w-72 md:w-88"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <radialGradient id="summerSunGlow" cx="76%" cy="24%" r="58%">
            <stop offset="0%" stopColor="#FEF08A" stopOpacity="0.65" />
            <stop offset="45%" stopColor="#FDE68A" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="272" cy="54" r="102" fill="url(#summerSunGlow)" />
        <circle cx="272" cy="54" r="32" stroke="#F5D07A" strokeOpacity="0.35" strokeWidth="1" />
        <circle cx="272" cy="54" r="54" stroke="#7DD3FC" strokeOpacity="0.28" strokeWidth="0.9" strokeDasharray="3 5" />

        {/* 아주 옅은 원경 갈매기 실루엣 */}
        <path
          d="M118 82 C124 75, 132 75, 137 82 C142 75, 150 75, 156 82"
          stroke="#4E8FA8"
          strokeOpacity="0.42"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <path
          d="M168 62 C172 57, 178 57, 181 62 C184 57, 190 57, 194 62"
          stroke="#4E8FA8"
          strokeOpacity="0.32"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
      </svg>

      {/* 히어로 하단 3중 에메랄드-블루 파도 웨이브 (#greeting 배경 #FFFFFF와 자연스럽게 연결) */}
      <svg
        viewBox="0 0 1440 180"
        preserveAspectRatio="none"
        className="absolute inset-x-0 bottom-0 h-28 w-full sm:h-40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id="summerWaveBackGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.34" />
            <stop offset="50%" stopColor="#0EA5E9" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#2DD4BF" stopOpacity="0.34" />
          </linearGradient>
          <linearGradient id="summerWaveMidGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#14B8A6" stopOpacity="0.32" />
            <stop offset="55%" stopColor="#38BDF8" stopOpacity="0.36" />
            <stop offset="100%" stopColor="#0EA5E9" stopOpacity="0.3" />
          </linearGradient>
        </defs>
        <path
          className="summer-ocean-wave-back"
          d="M-30 68C230 28 510 102 830 58C1090 22 1280 62 1470 42V180H-30V68Z"
          fill="url(#summerWaveBackGrad)"
        />
        <path
          className="summer-ocean-wave-mid"
          d="M-30 98C280 132 580 64 920 98C1160 120 1320 82 1470 92V180H-30V98Z"
          fill="url(#summerWaveMidGrad)"
        />
        <path
          d="M0 132C320 156 660 112 1020 138C1220 152 1340 128 1440 122V180H0V132Z"
          fill="#FFFFFF"
        />
      </svg>
    </div>
  );
}

/**
 * 인사말 편지 카드 상단 골드 라인 중앙 바다 물결 · 윤슬 장식
 */
export function SummerOceanLetterTopAccent() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute -top-3 left-1/2 z-10 -translate-x-1/2 select-none"
    >
      <svg
        viewBox="0 0 88 30"
        className="h-7 w-20 drop-shadow-[0_1px_2px_rgba(14,90,115,0.12)]"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M12 17 C22 11, 32 11, 44 17 C56 23, 66 23, 76 17"
          stroke="#0EA5E9"
          strokeOpacity="0.7"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <path
          d="M20 21 C28 17, 36 17, 44 21 C52 25, 60 25, 68 21"
          stroke="#2DD4BF"
          strokeOpacity="0.65"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
        <path
          d="M44 5 L45.8 10.2 L51 12 L45.8 13.8 L44 19 L42.2 13.8 L37 12 L42.2 10.2 L44 5 Z"
          fill="#D4A351"
        />
      </svg>
    </div>
  );
}

/**
 * 인사말 편지 카드용 딥 오션 블루 & 골드 바다 물결 봉랍 씰
 */
export function SummerOceanLetterSeal() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none inline-flex select-none items-center gap-3"
    >
      <svg
        viewBox="0 0 96 96"
        className="h-16 w-16 -rotate-6 drop-shadow-[0_3px_8px_rgba(14,90,115,0.25)] sm:h-20 sm:w-20"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <radialGradient id="summerWaxOcean" cx="34%" cy="28%" r="72%">
            <stop offset="0%" stopColor="#38BDF8" />
            <stop offset="52%" stopColor="#0E6B8A" />
            <stop offset="100%" stopColor="#083A52" />
          </radialGradient>
          <linearGradient id="summerGoldFoil" x1="20%" y1="15%" x2="80%" y2="85%">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="50%" stopColor="#E6C260" />
            <stop offset="100%" stopColor="#B8860B" />
          </linearGradient>
        </defs>

        <path
          d="M48 6.5C56 6.2 62.4 9.5 68.1 12.2C74 15 80 18.7 83 24.8C86 30.8 88 38.2 87 46.2C86 54.3 83.4 61.9 78.6 68.2C73.8 74.6 66.8 79.8 58.8 82.4C50.8 85 41.8 85.4 34 82.6C26.2 79.8 19.8 74 15.4 66.8C11 59.6 8.8 51.2 9.4 42.8C10 34.4 13.4 26 19.2 19.8C25 13.6 33.2 9.2 41.4 7.3C43.6 6.8 45.8 6.6 48 6.5Z"
          fill="url(#summerWaxOcean)"
        />

        <circle cx="48" cy="47.5" r="29" stroke="url(#summerGoldFoil)" strokeWidth="2" />
        <circle
          cx="48"
          cy="47.5"
          r="25.5"
          stroke="#FDE68A"
          strokeOpacity="0.65"
          strokeWidth="0.9"
          strokeDasharray="2.2 2.6"
        />

        {/* 태양 + 잔잔한 2중 바다 물결 문양 */}
        <circle cx="48" cy="37" r="6.5" fill="url(#summerGoldFoil)" fillOpacity="0.92" />
        {[0, 45, 90, 135, 180, 225, 270, 315].map((angle) => (
          <line
            key={angle}
            x1="48"
            y1="26.5"
            x2="48"
            y2="29"
            stroke="#FEF08A"
            strokeWidth="1.4"
            strokeLinecap="round"
            transform={`rotate(${angle} 48 37)`}
          />
        ))}
        <path
          d="M28 52 C34 48, 40 48, 48 52 C56 56, 62 56, 68 52"
          stroke="url(#summerGoldFoil)"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <path
          d="M31 59.5 C37 56, 42 56, 48 59.5 C54 63, 59 63, 65 59.5"
          stroke="#FDE68A"
          strokeOpacity="0.85"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>

      <div className="hidden text-left sm:block">
        <p className="font-greeting text-xs font-semibold tracking-wider text-[#0E5A73]">
          Summer Greetings
        </p>
        <p className="text-[11px] text-[var(--muted)]">
          시원하고 건강한 여름 보내세요
        </p>
      </div>
    </div>
  );
}

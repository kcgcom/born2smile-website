"use client";

import { useEffect, useRef } from "react";
import { usePrefersReducedMotion } from "@/components/themes/season-registry";

function GinkgoLeafSvg({
  cx,
  cy,
  scale = 1,
  rotate = 0,
  fill = "#F2BF4E",
}: {
  cx: number;
  cy: number;
  scale?: number;
  rotate?: number;
  fill?: string;
}) {
  return (
    <g transform={`translate(${cx} ${cy}) rotate(${rotate}) scale(${scale})`}>
      <path
        d="M0 12 C-14 4, -17 -10, -3 -16 L0 -8 L3 -16 C17 -10, 14 4, 0 12 Z"
        fill={fill}
        stroke="#C98B28"
        strokeOpacity="0.4"
        strokeWidth="0.7"
      />
      <line x1="0" y1="11" x2="0" y2="18" stroke="#9A6B2F" strokeWidth="1.1" strokeLinecap="round" />
    </g>
  );
}

function MapleLeafSvg({
  cx,
  cy,
  scale = 1,
  rotate = 0,
  fill = "#D46334",
}: {
  cx: number;
  cy: number;
  scale?: number;
  rotate?: number;
  fill?: string;
}) {
  return (
    <g transform={`translate(${cx} ${cy}) rotate(${rotate}) scale(${scale})`}>
      <path
        d="M0 -18 L4 -7 L16 -8 L8 1 L14 8 L3 7 L0 13 L-3 7 L-14 8 L-8 1 L-16 -8 L-4 -7 Z"
        fill={fill}
        stroke="#8C2D19"
        strokeOpacity="0.35"
        strokeWidth="0.65"
      />
      <line x1="0" y1="10" x2="0" y2="18" stroke="#7C3F28" strokeWidth="1.1" strokeLinecap="round" />
    </g>
  );
}

/**
 * autumn-foliage 테마 히어로 장식 배경 (단풍·은행나무 가지 · 흩날리는 낙엽 캔버스 · 가을 언덕)
 * 히어로 그라데이션은 CSS(.hero-season-surface)가 첫 페인트에 즉시 적용하고,
 * 이 컴포넌트는 autumn-foliage 활성 시에만 동적 로드된다.
 */
export function AutumnFoliageAtmosphere() {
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

    void import("./autumn-foliage-canvas").then(({ mountAutumnFoliageCanvas }) => {
      if (cancelled) return;
      cleanup = mountAutumnFoliageCanvas({ container, canvas });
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

      {/* 우상단 단풍·은행나무 가지 */}
      <svg
        viewBox="0 0 360 280"
        className="autumn-foliage-branch-right absolute top-14 -right-6 w-52 opacity-90 sm:top-16 sm:right-0 sm:w-72 md:w-88 lg:w-96"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M362 24 C312 40, 266 64, 214 98 C172 126, 134 150, 90 166"
          stroke="#7A5440"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <path
          d="M276 60 C258 92, 242 124, 216 156"
          stroke="#8B634E"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        <path
          d="M206 104 C180 94, 154 84, 128 70"
          stroke="#8B634E"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <path
          d="M318 42 C298 28, 280 20, 260 16"
          stroke="#8B634E"
          strokeWidth="1.6"
          strokeLinecap="round"
        />

        <MapleLeafSvg cx={312} cy={46} scale={1.1} rotate={-18} fill="#C94E2C" />
        <GinkgoLeafSvg cx={268} cy={66} scale={0.95} rotate={24} fill="#F4C44E" />
        <MapleLeafSvg cx={238} cy={128} scale={0.98} rotate={14} fill="#DF7138" />
        <GinkgoLeafSvg cx={202} cy={104} scale={1.08} rotate={-28} fill="#EBB03E" />
        <MapleLeafSvg cx={152} cy={82} scale={0.82} rotate={-36} fill="#B8422B" />
        <GinkgoLeafSvg cx={136} cy={148} scale={0.92} rotate={32} fill="#F6CF65" />
        <GinkgoLeafSvg cx={266} cy={22} scale={0.78} rotate={-12} fill="#F4C44E" />
      </svg>

      {/* 좌상단 보조 은행·단풍 가지 (태블릿·데스크톱 균형용) */}
      <svg
        viewBox="0 0 260 200"
        className="autumn-foliage-branch-left absolute top-16 -left-4 hidden w-48 opacity-82 sm:block md:w-60 lg:w-72"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M-4 30 C44 46, 88 68, 134 102 C156 118, 174 130, 194 138"
          stroke="#7A5440"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        <path
          d="M72 62 C92 52, 114 46, 138 44"
          stroke="#8B634E"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
        <GinkgoLeafSvg cx={46} cy={50} scale={0.96} rotate={22} fill="#F4C44E" />
        <MapleLeafSvg cx={108} cy={84} scale={0.92} rotate={-16} fill="#D96836" />
        <GinkgoLeafSvg cx={158} cy={118} scale={0.84} rotate={30} fill="#EBB03E" />
        <MapleLeafSvg cx={142} cy={44} scale={0.74} rotate={24} fill="#C24A2A" />
      </svg>

      {/* 히어로 하단 완만한 가을 언덕 웨이브 (#greeting 배경 #FFFFFF와 자연스럽게 연결) */}
      <svg
        viewBox="0 0 1440 120"
        preserveAspectRatio="none"
        className="absolute inset-x-0 bottom-0 h-14 w-full sm:h-20"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M0 78C290 48 560 94 870 64C1120 40 1300 60 1440 48V120H0V78Z"
          fill="#F5D3A8"
          fillOpacity="0.32"
        />
        <path
          d="M0 88C340 110 660 66 1010 92C1220 106 1350 84 1440 78V120H0V88Z"
          fill="#FFFFFF"
        />
      </svg>
    </div>
  );
}

/**
 * 인사말 편지 카드 상단 골드 라인 중앙 은행잎·단풍잎 장식
 */
export function AutumnFoliageLetterTopAccent() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute -top-3.5 left-1/2 z-10 -translate-x-1/2 select-none"
    >
      <svg
        viewBox="0 0 88 34"
        className="h-8 w-20 drop-shadow-[0_1px_2px_rgba(154,63,27,0.14)]"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M14 20 C26 17, 62 17, 74 20"
          stroke="#8B634E"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
        <GinkgoLeafSvg cx={30} cy={16} scale={0.5} rotate={-35} fill="#F4C44E" />
        <GinkgoLeafSvg cx={58} cy={16} scale={0.5} rotate={35} fill="#EBB03E" />
        <MapleLeafSvg cx={44} cy={16} scale={0.62} rotate={0} fill="#CC532C" />
      </svg>
    </div>
  );
}

/**
 * 인사말 편지 카드용 딥 테라코타 & 골드 단풍 봉랍 씰
 */
export function AutumnFoliageLetterSeal() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none inline-flex select-none items-center gap-3"
    >
      <svg
        viewBox="0 0 96 96"
        className="h-16 w-16 -rotate-6 drop-shadow-[0_3px_8px_rgba(154,63,27,0.26)] sm:h-20 sm:w-20"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <radialGradient id="autumnWaxAmber" cx="35%" cy="30%" r="72%">
            <stop offset="0%" stopColor="#E07542" />
            <stop offset="52%" stopColor="#B44621" />
            <stop offset="100%" stopColor="#7C2D12" />
          </radialGradient>
          <linearGradient id="autumnGoldFoil" x1="20%" y1="15%" x2="80%" y2="85%">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="50%" stopColor="#E6C260" />
            <stop offset="100%" stopColor="#B8860B" />
          </linearGradient>
        </defs>

        <path
          d="M48 7C56 6.5 62.5 9.8 68.2 12.6C74 15.4 80.1 19 83.2 25C86.2 31 88 38.4 87 46.5C86 54.5 83.5 62 78.6 68.3C73.8 74.6 66.8 79.8 58.8 82.4C50.8 85 41.8 85.4 34 82.6C26.2 79.8 19.8 74 15.4 66.8C11 59.6 8.8 51.2 9.4 42.8C10 34.4 13.4 26 19.2 19.8C25 13.6 33.2 9.4 41.4 7.6C43.6 7.1 45.8 7.1 48 7Z"
          fill="url(#autumnWaxAmber)"
        />

        <circle cx="48" cy="47.5" r="29" stroke="url(#autumnGoldFoil)" strokeWidth="2" />
        <circle
          cx="48"
          cy="47.5"
          r="25.5"
          stroke="#FDE68A"
          strokeOpacity="0.65"
          strokeWidth="0.9"
          strokeDasharray="2.2 2.6"
        />

        <g transform="translate(48 47)">
          <path
            d="M0 -19 L4.5 -7.5 L17 -8.5 L8.5 1 L15 8.5 L3.5 7.2 L0 13.5 L-3.5 7.2 L-15 8.5 L-8.5 1 L-17 -8.5 L-4.5 -7.5 Z"
            fill="url(#autumnGoldFoil)"
            fillOpacity="0.94"
          />
          <line x1="0" y1="11" x2="0" y2="20" stroke="#FDE68A" strokeWidth="2" strokeLinecap="round" />
        </g>
      </svg>

      <div className="hidden text-left sm:block">
        <p className="font-greeting text-xs font-semibold tracking-wider text-[#9A3F1B]">
          Autumn Greetings
        </p>
        <p className="text-[11px] text-[var(--muted)]">
          깊어가는 가을, 평안하고 건강하세요
        </p>
      </div>
    </div>
  );
}

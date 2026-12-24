"use client";

import { useEffect, useRef } from "react";
import {
  useIsSeasonThemeActive,
  usePrefersReducedMotion,
} from "@/components/themes/season-registry";

/**
 * 벚꽃 한 송이 SVG 헬퍼 (가지 장식용)
 */
function BlossomFlower({
  cx,
  cy,
  scale = 1,
  rotate = 0,
  petalColor = "#FBCFE0",
  innerColor = "#FCE8F0",
}: {
  cx: number;
  cy: number;
  scale?: number;
  rotate?: number;
  petalColor?: string;
  innerColor?: string;
}) {
  const angles = [0, 72, 144, 216, 288];
  return (
    <g transform={`translate(${cx} ${cy}) rotate(${rotate}) scale(${scale})`}>
      {angles.map((angle) => (
        <g key={angle} transform={`rotate(${angle})`}>
          <path
            d="M0 -2 C-5.5 -6, -6 -15, -1.8 -17.5 L0 -14.8 L1.8 -17.5 C6 -15, 5.5 -6, 0 -2 Z"
            fill={petalColor}
            stroke="#F4A5BE"
            strokeOpacity="0.45"
            strokeWidth="0.6"
          />
          <path
            d="M0 -3 C-2.6 -6, -2.8 -11, 0 -13 C2.8 -11, 2.6 -6, 0 -3 Z"
            fill={innerColor}
            fillOpacity="0.8"
          />
        </g>
      ))}
      <circle cx="0" cy="0" r="2.6" fill="#E891AC" fillOpacity="0.65" />
      <circle cx="0" cy="-4.2" r="0.85" fill="#D4A351" />
      <circle cx="3.9" cy="-1.3" r="0.85" fill="#D4A351" />
      <circle cx="2.4" cy="3.4" r="0.85" fill="#D4A351" />
      <circle cx="-2.4" cy="3.4" r="0.85" fill="#D4A351" />
      <circle cx="-3.9" cy="-1.3" r="0.85" fill="#D4A351" />
    </g>
  );
}

/**
 * spring-blossom 테마 히어로 배경 (따스한 봄 햇살 · 벚꽃 가지 · 흩날리는 꽃잎 · 부드러운 언덕)
 * 캔버스 꽃잎 엔진은 테마 활성 시에만 동적 import로 지연 로드한다.
 */
export function SpringBlossomAtmosphere() {
  const isActive = useIsSeasonThemeActive("spring-blossom");
  const reducedMotion = usePrefersReducedMotion();
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!isActive || reducedMotion) return;

    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    let cancelled = false;
    let cleanup: (() => void) | undefined;

    void import("./spring-blossom-canvas").then(({ mountSpringBlossomCanvas }) => {
      if (cancelled) return;
      cleanup = mountSpringBlossomCanvas({ container, canvas });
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
      className="pointer-events-none absolute inset-0 hidden overflow-hidden [[data-season-theme='spring-blossom']_&]:block"
    >
      {/* 따스한 봄 햇살 + 은은한 벚꽃빛 하늘 그라데이션 */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(circle at 18% 18%, rgba(254, 240, 212, 0.55) 0%, transparent 46%), radial-gradient(circle at 84% 20%, rgba(249, 198, 214, 0.34) 0%, transparent 44%), radial-gradient(circle at 50% 82%, rgba(219, 234, 254, 0.25) 0%, transparent 50%), linear-gradient(180deg, #FDF2F5 0%, #FFF7F9 44%, #FFFDFB 80%, #FFFFFF 100%)",
        }}
      />

      {isActive && !reducedMotion && (
        <canvas
          ref={canvasRef}
          className="absolute inset-0 h-full w-full opacity-0 transition-opacity duration-700 motion-reduce:transition-none data-[ready=true]:opacity-100"
        />
      )}

      {/* 우상단 벚꽃 가지 실루엣 (헤더 아래로 자연스럽게 드리움) */}
      <svg
        viewBox="0 0 360 280"
        className="spring-blossom-branch-right absolute top-14 -right-6 w-52 opacity-90 sm:top-16 sm:right-0 sm:w-72 md:w-88 lg:w-96"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M362 24 C312 38, 268 62, 216 96 C174 124, 134 148, 86 164"
          stroke="#8A655E"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <path
          d="M274 60 C258 92, 244 122, 218 156"
          stroke="#9A746D"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <path
          d="M206 102 C180 94, 152 84, 126 70"
          stroke="#9A746D"
          strokeWidth="1.9"
          strokeLinecap="round"
        />
        <path
          d="M316 42 C298 28, 280 20, 260 16"
          stroke="#9A746D"
          strokeWidth="1.7"
          strokeLinecap="round"
        />

        <path d="M242 92 C250 82, 262 82, 264 90 C256 96, 248 96, 242 92 Z" fill="#A3BE8C" fillOpacity="0.72" />
        <path d="M164 128 C154 120, 144 124, 144 132 C152 136, 159 134, 164 128 Z" fill="#95B47E" fillOpacity="0.68" />

        <ellipse cx="118" cy="68" rx="4.2" ry="6" transform="rotate(-38 118 68)" fill="#F29BB6" />
        <ellipse cx="82" cy="164" rx="3.8" ry="5.5" transform="rotate(-62 82 164)" fill="#F4A5BE" />
        <ellipse cx="214" cy="160" rx="3.6" ry="5.2" transform="rotate(24 214 160)" fill="#F29BB6" />

        <BlossomFlower cx={312} cy={46} scale={1.15} rotate={12} petalColor="#FBC4D6" innerColor="#FFF0F5" />
        <BlossomFlower cx={268} cy={66} scale={0.95} rotate={-18} petalColor="#FCE1EB" innerColor="#FFFFFF" />
        <BlossomFlower cx={238} cy={126} scale={1.0} rotate={28} petalColor="#F9B8CE" innerColor="#FFF0F5" />
        <BlossomFlower cx={204} cy={104} scale={1.1} rotate={-8} petalColor="#FBCFE0" innerColor="#FFFFFF" />
        <BlossomFlower cx={154} cy={82} scale={0.82} rotate={34} petalColor="#FCE1EB" innerColor="#FFFFFF" />
        <BlossomFlower cx={136} cy={146} scale={0.92} rotate={-25} petalColor="#F9B8CE" innerColor="#FFF2F6" />
        <BlossomFlower cx={268} cy={22} scale={0.76} rotate={15} petalColor="#FCE1EB" innerColor="#FFFFFF" />
      </svg>

      {/* 좌상단 보조 벚꽃 가지 (태블릿·데스크톱 균형용) */}
      <svg
        viewBox="0 0 260 200"
        className="spring-blossom-branch-left absolute top-16 -left-4 hidden w-48 opacity-80 sm:block md:w-60 lg:w-72"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M-4 32 C42 46, 86 68, 134 102 C156 118, 174 130, 196 138"
          stroke="#8A655E"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        <path
          d="M72 62 C92 52, 114 46, 138 44"
          stroke="#9A746D"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
        <path d="M98 78 C92 68, 82 68, 78 76 C86 82, 92 82, 98 78 Z" fill="#A3BE8C" fillOpacity="0.68" />
        <ellipse cx="144" cy="44" rx="3.5" ry="5" transform="rotate(64 144 44)" fill="#F4A5BE" />
        <ellipse cx="200" cy="140" rx="3.5" ry="5" transform="rotate(75 200 140)" fill="#F29BB6" />
        <BlossomFlower cx={44} cy={50} scale={0.95} rotate={-14} petalColor="#FBCFE0" innerColor="#FFFFFF" />
        <BlossomFlower cx={108} cy={84} scale={0.9} rotate={20} petalColor="#F9B8CE" innerColor="#FFF2F6" />
        <BlossomFlower cx={158} cy={118} scale={0.8} rotate={-28} petalColor="#FCE1EB" innerColor="#FFFFFF" />
      </svg>

      {/* 히어로 하단 부드러운 봄 언덕 웨이브 (#greeting 배경 #FFFFFF와 자연스럽게 연결) */}
      <svg
        viewBox="0 0 1440 120"
        preserveAspectRatio="none"
        className="absolute inset-x-0 bottom-0 h-14 w-full sm:h-20"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M0 78C290 48 560 94 870 64C1120 40 1300 60 1440 48V120H0V78Z"
          fill="#F9D5E2"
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
 * 히어로 상단 봄 인사 배지
 */
export function SpringBlossomBadge() {
  return (
    <div className="mb-4 hidden items-center gap-2 rounded-full border border-[#E8B4C4]/75 bg-white/82 px-3.5 py-1.5 text-xs font-medium text-[#8B3A52] shadow-xs backdrop-blur-sm [[data-season-theme='spring-blossom']_&]:inline-flex sm:text-sm">
      <span className="h-1.5 w-1.5 rounded-full bg-[#F493B2]" aria-hidden="true" />
      <span>따뜻한 봄날 · 건강하고 활짝 웃는 계절 되세요</span>
      <span className="h-1.5 w-1.5 rounded-full bg-[#D4A351]" aria-hidden="true" />
    </div>
  );
}

/**
 * 인사말 편지 카드 상단 골드 라인 중앙 벚꽃 장식 포인트
 */
export function SpringBlossomLetterTopAccent() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute -top-3.5 left-1/2 z-10 hidden -translate-x-1/2 select-none [[data-season-theme='spring-blossom']_&]:block"
    >
      <svg
        viewBox="0 0 84 34"
        className="h-8 w-20 drop-shadow-[0_1px_2px_rgba(139,58,82,0.12)]"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M14 20 C26 17, 58 17, 70 20"
          stroke="#9A746D"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
        <path d="M24 18 C20 12, 13 12, 11 16 C16 20, 20 20, 24 18 Z" fill="#95B47E" />
        <path d="M60 18 C64 12, 71 12, 73 16 C68 20, 64 20, 60 18 Z" fill="#A3BE8C" />
        <BlossomFlower cx={29} cy={17} scale={0.42} rotate={-15} petalColor="#FCE1EB" innerColor="#FFFFFF" />
        <BlossomFlower cx={55} cy={17} scale={0.42} rotate={18} petalColor="#FCE1EB" innerColor="#FFFFFF" />
        <BlossomFlower cx={42} cy={16} scale={0.58} rotate={0} petalColor="#F9B8CE" innerColor="#FFF4F8" />
      </svg>
    </div>
  );
}

/**
 * 인사말 편지 카드용 로즈 핑크 & 골드 벚꽃 씰(봉랍 도장)
 */
export function SpringBlossomLetterSeal() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none hidden select-none items-center gap-3 [[data-season-theme='spring-blossom']_&]:inline-flex"
    >
      <svg
        viewBox="0 0 96 96"
        className="h-16 w-16 -rotate-6 drop-shadow-[0_3px_8px_rgba(139,58,82,0.24)] sm:h-20 sm:w-20"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <radialGradient id="springWaxRose" cx="35%" cy="30%" r="72%">
            <stop offset="0%" stopColor="#E688A6" />
            <stop offset="52%" stopColor="#BC5374" />
            <stop offset="100%" stopColor="#84304C" />
          </radialGradient>
          <linearGradient id="springGoldFoil" x1="20%" y1="15%" x2="80%" y2="85%">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="50%" stopColor="#E6C260" />
            <stop offset="100%" stopColor="#B8860B" />
          </linearGradient>
        </defs>

        <path
          d="M48 7C56 6.5 62.5 9.8 68.2 12.6C74 15.4 80.1 19 83.2 25C86.2 31 88 38.4 87 46.5C86 54.5 83.5 62 78.6 68.3C73.8 74.6 66.8 79.8 58.8 82.4C50.8 85 41.8 85.4 34 82.6C26.2 79.8 19.8 74 15.4 66.8C11 59.6 8.8 51.2 9.4 42.8C10 34.4 13.4 26 19.2 19.8C25 13.6 33.2 9.4 41.4 7.6C43.6 7.1 45.8 7.1 48 7Z"
          fill="url(#springWaxRose)"
        />

        <circle
          cx="48"
          cy="47.5"
          r="29"
          stroke="url(#springGoldFoil)"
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

        <g transform="translate(48 47.5)">
          {[0, 72, 144, 216, 288].map((angle) => (
            <path
              key={angle}
              transform={`rotate(${angle})`}
              d="M0 -3 C-6.2 -7.5, -6.8 -17.5, -2.1 -20 L0 -16.8 L2.1 -20 C6.8 -17.5, 6.2 -7.5, 0 -3 Z"
              fill="url(#springGoldFoil)"
              fillOpacity="0.92"
            />
          ))}
          <circle cx="0" cy="0" r="3.4" fill="#9D3B5B" />
          <circle cx="0" cy="0" r="1.6" fill="#FEF08A" />
        </g>
      </svg>

      <div className="hidden text-left sm:block">
        <p className="font-greeting text-xs font-semibold tracking-wider text-[#8B3A52]">
          Spring Greetings
        </p>
        <p className="text-[11px] text-[var(--muted)]">
          따뜻한 봄날, 건강한 미소가 피어나길 바랍니다
        </p>
      </div>
    </div>
  );
}

"use client";

import { useSyncExternalStore, type CSSProperties } from "react";

interface SnowflakeSpec {
  left: string;
  size: number;
  duration: number;
  delay: number;
  opacity: number;
  drift: string;
}

const SNOWFLAKES: SnowflakeSpec[] = [
  { left: "6%", size: 4, duration: 14, delay: -2, opacity: 0.48, drift: "18px" },
  { left: "12%", size: 6, duration: 18, delay: -9, opacity: 0.35, drift: "-14px" },
  { left: "19%", size: 3.5, duration: 12, delay: -5, opacity: 0.52, drift: "12px" },
  { left: "25%", size: 5, duration: 16, delay: -11, opacity: 0.38, drift: "-20px" },
  { left: "32%", size: 4, duration: 15, delay: -3, opacity: 0.45, drift: "16px" },
  { left: "39%", size: 6.5, duration: 20, delay: -14, opacity: 0.3, drift: "-12px" },
  { left: "46%", size: 3.5, duration: 13, delay: -7, opacity: 0.5, drift: "14px" },
  { left: "53%", size: 5, duration: 17, delay: -1, opacity: 0.4, drift: "-18px" },
  { left: "60%", size: 4, duration: 14.5, delay: -10, opacity: 0.46, drift: "15px" },
  { left: "67%", size: 6, duration: 19, delay: -6, opacity: 0.34, drift: "-15px" },
  { left: "73%", size: 3.5, duration: 12.5, delay: -8, opacity: 0.5, drift: "12px" },
  { left: "80%", size: 5.5, duration: 16.5, delay: -4, opacity: 0.38, drift: "-16px" },
  { left: "86%", size: 4, duration: 15, delay: -12, opacity: 0.45, drift: "14px" },
  { left: "92%", size: 5, duration: 17.5, delay: -7, opacity: 0.36, drift: "-14px" },
  { left: "15%", size: 4.5, duration: 16, delay: -15, opacity: 0.32, drift: "10px" },
  { left: "42%", size: 4, duration: 13.5, delay: -4, opacity: 0.42, drift: "-10px" },
  { left: "64%", size: 4.5, duration: 15.5, delay: -13, opacity: 0.35, drift: "16px" },
  { left: "88%", size: 3.5, duration: 13, delay: -9, opacity: 0.44, drift: "-12px" },
];

/**
 * KST 기준 연말·성탄절 시즌(12월 15일 ~ 12월 31일) 여부를 반환한다.
 */
export function isChristmasSeasonKst(date: Date = new Date()): boolean {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    month: "numeric",
    day: "numeric",
  }).formatToParts(date);

  const month = Number(parts.find((part) => part.type === "month")?.value);
  const day = Number(parts.find((part) => part.type === "day")?.value);

  return month === 12 && day >= 15 && day <= 31;
}

const emptySubscribe = () => () => {};
const getSeasonClientSnapshot = () => isChristmasSeasonKst();
const getSeasonServerSnapshot = () => false;

/**
 * 정적/ISR 캐시와 무관하게 클라이언트에서 KST 성탄절 시즌 여부를 판별한다.
 */
export function useIsChristmasSeason(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    getSeasonClientSnapshot,
    getSeasonServerSnapshot,
  );
}

/**
 * 히어로 섹션 성탄절 분위기 레이어
 * - 따뜻한 샴페인 골드 배경 틴트
 * - 은은하게 떨어지는 눈송이 (prefers-reduced-motion 준수)
 */
export function HeroChristmasAtmosphere() {
  const isSeason = useIsChristmasSeason();

  if (!isSeason) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden transition-opacity duration-700 motion-reduce:transition-none"
    >
      {/* 따뜻한 샴페인 골드 그라데이션 오버레이 */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 85% 65% at 50% 28%, rgba(253, 243, 224, 0.92) 0%, rgba(255, 249, 238, 0.62) 52%, rgba(255, 255, 255, 0) 100%)",
        }}
      />

      {/* 은은한 눈 내림 레이어 */}
      <div className="absolute inset-0">
        {SNOWFLAKES.map((flake, index) => (
          <span
            key={index}
            className="christmas-snowflake absolute -top-3 rounded-full"
            style={
              {
                left: flake.left,
                width: `${flake.size}px`,
                height: `${flake.size}px`,
                backgroundColor: "rgba(255, 255, 255, 0.92)",
                boxShadow: "0 0 6px rgba(201, 150, 43, 0.22)",
                "--snow-opacity": flake.opacity,
                "--snow-drift": flake.drift,
                animationDuration: `${flake.duration}s`,
                animationDelay: `${flake.delay}s`,
              } as CSSProperties
            }
          />
        ))}
      </div>
    </div>
  );
}

/**
 * 인사말 편지 카드용 앤틱 골드 크리스마스 씰(봉랍 도장)
 */
export function GreetingChristmasSeal() {
  const isSeason = useIsChristmasSeason();

  if (!isSeason) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none opacity-90 transition-opacity duration-700 motion-reduce:transition-none"
    >
      <svg
        viewBox="0 0 72 72"
        className="h-12 w-12 -rotate-6 drop-shadow-[0_2px_4px_rgba(122,90,18,0.18)] sm:h-14 sm:w-14"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <radialGradient id="christmasWaxGold" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#E6CC80" />
            <stop offset="55%" stopColor="#C9962B" />
            <stop offset="100%" stopColor="#9C7118" />
          </radialGradient>
        </defs>

        {/* 봉랍 외곽 실루엣 */}
        <path
          d="M36 5C42.5 5 46.8 7.3 51.2 9.4C55.8 11.6 60.4 14.2 62.6 18.8C64.8 23.4 66.5 29.2 65.9 35.6C65.3 41.9 63.4 47.7 59.8 52.5C56.2 57.3 50.8 61.4 44.7 63.5C38.6 65.6 31.6 66.2 25.6 64.1C19.6 62 14.5 57.5 11.1 52.1C7.7 46.7 5.8 40.3 6.2 33.8C6.6 27.3 9.2 20.8 13.6 15.8C18 10.8 24.4 7.5 30.8 5.9C32.6 5.4 34.3 5 36 5Z"
          fill="url(#christmasWaxGold)"
        />

        {/* 안쪽 음각 링 */}
        <circle
          cx="36"
          cy="35.5"
          r="21.5"
          stroke="#FFF7E2"
          strokeOpacity="0.65"
          strokeWidth="1.25"
        />
        <circle
          cx="36"
          cy="35.5"
          r="18.5"
          stroke="#7A5A12"
          strokeOpacity="0.28"
          strokeWidth="0.9"
          strokeDasharray="2 2.5"
        />

        {/* 중앙 눈결정 양각 */}
        <g stroke="#FFF9EB" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <line x1="36" y1="22.5" x2="36" y2="48.5" />
          <line x1="24.7" y1="29" x2="47.3" y2="42" />
          <line x1="47.3" y1="29" x2="24.7" y2="42" />

          {/* 가지 끝 V 장식 */}
          <path d="M33.3 25.5L36 28L38.7 25.5" />
          <path d="M33.3 45.5L36 43L38.7 45.5" />
          <path d="M26.5 32.5L29.7 31.9L29 28.7" />
          <path d="M45.5 38.5L42.3 39.1L43 42.3" />
          <path d="M43 28.7L42.3 31.9L45.5 32.5" />
          <path d="M29 42.3L29.7 39.1L26.5 38.5" />
        </g>

        {/* 중앙 작은 별 포인트 */}
        <circle cx="36" cy="35.5" r="2" fill="#FFF9EB" />
      </svg>
    </div>
  );
}

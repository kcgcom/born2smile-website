"use client";

import { useEffect, useRef, useSyncExternalStore, type ReactNode } from "react";

interface SnowParticle {
  index: number;
  x: number;
  y: number;
  radius: number;
  speedY: number;
  driftAmp: number;
  driftFreq: number;
  phase: number;
  opacity: number;
  softEdge: number;
  active: boolean;
}

interface StarSpec {
  xRatio: number;
  yRatio: number;
  radius: number;
  baseAlpha: number;
  speed: number;
  phase: number;
  crossFlare?: boolean;
}

interface ShootingStar {
  x: number;
  y: number;
  vx: number;
  vy: number;
  maxLength: number;
  life: number;
  maxLife: number;
}

const NIGHT_STARS: StarSpec[] = [
  // 중간 크기 십자 반짝임 별 (베들레헴의 별과 자연스럽게 어우러지는 별무리)
  { xRatio: 0.14, yRatio: 0.17, radius: 1.9, baseAlpha: 0.72, speed: 0.021, phase: 0.8, crossFlare: true },
  { xRatio: 0.34, yRatio: 0.11, radius: 1.7, baseAlpha: 0.65, speed: 0.017, phase: 2.5, crossFlare: true },
  { xRatio: 0.71, yRatio: 0.13, radius: 1.8, baseAlpha: 0.7, speed: 0.023, phase: 4.1, crossFlare: true },
  { xRatio: 0.82, yRatio: 0.31, radius: 1.65, baseAlpha: 0.62, speed: 0.019, phase: 1.4, crossFlare: true },

  // 은은한 배경 별들
  { xRatio: 0.05, yRatio: 0.23, radius: 1.0, baseAlpha: 0.48, speed: 0.022, phase: 0.4 },
  { xRatio: 0.09, yRatio: 0.12, radius: 1.25, baseAlpha: 0.58, speed: 0.018, phase: 1.7 },
  { xRatio: 0.19, yRatio: 0.29, radius: 0.9, baseAlpha: 0.4, speed: 0.025, phase: 3.3 },
  { xRatio: 0.23, yRatio: 0.11, radius: 1.35, baseAlpha: 0.6, speed: 0.026, phase: 2.9 },
  { xRatio: 0.28, yRatio: 0.22, radius: 0.85, baseAlpha: 0.38, speed: 0.015, phase: 4.1 },
  { xRatio: 0.39, yRatio: 0.19, radius: 1.15, baseAlpha: 0.48, speed: 0.02, phase: 5.2 },
  { xRatio: 0.44, yRatio: 0.08, radius: 1.0, baseAlpha: 0.45, speed: 0.024, phase: 0.9 },
  { xRatio: 0.49, yRatio: 0.25, radius: 0.85, baseAlpha: 0.36, speed: 0.016, phase: 2.1 },
  { xRatio: 0.55, yRatio: 0.14, radius: 1.3, baseAlpha: 0.58, speed: 0.019, phase: 2.3 },
  { xRatio: 0.61, yRatio: 0.27, radius: 0.95, baseAlpha: 0.42, speed: 0.021, phase: 4.6 },
  { xRatio: 0.65, yRatio: 0.09, radius: 1.05, baseAlpha: 0.46, speed: 0.025, phase: 3.6 },
  { xRatio: 0.74, yRatio: 0.23, radius: 1.15, baseAlpha: 0.52, speed: 0.017, phase: 4.8 },
  { xRatio: 0.78, yRatio: 0.09, radius: 1.0, baseAlpha: 0.48, speed: 0.022, phase: 0.3 },
  { xRatio: 0.85, yRatio: 0.11, radius: 1.3, baseAlpha: 0.62, speed: 0.02, phase: 1.9 },
  { xRatio: 0.91, yRatio: 0.27, radius: 0.95, baseAlpha: 0.44, speed: 0.023, phase: 3.1 },
  { xRatio: 0.95, yRatio: 0.18, radius: 1.1, baseAlpha: 0.5, speed: 0.016, phase: 5.5 },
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

const reducedMotionQuery = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(onStoreChange: () => void) {
  const mql = window.matchMedia(reducedMotionQuery);
  mql.addEventListener("change", onStoreChange);
  return () => mql.removeEventListener("change", onStoreChange);
}

function getReducedMotionSnapshot() {
  return window.matchMedia(reducedMotionQuery).matches;
}

function getReducedMotionServerSnapshot() {
  return false;
}

function createSnowParticles(width: number, height: number): SnowParticle[] {
  const count = width < 640 ? 58 : 96;
  const particles: SnowParticle[] = [];

  for (let i = 0; i < count; i++) {
    const layerRoll = i % 10;
    const isFar = layerRoll < 4;
    const isMid = layerRoll >= 4 && layerRoll < 8;

    const radius = isFar
      ? 1.2 + ((i * 7) % 10) * 0.1
      : isMid
        ? 2.3 + ((i * 11) % 10) * 0.16
        : 4.0 + ((i * 13) % 10) * 0.26;

    const speedY = isFar
      ? 0.35 + ((i * 3) % 10) * 0.03
      : isMid
        ? 0.68 + ((i * 5) % 10) * 0.045
        : 1.05 + ((i * 7) % 10) * 0.06;

    const opacity = isFar
      ? 0.35 + ((i * 3) % 5) * 0.05
      : isMid
        ? 0.58 + ((i * 5) % 5) * 0.05
        : 0.75 + ((i * 7) % 5) * 0.05;

    particles.push({
      index: i,
      x: ((i * 97.3) % 100) * (width / 100),
      y: ((i * 61.7) % 100) * (height / 100),
      radius,
      speedY,
      driftAmp: isFar ? 0.28 : isMid ? 0.48 : 0.75,
      driftFreq: isFar ? 0.008 : isMid ? 0.012 : 0.016,
      phase: i * 1.15,
      opacity,
      softEdge: isFar ? 0.45 : isMid ? 0.35 : 0.2,
      active: i / count <= 0.72,
    });
  }

  return particles;
}

/**
 * 히어로 섹션 컨테이너 래퍼 (설계안 B)
 * - 연말·성탄절 시즌(KST 12/15~12/31) 동안 겨울 밤하늘 테마 속성 부여
 */
export function HeroChristmasSection({ children }: { children: ReactNode }) {
  const isSeason = useIsChristmasSeason();

  return (
    <div
      data-christmas-night={isSeason ? "1" : undefined}
      className="relative flex min-h-[100dvh] items-center justify-center overflow-hidden bg-gradient-to-b from-[var(--color-primary)]/5 to-[var(--surface)] pt-22 pb-28 md:pt-18 md:pb-0"
    >
      {children}
    </div>
  );
}

/**
 * 히어로 섹션 연말·성탄절 분위기 레이어 (설계안 B)
 * - 깊은 겨울 밤하늘 + 다층 별무리 + 랜덤 주기의 유성
 * - 순백 3레이어 Canvas 눈송이 + 우상단 금빛 십자 별빛
 * - 하단 완만한 눈 언덕 & 소나무 실루엣 전환
 */
export function HeroChristmasAtmosphere() {
  const isSeason = useIsChristmasSeason();
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot,
  );
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const bethlehemRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isSeason || reducedMotion) return;

    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let width = container.clientWidth;
    let height = container.clientHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let particles = createSnowParticles(width, height);
    let rafId = 0;
    let isVisible = true;
    let tick = 0;
    let shootingStar: ShootingStar | null = null;
    // 첫 유성은 3~8초 사이 랜덤, 이후 9~22초 사이 랜덤 간격
    let nextShootingTick = 180 + Math.floor(Math.random() * 300);
    let twinkleTriggeredForCycle = false;
    let twinkleClearTimeout: ReturnType<typeof setTimeout> | null = null;

    const resize = () => {
      width = container.clientWidth;
      height = container.clientHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      particles = createSnowParticles(width, height);
    };

    const spawnShootingStar = () => {
      const startX = width * (0.52 + Math.random() * 0.38);
      const startY = height * (0.06 + Math.random() * 0.16);
      // 완만하고 고요한 각도 (9° ~ 19°)
      const angle = (9 + Math.random() * 10) * (Math.PI / 180);
      const speed = 7.5 + Math.random() * 3.0;
      shootingStar = {
        x: startX,
        y: startY,
        vx: -Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        maxLength: 115 + Math.random() * 50,
        life: 0,
        maxLife: 42 + Math.floor(Math.random() * 15),
      };
      nextShootingTick = tick + 540 + Math.floor(Math.random() * 780);
      twinkleTriggeredForCycle = false;
    };

    const drawParticle = (p: SnowParticle) => {
      const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.radius);
      grad.addColorStop(0, `rgba(255, 255, 255, ${p.opacity})`);
      grad.addColorStop(p.softEdge, `rgba(250, 253, 255, ${p.opacity * 0.72})`);
      grad.addColorStop(1, "rgba(255, 255, 255, 0)");

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
    };

    const drawFrame = () => {
      if (!isVisible) return;

      tick += 1;
      ctx.clearRect(0, 0, width, height);

      // 1. 고요하게 반짝이는 겨울 밤하늘 별무리
      for (const star of NIGHT_STARS) {
        const twinkle = 0.5 + 0.5 * Math.sin(tick * star.speed + star.phase);
        const alpha = star.baseAlpha * twinkle;
        const sx = star.xRatio * width;
        const sy = star.yRatio * height;

        if (star.crossFlare) {
          const rayLen = 4.5 + twinkle * 3.5;
          ctx.strokeStyle = `rgba(254, 243, 199, ${alpha * 0.75})`;
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.moveTo(sx - rayLen, sy);
          ctx.lineTo(sx + rayLen, sy);
          ctx.moveTo(sx, sy - rayLen * 1.25);
          ctx.lineTo(sx, sy + rayLen * 1.25);
          ctx.stroke();
        }

        ctx.fillStyle = `rgba(255, 250, 224, ${alpha})`;
        ctx.beginPath();
        ctx.arc(sx, sy, star.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2. 유성 발사 약 1.1초 전 베들레헴의 별 반짝임 신호 + 랜덤 주기 유성
      if (!twinkleTriggeredForCycle && tick >= nextShootingTick - 66) {
        twinkleTriggeredForCycle = true;
        const starEl = bethlehemRef.current;
        if (starEl) {
          starEl.classList.remove("is-twinkling");
          void starEl.offsetWidth;
          starEl.classList.add("is-twinkling");
          if (twinkleClearTimeout) clearTimeout(twinkleClearTimeout);
          twinkleClearTimeout = setTimeout(() => {
            starEl.classList.remove("is-twinkling");
          }, 2200);
        }
      }
      if (!shootingStar && tick >= nextShootingTick) {
        spawnShootingStar();
      }
      if (shootingStar) {
        const s = shootingStar;
        // 대기 저항에 따른 미세 감속 + 완만한 곡선
        s.vx *= 0.988;
        s.vy = s.vy * 0.988 + 0.022;
        s.x += s.vx;
        s.y += s.vy;
        s.life += 1;

        const progress = s.life / s.maxLife;
        const envelope =
          progress < 0.22
            ? progress / 0.22
            : Math.pow(Math.max(0, 1 - (progress - 0.22) / 0.78), 1.35);

        const currentLen = s.maxLength * (0.3 + 0.7 * envelope);
        const norm = Math.hypot(s.vx, s.vy) || 1;
        const dirX = s.vx / norm;
        const dirY = s.vy / norm;
        const tailX = s.x - dirX * currentLen;
        const tailY = s.y - dirY * currentLen;
        // 진행 방향의 수직 벡터로 뾰족한 테이퍼드 꼬리 생성
        const perpX = -dirY * 1.45 * envelope;
        const perpY = dirX * 1.45 * envelope;

        const trailGrad = ctx.createLinearGradient(tailX, tailY, s.x, s.y);
        trailGrad.addColorStop(0, "rgba(255, 250, 224, 0)");
        trailGrad.addColorStop(0.55, `rgba(254, 243, 199, ${envelope * 0.42})`);
        trailGrad.addColorStop(1, `rgba(255, 255, 255, ${envelope * 0.95})`);

        ctx.fillStyle = trailGrad;
        ctx.beginPath();
        ctx.moveTo(tailX, tailY);
        ctx.lineTo(s.x + perpX, s.y + perpY);
        ctx.lineTo(s.x - perpX, s.y - perpY);
        ctx.closePath();
        ctx.fill();

        // 은은한 머리 글로우
        const headGlow = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, 5.5);
        headGlow.addColorStop(0, `rgba(255, 255, 255, ${envelope * 0.95})`);
        headGlow.addColorStop(0.45, `rgba(254, 249, 195, ${envelope * 0.4})`);
        headGlow.addColorStop(1, "rgba(255, 255, 255, 0)");
        ctx.fillStyle = headGlow;
        ctx.beginPath();
        ctx.arc(s.x, s.y, 5.5, 0, Math.PI * 2);
        ctx.fill();

        if (s.life >= s.maxLife) {
          shootingStar = null;
        }
      }

      // 3. 시간(2중 사인파)에 따라 자연스럽게 강약이 변하는 눈의 양(0.38 ~ 1.0)
      const densityWave = 0.5 + 0.3 * Math.sin(tick * 0.0026) + 0.2 * Math.sin(tick * 0.0011 + 1.4);
      const snowDensity = Math.max(0.38, Math.min(1, densityWave));
      const windX = 0.08 + (snowDensity - 0.38) * 0.34;
      const totalParticles = particles.length;

      for (const p of particles) {
        if (!p.active) {
          // 밀도가 올라가면 상단에서 서서히 새 눈송이 합류
          if (p.index / totalParticles <= snowDensity && (tick + p.index) % 19 === 0) {
            p.active = true;
            p.y = -p.radius * 2;
            p.x = Math.random() * width;
          }
          continue;
        }

        p.y += p.speedY;
        p.x += windX + Math.sin(tick * p.driftFreq + p.phase) * p.driftAmp;

        if (p.y - p.radius > height) {
          if (p.index / totalParticles <= snowDensity) {
            p.y = -p.radius * 2;
            p.x = (p.x + width * 0.37) % width;
          } else {
            p.active = false;
            continue;
          }
        }
        if (p.x - p.radius > width) {
          p.x = -p.radius;
        } else if (p.x + p.radius < 0) {
          p.x = width + p.radius;
        }

        drawParticle(p);
      }

      rafId = requestAnimationFrame(drawFrame);
    };

    resize();

    const resizeObserver = new ResizeObserver(() => {
      resize();
    });
    resizeObserver.observe(container);

    const visibilityObserver = new IntersectionObserver(
      ([entry]) => {
        const nextVisible = Boolean(entry?.isIntersecting);
        if (nextVisible && !isVisible) {
          isVisible = true;
          rafId = requestAnimationFrame(drawFrame);
        } else if (!nextVisible && isVisible) {
          isVisible = false;
          cancelAnimationFrame(rafId);
        }
      },
      { threshold: 0.01 },
    );
    visibilityObserver.observe(container);

    rafId = requestAnimationFrame(drawFrame);

    return () => {
      cancelAnimationFrame(rafId);
      if (twinkleClearTimeout) clearTimeout(twinkleClearTimeout);
      resizeObserver.disconnect();
      visibilityObserver.disconnect();
    };
  }, [isSeason, reducedMotion]);

  if (!isSeason) return null;

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden transition-opacity duration-700 motion-reduce:transition-none"
    >
      {/* 깊고 차분한 겨울 밤하늘(서울본치과 엠블럼 네이비 계열) 오버레이 */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(180deg, #071633 0%, #092252 46%, #13377A 82%, #1E468F 100%)",
        }}
      />

      {/* 은은한 골드·달빛 성운 보케 */}
      <div
        className="absolute -top-20 left-[12%] h-72 w-72 rounded-full blur-3xl"
        style={{ background: "radial-gradient(circle, rgba(212, 184, 105, 0.16) 0%, transparent 70%)" }}
      />
      <div
        className="absolute bottom-12 right-[10%] h-80 w-80 rounded-full blur-3xl"
        style={{ background: "radial-gradient(circle, rgba(96, 165, 250, 0.14) 0%, transparent 70%)" }}
      />

      {!reducedMotion && (
        <canvas
          ref={canvasRef}
          className="absolute inset-0 h-full w-full"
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
        {/* 뒤쪽 안개빛 눈 언덕 */}
        <path
          d="M0 78C260 44 520 96 820 62C1080 34 1280 54 1440 42V120H0V78Z"
          fill="#E2EEFC"
          fillOpacity="0.22"
        />

        {/* 좌측 작은 소나무 실루엣 */}
        <g opacity="0.88">
          <path d="M96 58L82 86H110L96 58Z" fill="#0F295C" />
          <path d="M96 58L89 72L96 70L103 72L96 58Z" fill="#DCE9FA" fillOpacity="0.7" />
          <path d="M124 66L113 88H135L124 66Z" fill="#133370" />
          <path d="M124 66L119 77L124 75.5L129 77L124 66Z" fill="#DCE9FA" fillOpacity="0.65" />
        </g>

        {/* 우측 작은 소나무 실루엣 */}
        <g opacity="0.88">
          <path d="M1320 56L1306 86H1334L1320 56Z" fill="#0F295C" />
          <path d="M1320 56L1313 71L1320 69L1327 71L1320 56Z" fill="#DCE9FA" fillOpacity="0.7" />
          <path d="M1352 64L1340 88H1364L1352 64Z" fill="#133370" />
          <path d="M1352 64L1346.5 76L1352 74.5L1357.5 76L1352 64Z" fill="#DCE9FA" fillOpacity="0.65" />
        </g>

        {/* 앞쪽 순백 눈 언덕 (#greeting의 bg-[var(--surface)] #FFFFFF와 연결) */}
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
export function HeroChristmasBadge() {
  const isSeason = useIsChristmasSeason();

  if (!isSeason) return null;

  return (
    <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-[#D4B869]/45 bg-[#0B1E45]/75 px-3.5 py-1.5 text-xs font-medium text-[#FDE68A] shadow-sm backdrop-blur-sm sm:text-sm">
      <span className="h-1.5 w-1.5 rounded-full bg-[#F87171]" aria-hidden="true" />
      <span>따뜻한 성탄절 · 행복한 연말 보내세요</span>
      <span className="h-1.5 w-1.5 rounded-full bg-[#4ADE80]" aria-hidden="true" />
    </div>
  );
}

/**
 * 인사말 편지 카드 상단 골드 라인 중앙 호랑가시나무(홀리) 포인트
 */
export function GreetingChristmasTopAccent() {
  const isSeason = useIsChristmasSeason();

  if (!isSeason) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute -top-3 left-1/2 z-10 -translate-x-1/2 select-none"
    >
      <svg
        viewBox="0 0 72 30"
        className="h-7 w-16 drop-shadow-[0_1px_2px_rgba(0,0,0,0.08)]"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* 왼쪽 호랑가시나무(홀리) 잎 */}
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

        {/* 오른쪽 호랑가시나무(홀리) 잎 */}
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

        {/* 중앙 빨간 홀리 열매 3알 */}
        <circle cx="36" cy="12.5" r="3" fill="#B91C1C" />
        <circle cx="33.1" cy="16.6" r="2.7" fill="#991B1B" />
        <circle cx="38.9" cy="16.6" r="2.7" fill="#DC2626" />
        {/* 열매 하이라이트 */}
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
export function GreetingChristmasSeal() {
  const isSeason = useIsChristmasSeason();

  if (!isSeason) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none inline-flex select-none items-center gap-3 transition-opacity duration-700 motion-reduce:transition-none"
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

        {/* 불규칙한 봉랍 외곽 실루엣 */}
        <path
          d="M48 6C56.2 6 62 9.2 67.8 11.8C73.9 14.5 79.8 17.9 82.8 23.8C85.8 29.7 88 37.2 87.2 45.4C86.4 53.5 84 61.1 79.3 67.5C74.6 73.9 67.6 79.3 59.6 82.1C51.6 84.9 42.5 85.7 34.6 83C26.7 80.3 20.1 74.5 15.6 67.4C11.1 60.3 8.6 51.9 9.1 43.4C9.6 34.9 12.9 26.4 18.6 19.9C24.3 13.4 32.7 9.1 41.1 7.1C43.5 6.5 45.8 6 48 6Z"
          fill="url(#christmasWaxBurgundy)"
        />

        {/* 금박 이중 테두리 링 */}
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

        {/* 상단 작은 별 3개 */}
        <circle cx="48" cy="24.5" r="1.4" fill="#FEF08A" />
        <circle cx="41.5" cy="25.8" r="0.9" fill="#FDE68A" fillOpacity="0.85" />
        <circle cx="54.5" cy="25.8" r="0.9" fill="#FDE68A" fillOpacity="0.85" />

        {/* 중앙 크리스마스 트리 양각 */}
        <path
          d="M48 29L38.5 42H43.5L35.5 52.5H42L33.5 62H62.5L54 52.5H60.5L52.5 42H57.5L48 29Z"
          fill="url(#christmasGoldFoil)"
          fillOpacity="0.92"
        />
        {/* 트리 기둥 */}
        <rect x="45.8" y="62" width="4.4" height="5" rx="1" fill="#FDE68A" />

        {/* 하단 작은 별빛 양각 (모바일에서도 선명한 장식) */}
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

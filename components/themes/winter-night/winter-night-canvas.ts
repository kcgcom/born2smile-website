type SnowTier = 0 | 1 | 2;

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
  tier: SnowTier;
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

function createSnowSprites(): HTMLCanvasElement[] {
  const specs: Array<{ size: number; softEdge: number }> = [
    { size: 16, softEdge: 0.45 },
    { size: 24, softEdge: 0.35 },
    { size: 32, softEdge: 0.2 },
  ];

  return specs.map(({ size, softEdge }) => {
    const sprite = document.createElement("canvas");
    sprite.width = size;
    sprite.height = size;
    const sctx = sprite.getContext("2d");
    if (sctx) {
      const half = size / 2;
      const grad = sctx.createRadialGradient(half, half, 0, half, half, half);
      grad.addColorStop(0, "rgba(255, 255, 255, 1)");
      grad.addColorStop(softEdge, "rgba(250, 253, 255, 0.72)");
      grad.addColorStop(1, "rgba(255, 255, 255, 0)");
      sctx.fillStyle = grad;
      sctx.fillRect(0, 0, size, size);
    }
    return sprite;
  });
}

function createSnowParticles(width: number, height: number): SnowParticle[] {
  const count = width < 640 ? 38 : 68;
  const particles: SnowParticle[] = [];

  for (let i = 0; i < count; i++) {
    const layerRoll = i % 10;
    const isFar = layerRoll < 4;
    const isMid = layerRoll >= 4 && layerRoll < 8;
    const tier: SnowTier = isFar ? 0 : isMid ? 1 : 2;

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
      tier,
      active: i / count <= 0.72,
    });
  }

  return particles;
}

export function mountWinterNightCanvas({
  container,
  canvas,
  getBethlehemEl,
}: {
  container: HTMLDivElement;
  canvas: HTMLCanvasElement;
  getBethlehemEl: () => HTMLDivElement | null;
}): () => void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};

  const snowSprites = createSnowSprites();
  let width = container.clientWidth;
  let height = container.clientHeight;
  let dpr = Math.min(window.devicePixelRatio || 1, 1.25);
  let particles = createSnowParticles(width, height);
  let rafId = 0;
  let idleId: number | null = null;
  let startTimeout: ReturnType<typeof setTimeout> | null = null;
  let started = false;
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
    dpr = Math.min(window.devicePixelRatio || 1, 1.25);
    canvas.width = Math.max(1, Math.floor(width * dpr));
    canvas.height = Math.max(1, Math.floor(height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    particles = createSnowParticles(width, height);
    if (started && isVisible && width > 0 && height > 0 && rafId === 0) {
      rafId = requestAnimationFrame(drawFrame);
    }
  };

  const spawnShootingStar = () => {
    const startX = width * (0.52 + Math.random() * 0.38);
    const startY = height * (0.06 + Math.random() * 0.16);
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
    const sprite = snowSprites[p.tier];
    const diameter = p.radius * 2;
    ctx.globalAlpha = p.opacity;
    ctx.drawImage(sprite, p.x - p.radius, p.y - p.radius, diameter, diameter);
  };

  const drawFrame = () => {
    rafId = 0;
    if (!isVisible || width <= 0 || height <= 0) return;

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
      const starEl = getBethlehemEl();
      if (starEl) {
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

    // 3. 시간에 따라 강약이 변하는 눈의 양(0.38 ~ 1.0)
    const densityWave = 0.5 + 0.3 * Math.sin(tick * 0.0026) + 0.2 * Math.sin(tick * 0.0011 + 1.4);
    const snowDensity = Math.max(0.38, Math.min(1, densityWave));
    const windX = 0.08 + (snowDensity - 0.38) * 0.34;
    const totalParticles = particles.length;

    for (const p of particles) {
      if (!p.active) {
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
    ctx.globalAlpha = 1;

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
        if (started && width > 0 && height > 0 && rafId === 0) {
          rafId = requestAnimationFrame(drawFrame);
        }
      } else if (!nextVisible && isVisible) {
        isVisible = false;
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    },
    { threshold: 0.01 },
  );
  visibilityObserver.observe(container);

  const startAnimation = () => {
    if (started) return;
    started = true;
    canvas.dataset.ready = "true";
    if (isVisible && width > 0 && height > 0 && rafId === 0) {
      rafId = requestAnimationFrame(drawFrame);
    }
  };

  if ("requestIdleCallback" in window) {
    idleId = window.requestIdleCallback(startAnimation, { timeout: 1200 });
  } else {
    startTimeout = setTimeout(startAnimation, 400);
  }

  return () => {
    cancelAnimationFrame(rafId);
    if (idleId !== null && "cancelIdleCallback" in window) {
      window.cancelIdleCallback(idleId);
    }
    if (startTimeout) clearTimeout(startTimeout);
    if (twinkleClearTimeout) clearTimeout(twinkleClearTimeout);
    delete canvas.dataset.ready;
    resizeObserver.disconnect();
    visibilityObserver.disconnect();
  };
}

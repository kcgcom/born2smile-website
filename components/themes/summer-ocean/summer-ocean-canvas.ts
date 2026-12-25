interface GlintSpec {
  xRatio: number;
  yRatio: number;
  width: number;
  height: number;
  baseAlpha: number;
  speed: number;
  phase: number;
  sparkle: boolean;
}

interface SunBokeh {
  x: number;
  y: number;
  radius: number;
  speedY: number;
  driftAmp: number;
  driftFreq: number;
  phase: number;
  opacity: number;
  warm: boolean;
}

const WATER_GLINTS: GlintSpec[] = [
  { xRatio: 0.12, yRatio: 0.72, width: 22, height: 3.2, baseAlpha: 0.58, speed: 0.024, phase: 0.4, sparkle: false },
  { xRatio: 0.21, yRatio: 0.79, width: 30, height: 3.6, baseAlpha: 0.68, speed: 0.019, phase: 1.7, sparkle: true },
  { xRatio: 0.29, yRatio: 0.68, width: 18, height: 2.6, baseAlpha: 0.52, speed: 0.027, phase: 2.9, sparkle: false },
  { xRatio: 0.37, yRatio: 0.83, width: 28, height: 3.5, baseAlpha: 0.64, speed: 0.021, phase: 4.1, sparkle: false },
  { xRatio: 0.46, yRatio: 0.75, width: 34, height: 3.8, baseAlpha: 0.72, speed: 0.018, phase: 0.9, sparkle: true },
  { xRatio: 0.54, yRatio: 0.86, width: 24, height: 3.0, baseAlpha: 0.55, speed: 0.025, phase: 2.2, sparkle: false },
  { xRatio: 0.63, yRatio: 0.71, width: 26, height: 3.2, baseAlpha: 0.62, speed: 0.022, phase: 3.6, sparkle: true },
  { xRatio: 0.72, yRatio: 0.81, width: 32, height: 3.6, baseAlpha: 0.7, speed: 0.02, phase: 5.0, sparkle: false },
  { xRatio: 0.81, yRatio: 0.74, width: 24, height: 3.0, baseAlpha: 0.64, speed: 0.023, phase: 1.3, sparkle: true },
  { xRatio: 0.89, yRatio: 0.84, width: 20, height: 2.8, baseAlpha: 0.54, speed: 0.026, phase: 4.6, sparkle: false },
  { xRatio: 0.16, yRatio: 0.87, width: 18, height: 2.6, baseAlpha: 0.5, speed: 0.028, phase: 3.1, sparkle: false },
  { xRatio: 0.41, yRatio: 0.66, width: 16, height: 2.4, baseAlpha: 0.48, speed: 0.024, phase: 5.5, sparkle: false },
  { xRatio: 0.59, yRatio: 0.67, width: 20, height: 2.5, baseAlpha: 0.5, speed: 0.021, phase: 1.9, sparkle: false },
  { xRatio: 0.77, yRatio: 0.69, width: 18, height: 2.4, baseAlpha: 0.48, speed: 0.025, phase: 2.7, sparkle: false },
];

function createBokehSprites(): { cool: HTMLCanvasElement; warm: HTMLCanvasElement } {
  const make = (inner: string, mid: string) => {
    const sprite = document.createElement("canvas");
    sprite.width = 48;
    sprite.height = 48;
    const sctx = sprite.getContext("2d");
    if (sctx) {
      const grad = sctx.createRadialGradient(24, 24, 0, 24, 24, 24);
      grad.addColorStop(0, inner);
      grad.addColorStop(0.55, mid);
      grad.addColorStop(1, "rgba(255, 255, 255, 0)");
      sctx.fillStyle = grad;
      sctx.fillRect(0, 0, 48, 48);
    }
    return sprite;
  };

  return {
    cool: make("rgba(255, 255, 255, 0.9)", "rgba(186, 230, 253, 0.35)"),
    warm: make("rgba(255, 253, 235, 0.92)", "rgba(254, 240, 138, 0.3)"),
  };
}

function createBokehParticles(width: number, height: number): SunBokeh[] {
  const count = width < 640 ? 12 : 20;
  const particles: SunBokeh[] = [];

  for (let i = 0; i < count; i++) {
    particles.push({
      x: ((i * 73.1) % 100) * (width / 100),
      y: ((i * 49.7) % 100) * (height / 100),
      radius: 8 + ((i * 5) % 14),
      speedY: -(0.14 + ((i * 3) % 5) * 0.045),
      driftAmp: 0.18 + ((i * 2) % 4) * 0.08,
      driftFreq: 0.008 + (i % 4) * 0.0025,
      phase: i * 1.4,
      opacity: 0.24 + ((i * 3) % 5) * 0.055,
      warm: i % 3 === 0,
    });
  }

  return particles;
}

export function mountSummerOceanCanvas({
  container,
  canvas,
}: {
  container: HTMLDivElement;
  canvas: HTMLCanvasElement;
}): () => void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};

  const sprites = createBokehSprites();
  let width = container.clientWidth;
  let height = container.clientHeight;
  let dpr = Math.min(window.devicePixelRatio || 1, 1.25);
  let particles = createBokehParticles(width, height);
  let rafId = 0;
  let idleId: number | null = null;
  let startTimeout: ReturnType<typeof setTimeout> | null = null;
  let started = false;
  let isVisible = true;
  let tick = 0;

  const resize = () => {
    width = container.clientWidth;
    height = container.clientHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 1.25);
    canvas.width = Math.max(1, Math.floor(width * dpr));
    canvas.height = Math.max(1, Math.floor(height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    particles = createBokehParticles(width, height);
    if (started && isVisible && width > 0 && height > 0 && rafId === 0) {
      rafId = requestAnimationFrame(drawFrame);
    }
  };

  const drawFrame = () => {
    rafId = 0;
    if (!isVisible || width <= 0 || height <= 0) return;

    tick += 1;
    ctx.clearRect(0, 0, width, height);

    // 1. 맑은 여름 햇살 보케 (아주 천천히 떠오르는 빛망울)
    for (const p of particles) {
      p.y += p.speedY;
      p.x += Math.sin(tick * p.driftFreq + p.phase) * p.driftAmp;

      if (p.y + p.radius < 0) {
        p.y = height + p.radius;
        p.x = ((p.x + width * 0.37) % width + width) % width;
      }
      if (p.x + p.radius < 0) p.x = width + p.radius;
      else if (p.x - p.radius > width) p.x = -p.radius;

      const pulse = 0.72 + 0.28 * Math.sin(tick * 0.018 + p.phase);
      const sprite = p.warm ? sprites.warm : sprites.cool;
      const d = p.radius * 2;
      ctx.globalAlpha = p.opacity * pulse;
      ctx.drawImage(sprite, p.x - p.radius, p.y - p.radius, d, d);
    }
    ctx.globalAlpha = 1;

    // 2. 하단 수면 위로 반짝이는 바다 윤슬 (다이아몬드·타원 빛 반사)
    for (const g of WATER_GLINTS) {
      const wave = 0.5 + 0.5 * Math.sin(tick * g.speed + g.phase);
      const shimmer = wave * wave;
      const alpha = Math.min(1, g.baseAlpha * (0.35 + 0.95 * shimmer));
      const gx = g.xRatio * width + Math.sin(tick * 0.01 + g.phase) * 6;
      const gy = g.yRatio * height;
      const rw = g.width * (0.85 + 0.5 * shimmer);
      const rh = g.height * 1.15;

      const grad = ctx.createLinearGradient(gx - rw, gy, gx + rw, gy);
      grad.addColorStop(0, "rgba(255, 255, 255, 0)");
      grad.addColorStop(0.5, `rgba(255, 255, 255, ${alpha})`);
      grad.addColorStop(1, "rgba(255, 255, 255, 0)");

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(gx, gy, rw, rh, 0, 0, Math.PI * 2);
      ctx.fill();

      if (g.sparkle && shimmer > 0.45) {
        const starAlpha = ((shimmer - 0.45) / 0.55) * 0.95;
        const ray = 6 + shimmer * 7;
        ctx.strokeStyle = `rgba(255, 255, 255, ${starAlpha})`;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(gx - ray, gy);
        ctx.lineTo(gx + ray, gy);
        ctx.moveTo(gx, gy - ray * 0.85);
        ctx.lineTo(gx, gy + ray * 0.85);
        ctx.stroke();
      }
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
    delete canvas.dataset.ready;
    resizeObserver.disconnect();
    visibilityObserver.disconnect();
  };
}

type PetalTier = 0 | 1 | 2;

interface PetalParticle {
  index: number;
  x: number;
  y: number;
  size: number;
  speedY: number;
  windBias: number;
  driftAmp: number;
  driftFreq: number;
  phase: number;
  rotation: number;
  rotationSpeed: number;
  tumblePhase: number;
  tumbleSpeed: number;
  opacity: number;
  tier: PetalTier;
}

/**
 * 3단계 벚꽃잎 스프라이트(오프스크린 캔버스)를 미리 생성해 매 프레임 drawImage로 가볍게 렌더링한다.
 */
function createPetalSprites(): HTMLCanvasElement[] {
  const palettes: Array<{ base: string; tip: string; size: number }> = [
    { base: "#FDE7EF", tip: "#F8C3D4", size: 22 },
    { base: "#FCE0EA", tip: "#F5ADC4", size: 28 },
    { base: "#FFF1F5", tip: "#F7B9CE", size: 34 },
  ];

  return palettes.map(({ base, tip, size }) => {
    const sprite = document.createElement("canvas");
    sprite.width = size;
    sprite.height = size;
    const sctx = sprite.getContext("2d");
    if (sctx) {
      const cx = size / 2;
      const cy = size / 2;
      const rx = size * 0.34;
      const ry = size * 0.44;
      const grad = sctx.createLinearGradient(cx, cy - ry, cx, cy + ry);
      grad.addColorStop(0, tip);
      grad.addColorStop(0.55, base);
      grad.addColorStop(1, "#FFF8FA");

      sctx.fillStyle = grad;
      sctx.beginPath();
      // 벚꽃잎 특유의 끝부분 미세한 갈라짐(notch) 실루엣
      sctx.moveTo(cx, cy + ry * 0.85);
      sctx.bezierCurveTo(cx - rx * 1.15, cy + ry * 0.35, cx - rx * 1.05, cy - ry * 0.65, cx - rx * 0.28, cy - ry * 0.92);
      sctx.lineTo(cx, cy - ry * 0.62);
      sctx.lineTo(cx + rx * 0.28, cy - ry * 0.92);
      sctx.bezierCurveTo(cx + rx * 1.05, cy - ry * 0.65, cx + rx * 1.15, cy + ry * 0.35, cx, cy + ry * 0.85);
      sctx.closePath();
      sctx.fill();
    }
    return sprite;
  });
}

function createPetalParticles(width: number, height: number): PetalParticle[] {
  const count = width < 640 ? 18 : 30;
  const particles: PetalParticle[] = [];

  for (let i = 0; i < count; i++) {
    const roll = i % 10;
    const tier: PetalTier = roll < 4 ? 0 : roll < 8 ? 1 : 2;
    const size =
      tier === 0
        ? 8 + ((i * 5) % 4)
        : tier === 1
          ? 12 + ((i * 7) % 5)
          : 16 + ((i * 3) % 5);

    const speedY =
      tier === 0
        ? 0.32 + ((i * 3) % 6) * 0.03
        : tier === 1
          ? 0.52 + ((i * 5) % 6) * 0.04
          : 0.72 + ((i * 7) % 6) * 0.045;

    const opacity =
      tier === 0
        ? 0.42 + ((i * 3) % 4) * 0.05
        : tier === 1
          ? 0.62 + ((i * 5) % 4) * 0.05
          : 0.78 + ((i * 3) % 4) * 0.04;

    particles.push({
      index: i,
      x: ((i * 89.7) % 100) * (width / 100),
      y: ((i * 57.3) % 100) * (height / 100),
      size,
      speedY,
      windBias: tier === 0 ? -0.18 : tier === 1 ? -0.3 : -0.42,
      driftAmp: tier === 0 ? 0.26 : tier === 1 ? 0.44 : 0.62,
      driftFreq: tier === 0 ? 0.011 : tier === 1 ? 0.015 : 0.019,
      phase: i * 1.37,
      rotation: (i * 0.9) % (Math.PI * 2),
      rotationSpeed: (i % 2 === 0 ? 1 : -1) * (0.008 + (i % 5) * 0.0025),
      tumblePhase: i * 0.85,
      tumbleSpeed: 0.016 + (i % 4) * 0.004,
      opacity,
      tier,
    });
  }

  return particles;
}

export function mountSpringBlossomCanvas({
  container,
  canvas,
}: {
  container: HTMLDivElement;
  canvas: HTMLCanvasElement;
}): () => void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};

  const sprites = createPetalSprites();
  let width = container.clientWidth;
  let height = container.clientHeight;
  let dpr = Math.min(window.devicePixelRatio || 1, 1.25);
  let particles = createPetalParticles(width, height);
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
    particles = createPetalParticles(width, height);
    if (started && isVisible && width > 0 && height > 0 && rafId === 0) {
      rafId = requestAnimationFrame(drawFrame);
    }
  };

  const drawFrame = () => {
    rafId = 0;
    if (!isVisible || width <= 0 || height <= 0) return;

    tick += 1;
    ctx.clearRect(0, 0, width, height);

    // 부드러운 봄바람 강약 변화
    const breeze = Math.sin(tick * 0.004) * 0.25;

    for (const p of particles) {
      p.y += p.speedY;
      p.x += p.windBias + breeze + Math.sin(tick * p.driftFreq + p.phase) * p.driftAmp;
      p.rotation += p.rotationSpeed;
      p.tumblePhase += p.tumbleSpeed;

      if (p.y - p.size > height) {
        p.y = -p.size;
        p.x = ((p.x + width * 0.43) % width + width) % width;
      }
      if (p.x + p.size < 0) {
        p.x = width + p.size;
      } else if (p.x - p.size > width) {
        p.x = -p.size;
      }

      const sprite = sprites[p.tier];
      const scaleX = 0.45 + 0.55 * Math.abs(Math.cos(p.tumblePhase));

      ctx.save();
      ctx.globalAlpha = p.opacity;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.scale(scaleX, 1);
      ctx.drawImage(sprite, -p.size / 2, -p.size / 2, p.size, p.size);
      ctx.restore();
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

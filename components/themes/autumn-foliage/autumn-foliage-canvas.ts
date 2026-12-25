type LeafSpriteIndex = 0 | 1 | 2 | 3;

interface LeafParticle {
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
  spriteIndex: LeafSpriteIndex;
}

function drawGinkgoSprite(base: string, edge: string, size: number): HTMLCanvasElement {
  const sprite = document.createElement("canvas");
  sprite.width = size;
  sprite.height = size;
  const sctx = sprite.getContext("2d");
  if (sctx) {
    const cx = size / 2;
    const cy = size / 2;
    const r = size * 0.4;
    const grad = sctx.createLinearGradient(cx, cy - r, cx, cy + r);
    grad.addColorStop(0, edge);
    grad.addColorStop(0.65, base);
    grad.addColorStop(1, "#C98B28");

    sctx.fillStyle = grad;
    sctx.beginPath();
    sctx.moveTo(cx, cy + r * 0.72);
    sctx.bezierCurveTo(cx - r * 0.9, cy + r * 0.15, cx - r * 1.05, cy - r * 0.55, cx - r * 0.18, cy - r * 0.92);
    sctx.lineTo(cx, cy - r * 0.48);
    sctx.lineTo(cx + r * 0.18, cy - r * 0.92);
    sctx.bezierCurveTo(cx + r * 1.05, cy - r * 0.55, cx + r * 0.9, cy + r * 0.15, cx, cy + r * 0.72);
    sctx.closePath();
    sctx.fill();

    sctx.strokeStyle = "#A36B1C";
    sctx.lineWidth = 1.2;
    sctx.beginPath();
    sctx.moveTo(cx, cy + r * 0.65);
    sctx.lineTo(cx, cy + r * 0.98);
    sctx.stroke();
  }
  return sprite;
}

function drawMapleSprite(base: string, tip: string, size: number): HTMLCanvasElement {
  const sprite = document.createElement("canvas");
  sprite.width = size;
  sprite.height = size;
  const sctx = sprite.getContext("2d");
  if (sctx) {
    const cx = size / 2;
    const cy = size / 2;
    const s = size * 0.42;
    const grad = sctx.createLinearGradient(cx, cy - s, cx, cy + s);
    grad.addColorStop(0, tip);
    grad.addColorStop(0.6, base);
    grad.addColorStop(1, "#8C2D19");

    sctx.fillStyle = grad;
    sctx.beginPath();
    sctx.moveTo(cx, cy - s);
    sctx.lineTo(cx + s * 0.22, cy - s * 0.38);
    sctx.lineTo(cx + s * 0.88, cy - s * 0.44);
    sctx.lineTo(cx + s * 0.44, cy + s * 0.04);
    sctx.lineTo(cx + s * 0.76, cy + s * 0.42);
    sctx.lineTo(cx + s * 0.18, cy + s * 0.36);
    sctx.lineTo(cx, cy + s * 0.68);
    sctx.lineTo(cx - s * 0.18, cy + s * 0.36);
    sctx.lineTo(cx - s * 0.76, cy + s * 0.42);
    sctx.lineTo(cx - s * 0.44, cy + s * 0.04);
    sctx.lineTo(cx - s * 0.88, cy - s * 0.44);
    sctx.lineTo(cx - s * 0.22, cy - s * 0.38);
    sctx.closePath();
    sctx.fill();

    sctx.strokeStyle = "#7C2D12";
    sctx.lineWidth = 1.1;
    sctx.beginPath();
    sctx.moveTo(cx, cy + s * 0.56);
    sctx.lineTo(cx, cy + s * 0.96);
    sctx.stroke();
  }
  return sprite;
}

function createLeafSprites(): HTMLCanvasElement[] {
  return [
    drawGinkgoSprite("#F4C44E", "#FDE68A", 32),
    drawGinkgoSprite("#E8AA3A", "#F8D568", 28),
    drawMapleSprite("#D96B38", "#F59E56", 34),
    drawMapleSprite("#BA442A", "#E26D47", 30),
  ];
}

function createLeafParticles(width: number, height: number): LeafParticle[] {
  const count = width < 640 ? 16 : 26;
  const particles: LeafParticle[] = [];

  for (let i = 0; i < count; i++) {
    const spriteIndex = (i % 4) as LeafSpriteIndex;
    const tier = i % 3;
    const size =
      tier === 0
        ? 11 + ((i * 3) % 4)
        : tier === 1
          ? 15 + ((i * 5) % 5)
          : 20 + ((i * 7) % 5);

    const speedY =
      tier === 0
        ? 0.34 + ((i * 3) % 5) * 0.035
        : tier === 1
          ? 0.52 + ((i * 5) % 5) * 0.04
          : 0.72 + ((i * 7) % 5) * 0.045;

    const opacity =
      tier === 0
        ? 0.44 + ((i * 3) % 4) * 0.05
        : tier === 1
          ? 0.62 + ((i * 5) % 4) * 0.05
          : 0.78 + ((i * 3) % 4) * 0.04;

    particles.push({
      index: i,
      x: ((i * 83.4) % 100) * (width / 100),
      y: ((i * 53.9) % 100) * (height / 100),
      size,
      speedY,
      windBias: tier === 0 ? -0.15 : tier === 1 ? -0.26 : -0.36,
      driftAmp: tier === 0 ? 0.3 : tier === 1 ? 0.5 : 0.68,
      driftFreq: tier === 0 ? 0.01 : tier === 1 ? 0.014 : 0.018,
      phase: i * 1.29,
      rotation: (i * 0.85) % (Math.PI * 2),
      rotationSpeed: (i % 2 === 0 ? 1 : -1) * (0.007 + (i % 5) * 0.0022),
      tumblePhase: i * 0.92,
      tumbleSpeed: 0.015 + (i % 4) * 0.0035,
      opacity,
      spriteIndex,
    });
  }

  return particles;
}

export function mountAutumnFoliageCanvas({
  container,
  canvas,
}: {
  container: HTMLDivElement;
  canvas: HTMLCanvasElement;
}): () => void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};

  const sprites = createLeafSprites();
  let width = container.clientWidth;
  let height = container.clientHeight;
  let dpr = Math.min(window.devicePixelRatio || 1, 1.25);
  let particles = createLeafParticles(width, height);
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
    particles = createLeafParticles(width, height);
    if (started && isVisible && width > 0 && height > 0 && rafId === 0) {
      rafId = requestAnimationFrame(drawFrame);
    }
  };

  const drawFrame = () => {
    rafId = 0;
    if (!isVisible || width <= 0 || height <= 0) return;

    tick += 1;
    ctx.clearRect(0, 0, width, height);

    const breeze = Math.sin(tick * 0.0036) * 0.28;

    for (const p of particles) {
      p.y += p.speedY;
      p.x += p.windBias + breeze + Math.sin(tick * p.driftFreq + p.phase) * p.driftAmp;
      p.rotation += p.rotationSpeed;
      p.tumblePhase += p.tumbleSpeed;

      if (p.y - p.size > height) {
        p.y = -p.size;
        p.x = ((p.x + width * 0.41) % width + width) % width;
      }
      if (p.x + p.size < 0) {
        p.x = width + p.size;
      } else if (p.x - p.size > width) {
        p.x = -p.size;
      }

      const sprite = sprites[p.spriteIndex];
      const scaleX = 0.42 + 0.58 * Math.abs(Math.cos(p.tumblePhase));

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

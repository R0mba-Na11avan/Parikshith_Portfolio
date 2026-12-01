// Shared starfield for the hub: three depth layers that drift with the pointer (parallax) and
// twinkle. Every star in the sequence, from the photo to the black hole, sits on this one sky.

interface Star {
  x: number; // 0..1 of a field slightly larger than the screen (room to parallax)
  y: number;
  r: number;
  b: number; // base brightness
  tw: number; // twinkle phase
  tint: string;
  layer: number;
}

const LAYERS = [
  { depth: 6, density: 0.00022, r: [0.45, 0.85] },
  { depth: 16, density: 0.0001, r: [0.7, 1.15] },
  { depth: 34, density: 0.00003, r: [1.0, 1.7] },
];
const TINTS = ["255,255,255", "214,226,255", "255,240,222", "200,214,255"];

export function mountSky(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d")!;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let W = 0, H = 0, dpr = 1;
  let stars: Star[] = [];
  let seed = 9001;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

  const build = () => {
    seed = 9001;
    stars = [];
    LAYERS.forEach((L, layer) => {
      const n = Math.round(W * H * L.density);
      for (let i = 0; i < n; i++) {
        stars.push({
          x: rnd() * 1.1 - 0.05,
          y: rnd() * 1.1 - 0.05,
          r: L.r[0] + rnd() * (L.r[1] - L.r[0]),
          b: 0.35 + rnd() * 0.65,
          tw: rnd() * Math.PI * 2,
          tint: TINTS[Math.floor(rnd() * TINTS.length)],
          layer,
        });
      }
    });
  };
  const measure = () => {
    dpr = Math.min(devicePixelRatio || 1, 2);
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    build();
  };

  let px = 0, py = 0, tx = 0, ty = 0;
  if (!reduced) {
    addEventListener(
      "pointermove",
      (e) => {
        tx = (e.clientX / innerWidth) * 2 - 1;
        ty = (e.clientY / innerHeight) * 2 - 1;
      },
      { passive: true },
    );
  }

  const draw = (t: number) => {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    for (const s of stars) {
      const L = LAYERS[s.layer];
      const x = s.x * W - px * L.depth;
      const y = s.y * H - py * L.depth;
      const a = s.b * (0.72 + 0.28 * Math.sin(t * (0.6 + s.layer * 0.35) + s.tw));
      ctx.fillStyle = `rgba(${s.tint},${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x, y, s.r, 0, Math.PI * 2);
      ctx.fill();
      if (s.layer === 2) {
        // the nearest, brightest stars get a soft halo and faint diffraction spikes
        const g = ctx.createRadialGradient(x, y, 0, x, y, s.r * 5);
        g.addColorStop(0, `rgba(${s.tint},${(a * 0.35).toFixed(3)})`);
        g.addColorStop(1, `rgba(${s.tint},0)`);
        ctx.fillStyle = g;
        ctx.fillRect(x - s.r * 5, y - s.r * 5, s.r * 10, s.r * 10);
        ctx.strokeStyle = `rgba(${s.tint},${(a * 0.25).toFixed(3)})`;
        ctx.lineWidth = 0.6;
        ctx.beginPath();
        ctx.moveTo(x - s.r * 6, y);
        ctx.lineTo(x + s.r * 6, y);
        ctx.moveTo(x, y - s.r * 6);
        ctx.lineTo(x, y + s.r * 6);
        ctx.stroke();
      }
    }
  };

  measure();
  new ResizeObserver(() => {
    measure();
    draw(performance.now() / 1000);
  }).observe(canvas);
  draw(0);
  if (reduced) return;

  let visible = true, last = 0;
  new IntersectionObserver(([e]) => (visible = e.isIntersecting)).observe(canvas);
  const loop = (now: number) => {
    requestAnimationFrame(loop);
    if (!visible || document.hidden || now - last < 33) return;
    last = now;
    px += (tx - px) * 0.05;
    py += (ty - py) * 0.05;
    draw(now / 1000);
  };
  requestAnimationFrame(loop);
}

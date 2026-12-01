// Hub scroll sequence. Scroll position inside the pinned section is progress p in [0, 1]; every
// visual is a pure function of p, so scrolling back plays it in reverse. Nothing captures the wheel.
import outline from "../data/hero-outline.json";
import type { BlackHoleControl } from "./blackhole";

const START_ELEV = 1.5; // edge-on as the black hole forms
const END_ELEV = 8.5; // final hub view: matches the static black hole
const SEEN_KEY = "hub-seen";

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const seg = (p: number, a: number, b: number) => clamp((p - a) / (b - a));
const smooth = (t: number) => t * t * (3 - 2 * t);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

// Fourier series of the silhouette, largest terms first: [frequency, re, im] in photo-normalized units.
const C = outline.coeffs as [number, number, number][];
const STARS = outline.stars as [number, number][];
const PICK = STARS.reduce((best, s, i) => (s[1] < STARS[best][1] ? i : best), 0); // top of the head

function point(t: number, K: number): [number, number] {
  let x = 0, y = 0;
  const w = 2 * Math.PI * t;
  for (let k = 0; k < K; k++) {
    const [f, re, im] = C[k];
    const c = Math.cos(f * w), s = Math.sin(f * w);
    x += re * c - im * s;
    y += re * s + im * c;
  }
  return [x, y];
}

export function mountHub(section: HTMLElement) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return; // static layout stays
  section.classList.add("seq");

  const stage = section.querySelector<HTMLElement>(".stage")!;
  const photo = section.querySelector<HTMLElement>(".photo")!;
  const canvas = section.querySelector<HTMLCanvasElement>(".fx")!;
  const ctx = canvas.getContext("2d")!;
  const bhRoot = section.querySelector<HTMLElement & { bh?: BlackHoleControl }>("[data-bh]")!;
  const skip = section.querySelector<HTMLButtonElement>(".skip")!;
  let bh: BlackHoleControl | undefined = bhRoot.bh;
  bhRoot.addEventListener("bh:ready", (e) => (bh = (e as CustomEvent<BlackHoleControl>).detail));

  let W = 0, H = 0, dpr = 1;
  let rect = { x: 0, y: 0, w: 1, h: 1 };
  const measure = () => {
    dpr = Math.min(devicePixelRatio || 1, 2);
    W = stage.clientWidth;
    H = stage.clientHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    const s = stage.getBoundingClientRect(), r = photo.getBoundingClientRect();
    rect = { x: r.left - s.left, y: r.top - s.top, w: r.width, h: r.height };
  };

  const progress = () => {
    const r = section.getBoundingClientRect();
    return clamp(-r.top / Math.max(1, r.height - innerHeight));
  };
  const toScreen = (nx: number, ny: number): [number, number] => [rect.x + nx * rect.w, rect.y + ny * rect.h];

  const render = (p: number) => {
    const set = (k: string, v: number) => section.style.setProperty(k, v.toFixed(3));
    set("--hint", 1 - seg(p, 0, 0.04));
    set("--intro", 1 - seg(p, 0.08, 0.2));
    section.style.setProperty("--intro-shift", `${(seg(p, 0.08, 0.2) * 40).toFixed(1)}px`);
    set("--photo", 1 - smooth(seg(p, 0.13, 0.3)));
    set("--bh", smooth(seg(p, 0.7, 0.8)));
    set("--worlds", smooth(seg(p, 0.9, 0.98)));
    set("--skip", 1 - seg(p, 0.86, 0.92));
    section.classList.toggle("orbit-ready", p > 0.93);

    bh?.setActive(p > 0.66);
    bh?.setElevation(lerp(START_ELEV, END_ELEV, smooth(seg(p, 0.76, 0.95))));

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (p >= 0.8) return;

    // Zoom: the picked star travels to the center while everything scales up around it.
    const z = smooth(seg(p, 0.52, 0.64));
    const [sx, sy] = toScreen(...STARS[PICK]);
    const cx = W / 2, cy = H / 2;
    const scale = 1 + z * z * 14;
    const fx = lerp(sx, cx, z), fy = lerp(sy, cy, z);
    const X = (x: number, y: number): [number, number] => [fx + (x - sx) * scale, fy + (y - sy) * scale];

    // 1. Outline: traced by epicycles, then loses harmonics until it's a blob.
    const traceT = seg(p, 0.12, 0.3);
    const K = Math.max(1, Math.round(Math.exp(lerp(Math.log(C.length), 0, smooth(seg(p, 0.34, 0.5))))));
    const outlineA = seg(p, 0.12, 0.14) * (1 - seg(p, 0.46, 0.52)) * (1 - z);
    if (outlineA > 0 && traceT > 0) {
      const n = Math.max(2, Math.round(420 * traceT));
      ctx.beginPath();
      for (let i = 0; i <= n; i++) {
        const [nx, ny] = point((i / n) * traceT, K);
        const [x, y] = X(...toScreen(nx, ny));
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      if (traceT >= 1) ctx.closePath();
      ctx.strokeStyle = `rgba(255,255,255,${0.9 * outlineA})`;
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    // Epicycle arm while tracing: each circle rides on the previous one; the tip draws the outline.
    const armA = seg(p, 0.12, 0.15) * (1 - seg(p, 0.29, 0.33));
    if (armA > 0) {
      let x = 0, y = 0;
      const w = 2 * Math.PI * traceT;
      ctx.lineWidth = 1;
      for (let k = 0; k < 70; k++) {
        const [f, re, im] = C[k];
        const r = Math.hypot(re, im) * rect.w;
        const [ox, oy] = toScreen(x, y);
        if (k > 0 && r > 0.6) {
          ctx.beginPath();
          ctx.arc(ox, oy, r, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(255,255,255,${0.12 * armA})`;
          ctx.stroke();
        }
        const c = Math.cos(f * w), s = Math.sin(f * w);
        x += re * c - im * s;
        y += re * s + im * c;
        if (k > 0) {
          const [nx2, ny2] = toScreen(x, y);
          ctx.beginPath();
          ctx.moveTo(ox, oy);
          ctx.lineTo(nx2, ny2);
          ctx.strokeStyle = `rgba(255,255,255,${0.35 * armA})`;
          ctx.stroke();
        }
      }
      const [tx, ty] = toScreen(x, y);
      ctx.beginPath();
      ctx.arc(tx, ty, 3, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,255,255,${armA})`;
      ctx.fill();
    }

    // 2. Constellation: the outline dissolves into its sample points, faintly joined.
    const starA = seg(p, 0.3, 0.38);
    if (starA > 0) {
      const lineA = 0.22 * seg(p, 0.36, 0.44) * (1 - seg(p, 0.5, 0.56));
      if (lineA > 0) {
        ctx.beginPath();
        STARS.forEach(([nx, ny], i) => {
          const [x, y] = X(...toScreen(nx, ny));
          i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        });
        ctx.closePath();
        ctx.strokeStyle = `rgba(200,215,255,${lineA})`;
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
      STARS.forEach(([nx, ny], i) => {
        const picked = i === PICK;
        const a = starA * (picked ? 1 - seg(p, 0.66, 0.69) : 1 - z);
        if (a <= 0) return;
        const [x, y] = X(...toScreen(nx, ny));
        const r = picked ? lerp(2.2, 7, z) : 1.8;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r * 5);
        g.addColorStop(0, `rgba(255,255,255,${a})`);
        g.addColorStop(0.25, `rgba(210,225,255,${0.55 * a})`);
        g.addColorStop(1, "rgba(210,225,255,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r * 5, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    // 3. Supernova: a flash and a shock ring, then the core collapses to a black disk.
    const flash = seg(p, 0.63, 0.68) * (1 - seg(p, 0.68, 0.78));
    if (flash > 0) {
      const R = Math.hypot(W, H) * lerp(0.05, 0.75, Math.sqrt(seg(p, 0.63, 0.72)));
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
      g.addColorStop(0, `rgba(255,255,255,${flash})`);
      g.addColorStop(0.18, `rgba(235,240,255,${0.75 * flash})`);
      g.addColorStop(1, "rgba(235,240,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }
    const ring = seg(p, 0.65, 0.76);
    if (ring > 0 && ring < 1) {
      ctx.beginPath();
      ctx.arc(cx, cy, Math.hypot(W, H) * 0.55 * Math.sqrt(ring), 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255,255,255,${0.6 * (1 - ring)})`;
      ctx.lineWidth = lerp(10, 1, ring);
      ctx.stroke();
    }
    const core = seg(p, 0.68, 0.74);
    if (core > 0) {
      ctx.beginPath();
      ctx.arc(cx, cy, lerp(2, Math.min(W, H) * 0.09, smooth(core)), 0, Math.PI * 2);
      ctx.fillStyle = "#000";
      ctx.fill();
    }
  };

  let lastP = -1, raf = 0;
  const tick = () => {
    raf = 0;
    const p = progress();
    if (Math.abs(p - lastP) < 1e-4) return;
    lastP = p;
    render(p);
  };
  const request = () => (raf ||= requestAnimationFrame(tick));

  // Test hook: data-progress freezes the sequence at one moment (used for visual checks only).
  const fixed = section.dataset.progress;
  if (fixed !== undefined) {
    measure();
    const show = () => render(Number(fixed));
    show();
    bhRoot.addEventListener("bh:ready", () => requestAnimationFrame(show));
    new ResizeObserver(() => (measure(), show())).observe(stage);
    return;
  }

  measure();
  new ResizeObserver(() => {
    measure();
    lastP = -1;
    request();
  }).observe(stage);
  addEventListener("scroll", request, { passive: true });

  const end = () => section.offsetTop + section.offsetHeight - innerHeight;
  skip.addEventListener("click", () => {
    try {
      sessionStorage.setItem(SEEN_KEY, "1");
    } catch {}
    scrollTo({ top: end(), behavior: "auto" });
  });

  // Repeat visits in the same session land on the finished orbit (guardrail: skippable, short).
  let seen = false;
  try {
    seen = sessionStorage.getItem(SEEN_KEY) === "1";
  } catch {}
  if (seen && scrollY === 0 && !location.hash) scrollTo({ top: end(), behavior: "auto" });
  addEventListener("scroll", () => {
    if (progress() >= 0.99) {
      try {
        sessionStorage.setItem(SEEN_KEY, "1");
      } catch {}
    }
  }, { passive: true });

  request();
}

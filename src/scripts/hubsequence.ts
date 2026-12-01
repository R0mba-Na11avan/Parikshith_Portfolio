// Hub scroll sequence. Scroll position inside the pinned section sets a target progress p in [0, 1];
// the displayed progress glides toward it (so wheel steps don't jump), and when the visitor stops
// between chapters the page auto-plays to the next chapter in the direction they were going. Any
// wheel, touch, key or pointer input interrupts. The Fourier part (up to FREE_END) never auto-plays,
// so it can be paused anywhere; there the epicycles keep turning on the clock, tracing the outline
// at whatever harmonic count the scroll left it. Everything else is a pure function of progress,
// so scrolling back plays it in reverse.
//
// Story: photo → Fourier epicycles trace the outline → it slides to center and loses harmonics →
// the outline becomes a constellation → gravity pulls the stars into one star → it swells,
// implodes, goes supernova → a black hole forms edge-on, tilts, and the worlds settle into orbit.
import outline from "../data/hero-outline.json";
import type { BlackHoleControl } from "./blackhole";

const START_ELEV = 1.5;
const END_ELEV = 8.5;
const SEEN_KEY = "hub-seen";
const CHAPTERS = [0, 0.3, 0.48, 0.64, 0.8, 1];
// Small nudges away from the chapter you're resting on snap back to it; only a deliberate scroll
// past this distance moves on. The finished orbit is extra sticky, and nudges there don't even
// start un-tilting the black hole (a dead zone).
const STICK = 0.035;
const END_STICK = 0.08;
const N_STARS = 42;
const FREE_END = 0.48; // no chapter autoplay before here: the Fourier drawing scrubs freely
const LOOP_S = 14; // seconds per epicycle loop while idle
const ARM_CIRCLES = 70;
const K_MIN = 2; // down to the base harmonic (center + one circle): the stars ride a plain ellipse, then collapse

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const seg = (p: number, a: number, b: number) => clamp((p - a) / (b - a));
const smooth = (t: number) => t * t * (3 - 2 * t);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

const C = outline.coeffs as [number, number, number][];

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

// A real-looking star: hot core, blue-white halo, four long diffraction spikes and two faint diagonals.
function drawStar(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, a: number, spike: number) {
  if (a <= 0 || r <= 0) return;
  const halo = ctx.createRadialGradient(x, y, 0, x, y, r * 7);
  halo.addColorStop(0, `rgba(255,255,255,${a})`);
  halo.addColorStop(0.12, `rgba(235,242,255,${0.85 * a})`);
  halo.addColorStop(0.35, `rgba(190,210,255,${0.28 * a})`);
  halo.addColorStop(1, "rgba(190,210,255,0)");
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(x, y, r * 7, 0, Math.PI * 2);
  ctx.fill();
  const ray = (dx: number, dy: number, len: number, w: number, alpha: number) => {
    const g = ctx.createLinearGradient(x - dx * len, y - dy * len, x + dx * len, y + dy * len);
    g.addColorStop(0, "rgba(220,232,255,0)");
    g.addColorStop(0.5, `rgba(255,255,255,${alpha})`);
    g.addColorStop(1, "rgba(220,232,255,0)");
    ctx.strokeStyle = g;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x - dx * len, y - dy * len);
    ctx.lineTo(x + dx * len, y + dy * len);
    ctx.stroke();
  };
  ray(1, 0, spike, 1.4, 0.9 * a);
  ray(0, 1, spike, 1.4, 0.9 * a);
  ray(Math.SQRT1_2, Math.SQRT1_2, spike * 0.45, 0.8, 0.45 * a);
  ray(Math.SQRT1_2, -Math.SQRT1_2, spike * 0.45, 0.8, 0.45 * a);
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
  let photoRect = { x: 0, y: 0, w: 1, h: 1 };
  const measure = () => {
    dpr = Math.min(devicePixelRatio || 1, 2);
    W = stage.clientWidth;
    H = stage.clientHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    const s = stage.getBoundingClientRect(), r = photo.getBoundingClientRect();
    photoRect = { x: r.left - s.left, y: r.top - s.top, w: r.width, h: r.height };
  };

  const render = (p: number, now: number) => {
    const set = (k: string, v: number) => section.style.setProperty(k, v.toFixed(3));
    set("--hint", 1 - seg(p, 0, 0.03));
    set("--intro", 1 - seg(p, 0.05, 0.16));
    section.style.setProperty("--intro-shift", `${(seg(p, 0.05, 0.16) * 40).toFixed(1)}px`);
    set("--photo", 1 - smooth(seg(p, 0.12, 0.28)));
    set("--bh", smooth(seg(p, 0.73, 0.8)));
    set("--worlds", smooth(seg(p, 0.92, 0.99)));
    set("--skip", 1 - seg(p, 0.86, 0.92));
    section.classList.toggle("orbit-ready", p > 0.94);
    document.documentElement.classList.toggle("hub-playing", p > 0.02 && p < 0.94);
    bh?.setActive(p > 0.68);
    bh?.setElevation(lerp(START_ELEV, END_ELEV, smooth(seg(p, 0.8, 0.95))));

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (p >= 0.8) return;

    // The outline starts over the photo and slides to the center of the screen.
    const cx = W / 2, cy = H / 2;
    const slide = smooth(seg(p, 0.16, 0.32));
    const rect = {
      // land with the outline's center of mass (its DC Fourier term) on screen center
      x: lerp(photoRect.x, cx - C[0][1] * photoRect.w, slide),
      y: lerp(photoRect.y, cy - C[0][2] * photoRect.h, slide),
      w: photoRect.w,
      h: photoRect.h,
    };
    const S = (nx: number, ny: number): [number, number] => [rect.x + nx * rect.w, rect.y + ny * rect.h];
    const K = Math.max(K_MIN, Math.round(Math.exp(lerp(Math.log(C.length), Math.log(K_MIN), smooth(seg(p, 0.32, 0.46))))));

    // 1. Outline, traced by the epicycle arm. Scroll sets how much of the loop is drawn; the clock
    // turns the arm, so the drawn stretch runs from t0 (moves with time only) to the arm's tip.
    const trace = seg(p, 0.08, 0.28);
    const t0 = now / 1000 / LOOP_S;
    const tip = t0 + trace;
    const outlineA = seg(p, 0.08, 0.1) * (1 - seg(p, 0.44, 0.5));
    if (outlineA > 0 && trace > 0) {
      const n = Math.max(2, Math.round(480 * trace));
      ctx.beginPath();
      for (let i = 0; i <= n; i++) {
        const [x, y] = S(...point(t0 + (i / n) * trace, K));
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      if (trace >= 1) ctx.closePath();
      ctx.strokeStyle = `rgba(255,255,255,${0.9 * outlineA})`;
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
    // The arm stays through the harmonic loss, dropping its smallest circles as K falls.
    const armA = seg(p, 0.08, 0.11) * (1 - seg(p, 0.44, 0.5));
    if (armA > 0) {
      let x = 0, y = 0;
      const w = 2 * Math.PI * tip;
      ctx.lineWidth = 1;
      for (let k = 0; k < Math.min(K, ARM_CIRCLES); k++) {
        const [f, re, im] = C[k];
        const r = Math.hypot(re, im) * rect.w;
        const [ox, oy] = S(x, y);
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
          const [nx, ny] = S(x, y);
          ctx.beginPath();
          ctx.moveTo(ox, oy);
          ctx.lineTo(nx, ny);
          ctx.strokeStyle = `rgba(255,255,255,${0.35 * armA})`;
          ctx.stroke();
        }
      }
      // the circles too small to draw still move the pen; join the last circle to the true tip
      const [lx, ly] = S(x, y);
      const [tx, ty] = S(...point(tip, K));
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.lineTo(tx, ty);
      ctx.strokeStyle = `rgba(255,255,255,${0.35 * armA})`;
      ctx.stroke();
      drawStar(ctx, tx, ty, 1.6, armA, 9);
    }

    // 2. Constellation: stars sit on the (degrading) outline itself, then gravity pulls them in.
    const starA = seg(p, 0.3, 0.38);
    const e = smooth(seg(p, 0.5, 0.62)); // collapse
    if (starA > 0) {
      const pts: [number, number][] = [];
      for (let i = 0; i < N_STARS; i++) pts.push(S(...point(i / N_STARS, K)));
      const lineA = 0.22 * seg(p, 0.38, 0.44) * (1 - seg(p, 0.48, 0.53));
      if (lineA > 0) {
        ctx.beginPath();
        pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.closePath();
        ctx.strokeStyle = `rgba(200,215,255,${lineA})`;
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
      const at = (x: number, y: number, ee: number): [number, number] => {
        const dx = x - cx, dy = y - cy;
        const r = Math.hypot(dx, dy) * Math.pow(1 - ee, 1.6);
        const th = Math.atan2(dy, dx) + 2.6 * ee * ee;
        return [cx + r * Math.cos(th), cy + r * Math.sin(th)];
      };
      const fade = 1 - seg(e, 0.85, 1);
      for (const [x0, y0] of pts) {
        const [x, y] = at(x0, y0, e);
        if (e > 0.01 && e < 0.99) {
          // motion streak while falling in
          const [px, py] = at(x0, y0, Math.max(0, e - 0.06));
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(x, y);
          ctx.strokeStyle = `rgba(210,225,255,${0.35 * starA * fade})`;
          ctx.lineWidth = 1;
          ctx.stroke();
        }
        drawStar(ctx, x, y, 1.3 + e, starA * fade * 0.9, 5 + e * 6);
      }
    }

    // 3. The merged star: grows with infalling mass, swells, flickers, then implodes.
    const mass = smooth(seg(p, 0.52, 0.62));
    if (mass > 0 && p < 0.7) {
      const swell = 1 + 0.7 * smooth(seg(p, 0.62, 0.66));
      const implode = 1 - 0.96 * smooth(seg(p, 0.66, 0.695));
      const flicker = 1 + 0.06 * Math.sin(now / 90) * seg(p, 0.6, 0.66);
      const R = 9 * mass * swell * implode * flicker;
      const spike = R * 9 + 160 * smooth(seg(p, 0.66, 0.695));
      drawStar(ctx, cx, cy, R, Math.min(1, 0.4 + mass), spike);
    }

    // 4. Supernova: flash and shock ring; the core becomes a black disk as the hole fades in.
    const flash = seg(p, 0.69, 0.71) * (1 - seg(p, 0.71, 0.8));
    if (flash > 0) {
      const R = Math.hypot(W, H) * lerp(0.05, 0.75, Math.sqrt(seg(p, 0.69, 0.76)));
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
      g.addColorStop(0, `rgba(255,255,255,${flash})`);
      g.addColorStop(0.18, `rgba(235,240,255,${0.75 * flash})`);
      g.addColorStop(1, "rgba(235,240,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }
    const ring = seg(p, 0.69, 0.79);
    if (ring > 0 && ring < 1) {
      ctx.beginPath();
      ctx.arc(cx, cy, Math.hypot(W, H) * 0.55 * Math.sqrt(ring), 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255,255,255,${0.6 * (1 - ring)})`;
      ctx.lineWidth = lerp(10, 1, ring);
      ctx.stroke();
    }
    const core = seg(p, 0.71, 0.76);
    if (core > 0) {
      ctx.beginPath();
      ctx.arc(cx, cy, lerp(2, Math.min(W, H) * 0.09, smooth(core)), 0, Math.PI * 2);
      ctx.fillStyle = "#000";
      ctx.fill();
    }
  };

  // ---------- test hook: data-progress freezes one moment (visual checks only) ----------
  const fixed = section.dataset.progress;
  if (fixed !== undefined) {
    measure();
    const show = () => render(Number(fixed), 0);
    show();
    bhRoot.addEventListener("bh:ready", () => requestAnimationFrame(show));
    new ResizeObserver(() => (measure(), show())).observe(stage);
    return;
  }

  // ---------- scroll: smoothing + chapter autoplay ----------
  const range = () => Math.max(1, section.offsetHeight - innerHeight);
  const target = () => clamp((scrollY - section.offsetTop) / range());
  const scrollFor = (p: number) => section.offsetTop + p * range();

  let shown = target();
  let dir = 1;
  let lastUserScroll = 0, lastY = scrollY;
  let auto: { from: number; to: number; t0: number; dur: number } | null = null;
  let anchor = CHAPTERS.reduce((b, c) => (Math.abs(c - shown) < Math.abs(b - shown) ? c : b), 0);
  let programmatic = false;

  const stopAuto = () => (auto = null);
  for (const ev of ["wheel", "touchstart", "touchmove", "keydown", "pointerdown"] as const) {
    addEventListener(ev, stopAuto, { passive: true });
  }
  addEventListener(
    "scroll",
    () => {
      if (programmatic) return;
      const y = scrollY;
      if (y !== lastY) dir = y > lastY ? 1 : -1;
      lastY = y;
      lastUserScroll = performance.now();
    },
    { passive: true },
  );

  const nextChapter = (p: number, d: number) =>
    d > 0 ? CHAPTERS.find((c) => c > p + 0.004) : [...CHAPTERS].reverse().find((c) => c < p - 0.004);

  let visible = true;
  new IntersectionObserver(([en]) => (visible = en.isIntersecting), { threshold: 0 }).observe(section);

  let prevNow = performance.now();
  const loop = (now: number) => {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - prevNow) / 1000);
    prevNow = now;
    if (!visible || document.hidden) return;

    // Once the visitor pauses mid-chapter: a small nudge snaps back to the chapter they were
    // resting on; a deliberate scroll auto-plays on to the next chapter in that direction.
    const p = target();
    const resting = CHAPTERS.find((c) => Math.abs(c - p) < 0.004);
    if (resting !== undefined && !auto && now - lastUserScroll > 170) anchor = resting;
    if (!auto && now - lastUserScroll > 170 && p >= FREE_END && p < 0.999 && resting === undefined) {
      const stick = anchor === 1 ? END_STICK : STICK;
      const to = Math.abs(p - anchor) < stick ? anchor : nextChapter(p, dir);
      if (to !== undefined) {
        const dur = clamp((Math.abs(to - p) / 0.18) * 1100, 380, 1600);
        auto = { from: scrollY, to: scrollFor(to), t0: now, dur };
      }
    }
    if (auto) {
      const k = clamp((now - auto.t0) / auto.dur);
      const ease = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      programmatic = true;
      scrollTo(0, lerp(auto.from, auto.to, ease));
      lastY = scrollY;
      requestAnimationFrame(() => (programmatic = false));
      if (k >= 1) {
        auto = null;
        lastUserScroll = now;
      }
    }

    // Glide the displayed progress toward the scroll target (critically damped feel). Resting on
    // the finished orbit, small upward scrolls inside the dead zone don't change the picture.
    let goal = target();
    if (anchor === 1 && goal > 1 - END_STICK) goal = 1;
    shown += (goal - shown) * (1 - Math.exp(-dt * 9));
    render(shown, now);
  };

  measure();
  new ResizeObserver(measure).observe(stage);

  skip.addEventListener("click", () => {
    try {
      sessionStorage.setItem(SEEN_KEY, "1");
    } catch {}
    auto = null;
    scrollTo({ top: scrollFor(1), behavior: "auto" });
    shown = 1;
    anchor = 1;
  });

  // Repeat visits in the same session land on the finished orbit.
  let seen = false;
  try {
    seen = sessionStorage.getItem(SEEN_KEY) === "1";
  } catch {}
  if (seen && scrollY === 0 && !location.hash) {
    scrollTo({ top: scrollFor(1), behavior: "auto" });
    shown = 1;
    anchor = 1;
  }
  addEventListener(
    "scroll",
    () => {
      if (target() >= 0.99) {
        try {
          sessionStorage.setItem(SEEN_KEY, "1");
        } catch {}
      }
    },
    { passive: true },
  );

  requestAnimationFrame(loop);
}

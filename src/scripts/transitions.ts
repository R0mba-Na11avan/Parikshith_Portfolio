// World transitions from the hub: the clicked star is pulled to the center, then the world's act
// plays full-screen and ends on an exact frame; the destination page redraws that same frame over
// itself before its first paint and plays the world's reveal (src/scripts/reveal-core.js).
// Any click or key skips straight to the page (with a fast reveal). Reduced motion: plain links.

type World = "hardware" | "software" | "research" | "cv";

interface RevealCore {
  BG: Record<World, string>;
  ACCENT: Record<World, string>;
  u: {
    clamp: (x: number, a?: number, b?: number) => number;
    seg: (t: number, a: number, b: number) => number;
    smooth: (t: number) => number;
    easeIn: (t: number) => number;
    easeOut: (t: number) => number;
    lerp: (a: number, b: number, t: number) => number;
    rng: (seed: number) => () => number;
    hexA: (hex: string, a: number) => string;
  };
  sceneSoftware(ctx: CanvasRenderingContext2D, W: number, H: number, u: number, symbols: string[], t: number): void;
  sceneResearch(ctx: CanvasRenderingContext2D, W: number, H: number, u: number, morph?: number): void;
  sheet(ctx: CanvasRenderingContext2D, W: number, H: number, gridA: number): void;
}
declare global {
  interface Window {
    __reveal: RevealCore;
  }
}

const PULL = 0.45;
const ACT: Record<World, number> = { hardware: 1.4, software: 1.7, research: 1.6, cv: 1.2 };

function core() {
  return window.__reveal;
}

function glowStar(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, a = 1, spike = r * 8) {
  const { hexA } = core().u;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r * 7);
  g.addColorStop(0, `rgba(255,255,255,${a})`);
  g.addColorStop(0.15, hexA(color, 0.85 * a));
  g.addColorStop(1, hexA(color, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r * 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = `rgba(255,255,255,${0.7 * a})`;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(x - spike, y);
  ctx.lineTo(x + spike, y);
  ctx.moveTo(x, y - spike);
  ctx.lineTo(x, y + spike);
  ctx.stroke();
}

type Act = (ctx: CanvasRenderingContext2D, u: number, actSeconds: number) => void;

// ---------------------------------------------------------------------------------------------
// Hardware: extreme close-up. The anvil's face fills the bottom third, the hammer head half the
// screen. It strikes the glowing ingot, everything shatters into ember-edged shards, and what's
// left is a blank soldermask sheet (the page's background), which the page then laser-cuts.
// ---------------------------------------------------------------------------------------------
function makeHardware(W: number, H: number): Act {
  const { seg, easeIn, easeOut, lerp, rng, hexA } = core().u;
  const r = rng(42);
  const k = Math.min(W, H) / 820;
  const faceTop = H * 0.68;
  const ingotW = W * 0.13, ingotH = H * 0.055;
  const ix = W / 2, iy = faceTop - ingotH / 2;
  const hw = W * 0.46, hh = H * 0.42;
  const strikeBottom = faceTop - ingotH * 0.35;
  const HIT = 0.53, SHATTER = 0.56;

  // shards: each rect split into a jittered grid of quads that share corners
  type Shard = { pts: [number, number][]; c: [number, number]; vx: number; vy: number; spin: number; fill: string };
  const shatter = (x: number, y: number, w: number, h: number, nx: number, ny: number, fill: string): Shard[] => {
    const grid: [number, number][][] = [];
    for (let j = 0; j <= ny; j++) {
      grid.push([]);
      for (let i = 0; i <= nx; i++) {
        const jx = i > 0 && i < nx ? (r() - 0.5) * (w / nx) * 0.7 : 0;
        const jy = j > 0 && j < ny ? (r() - 0.5) * (h / ny) * 0.7 : 0;
        grid[j].push([x + (i / nx) * w + jx, y + (j / ny) * h + jy]);
      }
    }
    const out: Shard[] = [];
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const pts = [grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]];
        const c: [number, number] = [(pts[0][0] + pts[2][0]) / 2, (pts[0][1] + pts[2][1]) / 2];
        const dx = c[0] - ix, dy = c[1] - iy, d = Math.hypot(dx, dy) || 1;
        const sp = (500 + r() * 900) * k;
        out.push({ pts, c, vx: (dx / d) * sp + (r() - 0.5) * 200 * k, vy: (dy / d) * sp - r() * 400 * k, spin: (r() - 0.5) * 8, fill });
      }
    return out;
  };
  const shards = [...shatter(ix - hw / 2, strikeBottom - hh, hw, hh, 7, 5, "#1d1d1d"), ...shatter(0, faceTop, W, H - faceTop, 12, 3, "#161616")];
  const sparks = Array.from({ length: 220 }, () => {
    const ang = -Math.PI * (0.03 + r() * 0.94);
    const sp = (400 + r() * 1100) * k;
    return { vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, life: 0.35 + r() * 0.5, size: (1 + r() * 2.4) * k };
  });

  const face = (ctx: CanvasRenderingContext2D, rise: number) => {
    const y = faceTop + (1 - rise) * H * 0.4;
    const g = ctx.createLinearGradient(0, y, 0, H);
    g.addColorStop(0, "#2a2a2a");
    g.addColorStop(0.08, "#191919");
    g.addColorStop(1, "#0c0c0c");
    ctx.fillStyle = g;
    ctx.fillRect(0, y, W, H - y + 2);
    ctx.fillStyle = hexA("#d9824b", 0.55);
    ctx.fillRect(0, y, W, 2); // copper rim light on the face edge
  };
  const head = (ctx: CanvasRenderingContext2D, bottom: number, tilt: number, runeGlow: number) => {
    ctx.save();
    ctx.translate(ix, bottom - hh / 2);
    ctx.rotate(tilt);
    ctx.fillStyle = "#3b2a1b";
    ctx.fillRect(-hw * 0.06, -hh / 2 - H, hw * 0.12, H); // handle up and off screen
    const b = hh * 0.08;
    ctx.beginPath();
    ctx.moveTo(-hw / 2 + b, -hh / 2);
    ctx.lineTo(hw / 2 - b, -hh / 2);
    ctx.lineTo(hw / 2, -hh / 2 + b);
    ctx.lineTo(hw / 2, hh / 2 - b);
    ctx.lineTo(hw / 2 - b, hh / 2);
    ctx.lineTo(-hw / 2 + b, hh / 2);
    ctx.lineTo(-hw / 2, hh / 2 - b);
    ctx.lineTo(-hw / 2, -hh / 2 + b);
    ctx.closePath();
    const g = ctx.createLinearGradient(-hw / 2, 0, hw / 2, 0);
    g.addColorStop(0, "#141414");
    g.addColorStop(0.5, "#262626");
    g.addColorStop(1, "#141414");
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = hexA("#d9824b", 0.6);
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = hexA("#ff8a3d", 0.25 + 0.75 * runeGlow);
    ctx.shadowColor = "#ff8a3d";
    ctx.shadowBlur = 24 * runeGlow;
    ctx.font = `${Math.round(hh * 0.3)}px serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("ᚦ ᛗ ᚱ", 0, 0); // Elder Futhark runes
    ctx.restore();
  };

  return (ctx, u, secs) => {
    ctx.fillStyle = "#000";
    ctx.globalAlpha = Math.min(1, 0.92 + 0.08 * seg(u, 0, 0.08));
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;

    // screen shake on impact
    const shake = u > HIT ? 1 - seg(u, HIT, HIT + 0.14) : 0;
    ctx.save();
    if (shake > 0) ctx.translate((Math.sin(secs * 90) * 14 + Math.cos(secs * 53) * 6) * shake * k, Math.cos(secs * 77) * 12 * shake * k);

    if (u < SHATTER) {
      face(ctx, easeOut(seg(u, 0, 0.14)));
      // the star lands as an ingot and heats up
      const land = easeOut(seg(u, 0, 0.14));
      const heat = seg(u, 0.1, 0.5);
      if (land < 1) glowStar(ctx, ix, lerp(H / 2, iy, land), 7, "#d9824b", 1 - land);
      ctx.save();
      ctx.globalAlpha = land;
      ctx.shadowColor = "#ff8a3d";
      ctx.shadowBlur = 40 * (0.4 + heat);
      ctx.fillStyle = `rgb(255,${Math.round(110 + 90 * heat)},${Math.round(40 + 120 * heat)})`;
      ctx.beginPath();
      ctx.roundRect(ix - ingotW / 2, faceTop - ingotH, ingotW, ingotH, ingotH * 0.25);
      ctx.fill();
      ctx.restore();
      // the hammer descends into its raised position, then drops
      const enter = easeOut(seg(u, 0.1, 0.42));
      const drop = easeIn(seg(u, 0.44, HIT));
      const raised = H * 0.36;
      const bottom = u < 0.44 ? lerp(-0.08 * H, raised, enter) : lerp(raised, strikeBottom, drop);
      const tilt = u < 0.44 ? -0.06 * enter : -0.06 * (1 - drop);
      head(ctx, bottom, tilt, seg(u, 0.3, HIT));
    }

    if (u >= HIT) {
      const flash = 1 - seg(u, HIT, HIT + 0.1);
      if (flash > 0) {
        const g = ctx.createRadialGradient(ix, iy, 0, ix, iy, Math.hypot(W, H) * 0.6);
        g.addColorStop(0, `rgba(255,246,232,${flash})`);
        g.addColorStop(0.3, `rgba(255,150,70,${0.7 * flash})`);
        g.addColorStop(1, "rgba(255,120,40,0)");
        ctx.fillStyle = g;
        ctx.fillRect(-50, -50, W + 100, H + 100);
      }
      if (u >= SHATTER) {
        const s = (u - SHATTER) * ACT.hardware;
        const fade = 1 - seg(u, 0.75, 0.95);
        for (const sh of shards) {
          const ox = sh.vx * s, oy = sh.vy * s + 1100 * k * s * s;
          ctx.save();
          ctx.translate(sh.c[0] + ox, sh.c[1] + oy);
          ctx.rotate(sh.spin * s);
          ctx.beginPath();
          sh.pts.forEach(([px, py], i) => (i ? ctx.lineTo(px - sh.c[0], py - sh.c[1]) : ctx.moveTo(px - sh.c[0], py - sh.c[1])));
          ctx.closePath();
          ctx.globalAlpha = fade;
          ctx.fillStyle = sh.fill;
          ctx.fill();
          ctx.strokeStyle = `rgba(255,${Math.round(150 - 60 * seg(u, SHATTER, 0.9))},60,${(0.9 * fade).toFixed(3)})`;
          ctx.lineWidth = 1.6;
          ctx.stroke();
          ctx.restore();
        }
      }
      const st = (u - HIT) * ACT.hardware;
      for (const sp of sparks) {
        const f = st / sp.life;
        if (f >= 1) continue;
        const x = ix + sp.vx * st, y = iy + sp.vy * st + 900 * k * st * st;
        ctx.strokeStyle = `rgba(255,${Math.round(235 - 165 * f)},${Math.max(0, Math.round(180 - 180 * f))},${(1 - f).toFixed(3)})`;
        ctx.lineWidth = sp.size;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - sp.vx * 0.02, y - (sp.vy + 1800 * k * st) * 0.02);
        ctx.stroke();
      }
    }
    ctx.restore();

    // what's left: the blank soldermask sheet (the exact frame the page starts its laser cut from)
    const sheetA = seg(u, 0.72, 0.97);
    if (sheetA > 0) {
      ctx.globalAlpha = sheetA;
      core().sheet(ctx, W, H, 1);
      ctx.globalAlpha = 1;
    }
  };
}

// Software: code rain, then the build terminal (drawn by the shared core).
function makeSoftware(W: number, H: number, symbols: string[]): Act {
  const { seg } = core().u;
  return (ctx, u, secs) => {
    core().sceneSoftware(ctx, W, H, u, symbols, secs);
    const dissolve = 1 - seg(u, 0, 0.16);
    if (dissolve > 0) glowStar(ctx, W / 2, H / 2, 7, "#a78bfa", dissolve);
  };
}

// Research: the big apple tumbles while the camera tracks its fall, then vanishes into a ripple
// along the ground (drawn by the shared core).
function makeResearch(W: number, H: number): Act {
  const { seg, smooth } = core().u;
  return (ctx, u) => {
    const morph = smooth(seg(u, 0, 0.14));
    core().sceneResearch(ctx, W, H, u, morph);
    if (morph < 1) glowStar(ctx, W / 2, H / 2, 8, "#8fb3ff", 1 - morph);
  };
}

// CV: a bigger fall into the hole. The shadow swallows the screen, stars stretch into streaks.
function makeCv(W: number, H: number): Act {
  const { seg, easeIn, lerp, rng } = core().u;
  const r = rng(7);
  const stars = Array.from({ length: 340 }, () => ({ x: r() * W, y: r() * H, b: 0.3 + r() * 0.7 }));
  const cx = W / 2, cy = H / 2;
  return (ctx, u) => {
    ctx.fillStyle = "#000";
    ctx.globalAlpha = Math.min(1, 0.92 + 0.08 * seg(u, 0, 0.08));
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
    const k = easeIn(seg(u, 0, 0.92));
    const R = lerp(Math.min(W, H) * 0.14, Math.hypot(W, H) * 0.6, k);
    for (const st of stars) {
      const dx = st.x - cx, dy = st.y - cy, d = Math.hypot(dx, dy) || 1;
      const out = 1 + k * 0.8, stretch = 2 + k * 60;
      const x = cx + dx * out, y = cy + dy * out;
      ctx.strokeStyle = `rgba(255,255,255,${(st.b * (1 - k * 0.5)).toFixed(3)})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (dx / d) * stretch, y + (dy / d) * stretch);
      ctx.stroke();
    }
    const ring = ctx.createRadialGradient(cx, cy, R * 0.9, cx, cy, R * 1.22);
    ring.addColorStop(0, "rgba(255,255,255,0)");
    ring.addColorStop(0.35, `rgba(255,255,255,${(0.95 * (1 - k)).toFixed(3)})`);
    ring.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = ring;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 1.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#000";
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fill();
    if (u > 0.9) ctx.fillRect(0, 0, W, H); // its last frame is pure darkness
  };
}

function makeAct(world: World, W: number, H: number, symbols: string[]): Act {
  return world === "hardware" ? makeHardware(W, H) : world === "software" ? makeSoftware(W, H, symbols) : world === "research" ? makeResearch(W, H) : makeCv(W, H);
}

// The pull: the hub dims and the clicked star glides to the center.
function drawPull(ctx: CanvasRenderingContext2D, W: number, H: number, world: World, t: number, pull: number, from: { x: number; y: number }) {
  const { seg, smooth, easeOut, lerp } = core().u;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = `rgba(0,0,0,${(0.92 * smooth(seg(t, 0, pull))).toFixed(3)})`;
  ctx.fillRect(0, 0, W, H);
  if (world !== "cv") {
    const k = easeOut(seg(t, 0, pull));
    glowStar(ctx, lerp(from.x, W / 2, k), lerp(from.y, H / 2, k), lerp(4, 7, k), core().ACCENT[world]);
  }
}

let running = false;

function play(world: World, href: string, from: { x: number; y: number }, symbols: string[]) {
  if (running || !window.__reveal) {
    location.href = href;
    return;
  }
  running = true;

  const link = document.createElement("link");
  link.rel = "prefetch";
  link.href = href;
  document.head.append(link);

  const canvas = document.createElement("canvas");
  canvas.className = "transition-overlay";
  canvas.setAttribute("aria-hidden", "true");
  Object.assign(canvas.style, { position: "fixed", inset: "0", width: "100vw", height: "100vh", zIndex: "1000", cursor: "pointer" });
  document.body.append(canvas);
  const ctx = canvas.getContext("2d")!;
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const W = innerWidth, H = innerHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  const act = makeAct(world, W, H, symbols);
  const pull = world === "cv" ? 0.15 : PULL;
  const total = pull + ACT[world];

  let done = false, actSecs = 0;
  const go = (mode: "hub" | "skip") => {
    if (done) return;
    done = true;
    try {
      sessionStorage.setItem("reveal", JSON.stringify({ world, mode, symbols, rainT: actSecs }));
    } catch {}
    location.href = href;
  };
  canvas.addEventListener("click", () => go("skip"));
  addEventListener("keydown", () => go("skip"), { once: true });

  const t0 = performance.now();
  const frame = (now: number) => {
    if (done) return;
    const t = (now - t0) / 1000;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (t < pull) drawPull(ctx, W, H, world, t, pull, from);
    else {
      actSecs = Math.min(t - pull, ACT[world]);
      ctx.clearRect(0, 0, W, H);
      act(ctx, actSecs / ACT[world], actSecs);
    }
    if (t >= total) return go("hub"); // the act's last frame stays up while the page loads
    requestAnimationFrame(frame);
  };
  const fontReady = document.fonts?.load ? document.fonts.load('16px "IBM Plex Mono"').catch(() => {}) : Promise.resolve();
  fontReady.then(() => requestAnimationFrame(frame));
}

export function mountTransitions(root: ParentNode = document) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  for (const a of root.querySelectorAll<HTMLAnchorElement>("a[data-transition]")) {
    a.addEventListener("click", (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      const star = a.querySelector(".star") ?? a;
      const r = star.getBoundingClientRect();
      const symbols = (a.dataset.symbols ?? "").split(",").filter(Boolean);
      play(a.dataset.transition as World, a.href, { x: r.left + r.width / 2, y: r.top + r.height / 2 }, symbols);
    });
  }
  // Coming back via the back button restores the hub from the page cache: drop any overlay.
  addEventListener("pageshow", (e) => {
    if ((e as PageTransitionEvent).persisted) {
      document.querySelectorAll(".transition-overlay").forEach((c) => c.remove());
      running = false;
    }
  });
}

/** Draws one frame of a hub transition at time t (seconds). For visual checks only. */
export function previewFrame(canvas: HTMLCanvasElement, world: World, t: number, symbols: string[] = []) {
  const ctx = canvas.getContext("2d")!;
  const W = canvas.width, H = canvas.height;
  const pull = world === "cv" ? 0.15 : PULL;
  ctx.fillStyle = "#111";
  ctx.fillRect(0, 0, W, H);
  if (t < pull) drawPull(ctx, W, H, world, t, pull, { x: W * 0.15, y: H * 0.4 });
  else {
    const s = Math.min(t - pull, ACT[world]);
    makeAct(world, W, H, symbols)(ctx, s / ACT[world], s);
  }
}

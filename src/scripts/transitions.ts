// World transitions from the hub. Shared grammar: the clicked star is pulled to the center → a
// world-specific middle act → the destination's color bursts out from the center, then we
// navigate (the page plays a short arrival). Any click or key skips straight to the page; worlds
// already visited this session play at double speed; reduced motion navigates normally.

type World = "hardware" | "software" | "research" | "cv";

const BG: Record<World, string> = { hardware: "#060706", software: "#07060b", research: "#f4f1ea", cv: "#000000" };
const ACCENT: Record<World, string> = { hardware: "#d9824b", software: "#a78bfa", research: "#8fb3ff", cv: "#ffffff" };
const SEEN_KEY = "transitions-seen";

const PULL = 0.45, MIDDLE = 1.75, BURST = 0.4;
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const seg = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const smooth = (t: number) => t * t * (3 - 2 * t);
const easeIn = (t: number) => t * t * t;
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function rng(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

function glowStar(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, a = 1, spike = r * 8) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r * 7);
  g.addColorStop(0, `rgba(255,255,255,${a})`);
  g.addColorStop(0.15, hexA(color, 0.85 * a));
  g.addColorStop(1, hexA(color, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r * 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = hexA("#ffffff", 0.7 * a);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(x - spike, y);
  ctx.lineTo(x + spike, y);
  ctx.moveTo(x, y - spike);
  ctx.lineTo(x, y + spike);
  ctx.stroke();
}

function hexA(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${clamp(a).toFixed(3)})`;
}

// ---------------------------------------------------------------------------------------------
// Middle acts. Each draws one frame for local time u in [0, 1] on a W×H canvas centered at (cx, cy).
// ---------------------------------------------------------------------------------------------

interface Scene {
  ctx: CanvasRenderingContext2D;
  W: number;
  H: number;
  cx: number;
  cy: number;
}

// Hardware: anvil rises, the star heats to ember, a rune hammer swung by an unseen smith strikes,
// sparks fly, and copper traces route outward in parallel buses like a board being laid out.
function makeHardware({ W, H }: Scene) {
  const r = rng(42);
  const k = Math.min(W, H) / 820; // scale the props to the screen
  const sparks = Array.from({ length: 190 }, () => {
    const ang = -Math.PI * (0.06 + r() * 0.88);
    const sp = (300 + r() * 700) * k;
    return { vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, life: 0.45 + r() * 0.6, size: (0.8 + r() * 1.8) * k };
  });
  // Buses: 8 directions (multiples of 45°), 3 parallel lanes each, one 45° bend, out to the edge.
  const traces: { dir: number; off: number; len1: number; bend: number }[] = [];
  for (let d = 0; d < 8; d++) {
    const bend = (r() < 0.5 ? 1 : -1) * (Math.PI / 4);
    const len1 = (90 + r() * 140) * k;
    for (let lane = -1; lane <= 1; lane++) traces.push({ dir: (d * Math.PI) / 4, off: lane * 12 * k, len1: len1 + lane * 12 * k * (bend > 0 ? 1 : -1), bend });
  }
  const reach = Math.hypot(W, H);

  return (s: Scene, u: number) => {
    const { ctx, cx, cy } = s;
    const sx = cx, sy = cy; // the star (hot metal) sits at the center, on the anvil face
    const faceY = sy + 10 * k;

    // anvil rises from below the screen
    const ay = lerp(H + 200 * k, faceY, easeOut(seg(u, 0, 0.22)));
    ctx.save();
    ctx.translate(cx, ay);
    ctx.scale(k, k);
    ctx.fillStyle = "#151515";
    ctx.strokeStyle = hexA(ACCENT.hardware, 0.6);
    ctx.lineWidth = 1.6 / k;
    ctx.beginPath(); // horn, face, waist, feet
    ctx.moveTo(-140, 0);
    ctx.quadraticCurveTo(-210, 2, -260, -16);
    ctx.lineTo(-140, -30);
    ctx.lineTo(140, -30);
    ctx.lineTo(140, 0);
    ctx.lineTo(80, 16);
    ctx.lineTo(66, 70);
    ctx.lineTo(120, 92);
    ctx.lineTo(-120, 92);
    ctx.lineTo(-66, 70);
    ctx.lineTo(-80, 16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    const hitU = 0.52;
    const heat = seg(u, 0.12, 0.45);
    if (u < hitU + 0.01) {
      glowStar(ctx, sx, sy - 22 * k, (6 + heat * 6) * k, heat > 0.4 ? "#ff8a3d" : ACCENT.hardware, 1, (30 + heat * 40) * k);
    }

    // hammer: pivot off-screen top-right (the smith's shoulder); handle points from pivot to head
    const px = cx + 420 * k, py = sy - 560 * k;
    const hitAng = Math.atan2(sy - 22 * k - py, sx - px);
    const L = Math.hypot(sx - px, sy - 22 * k - py) - 34 * k;
    const wind = smooth(seg(u, 0.18, 0.44));
    const strike = easeIn(seg(u, 0.44, hitU));
    const rebound = easeOut(seg(u, hitU, 0.72));
    const ang = hitAng + 0.95 * wind - 0.95 * strike + 0.3 * rebound; // raise, swing down, bounce
    const hA = seg(u, 0.14, 0.22) * (1 - seg(u, 0.85, 1));
    if (hA > 0) {
      ctx.save();
      ctx.globalAlpha = hA;
      ctx.translate(px, py);
      ctx.rotate(ang);
      ctx.scale(k, k);
      const l = L / k;
      ctx.fillStyle = "#3b2a1b";
      ctx.fillRect(0, -8, l, 16); // handle
      ctx.fillStyle = "#1d1d1d";
      ctx.strokeStyle = hexA(ACCENT.hardware, 0.65);
      ctx.lineWidth = 1.6 / k;
      ctx.beginPath(); // head across the handle's end, beveled faces
      ctx.moveTo(l - 28, -78);
      ctx.lineTo(l + 28, -78);
      ctx.lineTo(l + 36, -66);
      ctx.lineTo(l + 36, 66);
      ctx.lineTo(l + 28, 78);
      ctx.lineTo(l - 28, 78);
      ctx.lineTo(l - 36, 66);
      ctx.lineTo(l - 36, -66);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.save();
      ctx.translate(l, 0);
      ctx.rotate(Math.PI / 2);
      ctx.fillStyle = hexA("#ff8a3d", 0.3 + 0.7 * seg(u, 0.38, hitU));
      ctx.font = "24px serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("ᚦ ᛗ ᚱ", 0, 0); // Elder Futhark runes etched into the head
      ctx.restore();
      ctx.restore();
    }

    if (u < hitU) return;
    const t = (u - hitU) * MIDDLE; // seconds since the strike
    const ox = sx, oy = sy - 22 * k;

    // flash
    const flash = 1 - seg(t, 0, 0.2);
    if (flash > 0) {
      const g = ctx.createRadialGradient(ox, oy, 0, ox, oy, 320 * k);
      g.addColorStop(0, `rgba(255,244,228,${flash})`);
      g.addColorStop(0.4, `rgba(255,150,70,${0.6 * flash})`);
      g.addColorStop(1, "rgba(255,138,61,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }

    // copper traces route outward (drawn under the sparks)
    const grow = easeOut(seg(u, hitU + 0.03, 1));
    ctx.lineCap = "round";
    ctx.lineWidth = 2.4 * k;
    for (const tr of traces) {
      const nx = -Math.sin(tr.dir), ny = Math.cos(tr.dir); // lane offset perpendicular to the bus
      const x0 = ox + nx * tr.off, y0 = oy + ny * tr.off;
      const d = grow * (tr.len1 + reach);
      const d1 = Math.min(d, tr.len1);
      const x1 = x0 + Math.cos(tr.dir) * d1, y1 = y0 + Math.sin(tr.dir) * d1;
      ctx.strokeStyle = hexA("#c87533", 0.95);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      if (d > tr.len1) {
        const d2 = d - tr.len1;
        ctx.lineTo(x1 + Math.cos(tr.dir + tr.bend) * d2, y1 + Math.sin(tr.dir + tr.bend) * d2);
      }
      ctx.stroke();
      if (d > tr.len1 + 10 * k && tr.off === 0) {
        ctx.beginPath(); // a via where the middle lane bends
        ctx.arc(x1, y1, 5 * k, 0, Math.PI * 2);
        ctx.fillStyle = "#060706";
        ctx.fill();
        ctx.stroke();
      }
    }
    // central pad the traces leave from
    ctx.fillStyle = "#c87533";
    ctx.fillRect(ox - 16 * k, oy - 16 * k, 32 * k, 32 * k);

    // sparks: ballistic, cooling from white through orange to red
    for (const sp of sparks) {
      const f = t / sp.life;
      if (f >= 1) continue;
      const x = ox + sp.vx * t;
      const y = oy + sp.vy * t + 700 * k * t * t;
      const g = Math.round(230 - 160 * f), b = Math.round(170 - 170 * f);
      ctx.strokeStyle = `rgba(255,${g},${Math.max(0, b)},${(1 - f).toFixed(3)})`;
      ctx.lineWidth = sp.size;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - sp.vx * 0.018, y - (sp.vy + 1400 * k * t) * 0.018);
      ctx.stroke();
    }
  };
}

// Software: cursor, `make`, compiler output with the real project names, then the linker map.
function makeSoftware(_: Scene, symbols: string[]) {
  const lines: { text: string; color: string }[] = [{ text: "$ make software", color: "#ffffff" }];
  for (const s of symbols) lines.push({ text: `cc -O2 -c src/${s}.c -o build/${s}.o`, color: "#8f8aa3" });
  lines.push({ text: "ld -T portfolio.ld -Map=software.map -o software.elf", color: "#8f8aa3" });
  lines.push({ text: "", color: "" });
  lines.push({ text: "Memory map", color: "#a78bfa" });
  const hex = (n: number) => `0x${n.toString(16).padStart(8, "0")}`;
  lines.push({ text: `.featured  ${hex(0x400000)}   <_start>: ${symbols[0] ?? "ohmen"}`, color: "#e4e1ee" });
  symbols.slice(1).forEach((s, i) => lines.push({ text: `  ${hex(0x410000 + i * 0x1000)}  T  ${s}`, color: "#e4e1ee" }));
  lines.push({ text: "", color: "" });
  lines.push({ text: "software.elf: linked. loading ▍", color: "#a78bfa" });
  return (s: Scene, u: number) => {
    const { ctx, W, H, cx, cy } = s;
    const fs = Math.max(12, Math.min(16, W / 70));
    const lh = fs * 1.6;
    const x0 = Math.max(24, (W - Math.min(W - 48, 760)) / 2);
    const y0 = Math.max(48, cy - (lines.length * lh) / 2);
    // the star collapses into a cursor at the first line's start
    const fly = easeOut(seg(u, 0, 0.14));
    if (u < 0.16) glowStar(ctx, lerp(cx, x0, fly), lerp(cy, y0, fly), lerp(7, 3, fly), ACCENT.software, 1 - seg(u, 0.12, 0.16));
    ctx.font = `${fs}px "IBM Plex Mono", ui-monospace, monospace`;
    ctx.textBaseline = "top";
    // first line is typed, the rest stream in
    const typed = Math.floor(lines[0].text.length * seg(u, 0.14, 0.3));
    const shown = u < 0.3 ? 1 : 1 + Math.floor((lines.length - 1) * seg(u, 0.32, 0.88));
    for (let i = 0; i < shown && i < lines.length; i++) {
      const L = lines[i];
      const text = i === 0 ? L.text.slice(0, typed) : L.text;
      ctx.fillStyle = L.color || "#fff";
      ctx.fillText(text, x0, y0 + i * lh);
    }
    // blinking cursor at the end of the current line
    const ci = Math.min(shown, lines.length) - 1;
    const cl = ci === 0 ? lines[0].text.slice(0, typed) : lines[ci].text;
    if (u > 0.12 && Math.floor(u * MIDDLE * 3) % 2 === 0) {
      ctx.fillStyle = ACCENT.software;
      ctx.fillRect(x0 + ctx.measureText(cl).width + 4, y0 + ci * lh, fs * 0.6, fs * 1.15);
    }
  };
}

// Research: the star becomes an apple, falls, the impact ripples into a waveform that freezes
// into a plotted curve; axes and gridlines draw in.
function makeResearch({ W, H }: Scene) {
  const blue = "#8fb3ff";
  const apple = (ctx: CanvasRenderingContext2D, x: number, y: number, k: number, a: number, squash = 0) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(k * (1 + squash * 0.25), k * (1 - squash * 0.3));
    ctx.strokeStyle = `rgba(255,255,255,${a})`;
    ctx.lineWidth = 1.6 / k;
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.bezierCurveTo(-10, -24, -30, -18, -30, 2);
    ctx.bezierCurveTo(-30, 22, -14, 32, 0, 26);
    ctx.bezierCurveTo(14, 32, 30, 22, 30, 2);
    ctx.bezierCurveTo(30, -18, 10, -24, 0, -14);
    ctx.moveTo(0, -14);
    ctx.quadraticCurveTo(2, -24, 6, -30); // stem
    ctx.moveTo(4, -24);
    ctx.quadraticCurveTo(16, -34, 22, -24); // leaf
    ctx.quadraticCurveTo(12, -20, 4, -24);
    ctx.stroke();
    ctx.restore();
  };
  const groundY = H * 0.74;
  const AK = Math.min(2.4, Math.min(W, H) / 380); // apple scale follows the screen
  return (s: Scene, u: number) => {
    const { ctx, cx, cy } = s;
    const morph = smooth(seg(u, 0, 0.16));
    if (u < 0.18) glowStar(ctx, cx, cy, 7 * (1 - morph) + 0.5, blue, 1 - morph);
    // ground line
    const gA = seg(u, 0.1, 0.2);
    ctx.strokeStyle = `rgba(255,255,255,${0.5 * gA})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, groundY);
    ctx.lineTo(W, groundY);
    ctx.stroke();
    // the fall: y = y0 + ½gt²
    const fall = seg(u, 0.18, 0.46);
    const ay = lerp(cy, groundY - 26 * AK, fall * fall);
    const hit = u >= 0.46;
    if (!hit) apple(ctx, cx, ay, AK, morph);
    else if (u < 0.5) apple(ctx, cx, groundY - 26 * AK * 0.7, AK, 1 - seg(u, 0.46, 0.5), 1);
    // ripple → waveform → frozen plot
    if (hit) {
      const t = (u - 0.46) * MIDDLE;
      const freeze = Math.min(t, 0.55);
      const front = 140 + freeze * 1100;
      ctx.strokeStyle = blue;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let x = 0; x <= W; x += 3) {
        const d = Math.abs(x - cx);
        const env = Math.exp(-d / 420) * (d < front ? 1 : Math.exp(-(d - front) / 18));
        const y = groundY - 70 * env * Math.sin(d * 0.035 - freeze * 18) * Math.exp(-freeze * 1.2);
        x ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.stroke();
      // axes and gridlines draw in once the wave freezes
      const ax = seg(u, 0.72, 0.86);
      if (ax > 0) {
        const left = W * 0.08;
        ctx.strokeStyle = `rgba(255,255,255,${0.7 * ax})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(left, groundY + 40);
        ctx.lineTo(left, lerp(groundY + 40, H * 0.12, ax));
        ctx.stroke();
        ctx.strokeStyle = `rgba(255,255,255,${0.12 * ax})`;
        for (let i = 1; i <= 8; i++) {
          const gy = groundY - i * 60;
          ctx.beginPath();
          ctx.moveTo(left, gy);
          ctx.lineTo(lerp(left, W, ax), gy);
          ctx.stroke();
        }
        for (let i = 1; i <= 14; i++) {
          const gx = left + i * ((W - left) / 14);
          ctx.beginPath();
          ctx.moveTo(gx, groundY);
          ctx.lineTo(gx, lerp(groundY, H * 0.12, ax));
          ctx.stroke();
        }
      }
    }
  };
}

// CV: fall through the event horizon — the shadow swells to fill the screen, stars stretch radially.
function makeCv({ W, H }: Scene) {
  const r = rng(7);
  const stars = Array.from({ length: 220 }, () => ({ x: r() * W, y: r() * H, b: 0.3 + r() * 0.7 }));
  return (s: Scene, u: number) => {
    const { ctx, cx, cy } = s;
    const k = easeIn(seg(u, 0, 0.9));
    const R = lerp(Math.min(W, H) * 0.08, Math.hypot(W, H) * 0.75, k);
    for (const st of stars) {
      const dx = st.x - cx, dy = st.y - cy;
      const d = Math.hypot(dx, dy) || 1;
      const stretch = 1 + k * 26;
      const out = 1 + k * 0.6;
      const x = cx + dx * out, y = cy + dy * out;
      ctx.strokeStyle = `rgba(255,255,255,${st.b * (1 - k * 0.6)})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (dx / d) * stretch, y + (dy / d) * stretch);
      ctx.stroke();
    }
    const ring = ctx.createRadialGradient(cx, cy, R * 0.92, cx, cy, R * 1.18);
    ring.addColorStop(0, "rgba(255,255,255,0)");
    ring.addColorStop(0.35, `rgba(255,255,255,${0.9 * (1 - k)})`);
    ring.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = ring;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 1.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#000";
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fill();
  };
}

// ---------------------------------------------------------------------------------------------

let running = false;

function play(world: World, href: string, from: { x: number; y: number }, symbols: string[]) {
  if (running) return;
  running = true;

  let seen: string[] = [];
  try {
    seen = JSON.parse(sessionStorage.getItem(SEEN_KEY) ?? "[]");
  } catch {}
  const speed = seen.includes(world) ? 2 : 1;

  const link = document.createElement("link");
  link.rel = "prefetch";
  link.href = href;
  document.head.append(link);

  const canvas = document.createElement("canvas");
  canvas.className = "transition-overlay";
  canvas.setAttribute("aria-hidden", "true");
  Object.assign(canvas.style, { position: "fixed", inset: "0", width: "100vw", height: "100vh", zIndex: "1000", pointerEvents: "auto", cursor: "pointer" });
  document.body.append(canvas);
  const ctx = canvas.getContext("2d")!;
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const W = innerWidth, H = innerHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  const scene: Scene = { ctx, W, H, cx: W / 2, cy: H / 2 };
  const middle =
    world === "hardware" ? makeHardware(scene) : world === "software" ? makeSoftware(scene, symbols) : world === "research" ? makeResearch(scene) : makeCv(scene);

  let done = false;
  const go = () => {
    if (done) return;
    done = true;
    try {
      sessionStorage.setItem("arrive", world);
      sessionStorage.setItem(SEEN_KEY, JSON.stringify([...new Set([...seen, world])]));
    } catch {}
    location.href = href;
  };
  canvas.addEventListener("click", go);
  addEventListener("keydown", go, { once: true });

  const pull = world === "cv" ? 0.15 : PULL;
  const total = pull + MIDDLE + BURST;
  const t0 = performance.now();
  const frame = (now: number) => {
    if (done) return;
    const t = ((now - t0) / 1000) * speed;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    // 1. Pull: the hub dims, the clicked star glides to the center.
    const dim = smooth(seg(t, 0, pull));
    ctx.fillStyle = `rgba(0,0,0,${0.92 * dim})`;
    ctx.fillRect(0, 0, W, H);
    if (t < pull && world !== "cv") {
      const k = easeOut(seg(t, 0, pull));
      glowStar(ctx, lerp(from.x, scene.cx, k), lerp(from.y, scene.cy, k), lerp(4, 7, k), ACCENT[world]);
    }

    // 2. The world's own middle act.
    if (t >= pull) middle(scene, seg(t, pull, pull + MIDDLE));

    // 3. Burst: the destination's color floods out from the center.
    const b = easeIn(seg(t, pull + MIDDLE, total));
    if (b > 0) {
      ctx.fillStyle = BG[world];
      ctx.beginPath();
      ctx.arc(scene.cx, scene.cy, Math.hypot(W, H) * 0.55 * b, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = hexA(ACCENT[world], 0.8 * (1 - b));
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    if (t >= total) return go();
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

/** Draws one frame of a transition at time t (seconds) onto a canvas. For visual checks only. */
export function previewFrame(canvas: HTMLCanvasElement, world: World, t: number, symbols: string[] = []) {
  const ctx = canvas.getContext("2d")!;
  const W = canvas.width, H = canvas.height;
  const scene: Scene = { ctx, W, H, cx: W / 2, cy: H / 2 };
  const middle =
    world === "hardware" ? makeHardware(scene) : world === "software" ? makeSoftware(scene, symbols) : world === "research" ? makeResearch(scene) : makeCv(scene);
  const pull = world === "cv" ? 0.15 : PULL;
  const total = pull + MIDDLE + BURST;
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, W, H);
  if (t < pull && world !== "cv") {
    const k = easeOut(seg(t, 0, pull));
    glowStar(ctx, lerp(W * 0.15, W / 2, k), lerp(H * 0.4, H / 2, k), lerp(4, 7, k), ACCENT[world]);
  }
  if (t >= pull) middle(scene, seg(t, pull, pull + MIDDLE));
  const b = easeIn(seg(t, pull + MIDDLE, total));
  if (b > 0) {
    ctx.fillStyle = BG[world];
    ctx.beginPath();
    ctx.arc(W / 2, H / 2, Math.hypot(W, H) * 0.55 * b, 0, Math.PI * 2);
    ctx.fill();
  }
}

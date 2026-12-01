// Hub black hole: ray-traced Schwarzschild lensing over a live particle accretion disk.
//
// Two GPU passes per frame:
//  1. Particle pass: tens of thousands of Keplerian streaks (like Cosmic's disk, but live) are drawn
//     top-down into a float "disk texture", then mipmapped.
//  2. Ray pass: each pixel's light ray is integrated backwards with the photon-orbit acceleration
//     a = -1.5 h² x / r⁵ (units: Schwarzschild radius = 1). Where a ray crosses the disk plane it
//     samples the disk texture at a mip level matched to the pixel's footprint there, so the
//     lensed images squeezed into a few pixels read a pre-blurred copy instead of aliasing.
// Quality tiers drop particle count, then go static (drawn once and rotated) on slow machines.

const QUAD_VS = `#version 300 es
in vec2 p;
void main() { gl_Position = vec4(p, 0.0, 1.0); }`;

const PARTICLE_VS = `#version 300 es
in vec4 aP; // radius, start angle, trail length (rad), brightness
uniform float uTime;
uniform float uROut;
uniform float uScale;
out float vB;
void main() {
  // 12 vertices per streak = 6 line segments: vertex k sits at trail point (k+1)/2 of 0..6.
  float f = float((gl_VertexID + 1) / 2) / 6.0;
  float w = 2.2 / pow(aP.x, 1.5);               // Keplerian: inner streaks orbit faster
  float a = aP.y + w * uTime - aP.z * f;         // head at f = 0, trail behind it
  gl_Position = vec4(aP.x * vec2(cos(a), sin(a)) / uROut, 0.0, 1.0);
  vB = aP.w * pow(1.0 - f, 1.4) * uScale;
}`;

const PARTICLE_FS = `#version 300 es
precision highp float;
in float vB;
out vec4 o;
void main() { o = vec4(vB, vB, vB, 1.0); }`;

const RAY_FS = `#version 300 es
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform vec3 uCam;
uniform vec2 uTan;
uniform float uRoll;
uniform sampler2D uDisk;
uniform float uGain;
uniform float uSpin;    // rigid rotation for the static (low) tier
uniform sampler2D uSky; // the page's starfield canvas, uploaded each frame
uniform float uHasSky;
out vec4 outColor;

const float RIN = 2.6;
const float ROUT = 13.0;

vec4 disk(vec3 p, vec3 rd, float travel, float extraLod) {
  float r = length(p.xz);
  if (r < RIN * 0.9 || r > ROUT) return vec4(0.0);
  float cs = cos(uSpin), sn = sin(uSpin);
  vec2 q = vec2(cs * p.x + sn * p.z, -sn * p.x + cs * p.z);
  vec2 uv = q / (2.0 * ROUT) + 0.5;
  // Pixel footprint on the disk is an ellipse: long along the ray's horizontal direction (the disk
  // is seen at a grazing angle), short across it. Anisotropic sampling blurs only the long axis,
  // so streaks stay sharp along their length while the squeezed direction is filtered.
  float pix = 2.0 * uTan.y / uRes.y;
  float across = pix * travel;
  float along = across / max(abs(rd.y), 0.04);
  vec2 v = rd.xz;
  v = length(v) > 1e-4 ? normalize(vec2(cs * v.x + sn * v.y, -sn * v.x + cs * v.y)) : vec2(1.0, 0.0);
  float k = exp2(extraLod) / (2.0 * ROUT);
  vec2 dx = v * along * k, dy = vec2(-v.y, v.x) * across * k;
  float dens = textureGrad(uDisk, uv, dx, dy).r * uGain;
  if (!(dens > 0.0)) return vec4(0.0); // also rejects NaN

  // Relativistic beaming: the side moving toward us is brighter.
  vec3 vdir = vec3(-p.z, 0.0, p.x) / r;
  float beta = min(0.6, sqrt(0.5 / (r - 1.0)));
  float D = 1.0 / (inversesqrt(1.0 - beta * beta) * (1.0 - beta * dot(vdir, -rd)));
  dens *= mix(1.0, D * D * D, 0.5);

  return vec4(vec3(1.0, 0.985, 0.96) * dens, clamp(dens * 0.85, 0.0, 0.97));
}

void main() {
  vec2 ndc = (gl_FragCoord.xy / uRes) * 2.0 - 1.0;
  float cr = cos(uRoll), sr = sin(uRoll);
  ndc = vec2(cr * ndc.x * uTan.x - sr * ndc.y * uTan.y, sr * ndc.x * uTan.x + cr * ndc.y * uTan.y);

  vec3 fwd = normalize(-uCam);
  vec3 right = normalize(cross(fwd, vec3(0.0, 1.0, 0.0)));
  vec3 up = cross(right, fwd);
  vec3 rd = normalize(fwd + ndc.x * right + ndc.y * up);

  vec3 pos = uCam;
  vec3 vel = rd;
  vec3 h3 = cross(pos, vel);
  float h2 = dot(h3, h3);

  vec3 col = vec3(0.0);
  float trans = 1.0;
  bool escaped = false;
  int hits = 0;
  float travel = 0.0;

  for (int i = 0; i < 520; i++) {
    float r2 = dot(pos, pos);
    float r = sqrt(r2);
    if (r < 1.0) break;
    if (r > 48.0 && dot(pos, vel) > 0.0) { escaped = true; break; }

    float dt = clamp(0.042 * r * r / (1.0 + r), 0.008, 1.2) * mix(0.35, 1.0, smoothstep(1.4, 3.2, r));
    vec3 acc = -1.5 * h2 * pos / (r2 * r2 * r);
    vec3 nvel = vel + acc * dt;
    vec3 npos = pos + nvel * dt;
    travel += dt * length(nvel);

    if (pos.y * npos.y < 0.0) {
      float t = pos.y / (pos.y - npos.y);
      // Lensed images (after the first crossing) are compressed; blur them a little more.
      vec4 d = disk(mix(pos, npos, t), normalize(nvel), travel, hits == 0 ? 0.0 : 1.5);
      hits++;
      col += trans * d.rgb;
      trans *= 1.0 - d.a;
      if (trans < 0.02) break;
    }

    // Polar jet and a faint haze hugging the disk plane.
    float rho = length(npos.xz);
    float ay = abs(npos.y);
    float jw = 0.18 + 0.055 * ay;
    float flick = 0.8 + 0.2 * sin(uTime * 2.3 + ay * 0.9);
    float jet = exp(-(rho * rho) / (jw * jw)) * smoothstep(1.4, 3.0, ay) * exp(-ay / 9.0) * flick;
    float haze = exp(-ay * ay / 0.5) * smoothstep(ROUT + 6.0, RIN, rho) * smoothstep(1.2, 2.6, rho);
    col += trans * (vec3(1.0) * jet * 0.5 + vec3(1.0, 0.98, 0.95) * haze * 0.02) * dt;

    pos = npos;
    vel = nvel;
  }

  if (any(isnan(col)) || any(isinf(col))) col = vec3(0.0);
  col = vec3(1.0) - exp(-max(col, 0.0) * 1.35);
  col = pow(col, vec3(0.92));
  if (!escaped) {
    outColor = vec4(col, 1.0); // the shadow: opaque, hides the sky behind it
    return;
  }
  float a = clamp(max(col.r, max(col.g, col.b)) * 1.2 + (1.0 - trans) * 0.9, 0.0, 1.0);

  // Gravitational lensing of the background: where would this bent ray have landed on screen
  // without the hole? Sample the sky there. Far from the hole the shift is under a pixel, so the
  // page's own sky canvas shows through unchanged; near it, the bent sky covers it.
  if (uHasSky > 0.5) {
    vec3 d = normalize(vel);
    float zf = max(dot(d, fwd), 0.05);
    float vx = dot(d, right) / zf, vy = dot(d, up) / zf;
    vec2 sn = vec2((cr * vx + sr * vy) / uTan.x, (-sr * vx + cr * vy) / uTan.y);
    vec2 luv = sn * 0.5 + 0.5;
    luv = 1.0 - abs(1.0 - mod(luv, 2.0)); // mirror rays bent past the screen edge
    vec2 suv = gl_FragCoord.xy / uRes;
    float shift = length((luv - suv) * uRes);
    float lens = smoothstep(0.35, 1.5, shift);
    vec4 sky = texture(uSky, luv);
    col += sky.rgb * trans * lens;
    a = a + (1.0 - a) * lens;
  }
  outColor = vec4(col, a);
}`;

export const DEFAULT_ELEV_DEG = 8.5;
const DIST = 30;
const ROLL = 0.13;
// World stars orbit in the disk plane. When one swings round the far side, its light is bent over
// the hole exactly like the disk's far side, so its image slides along the lensed arc instead of
// vanishing behind the shadow (see lensProject). Slow on purpose so they're easy to click.
const ORBIT_R = 17;
const ORBIT_PERIOD = 90; // seconds per lap
const orbitPos = (r: number, a: number): V3 => [r * Math.cos(a), 0, r * Math.sin(a)];
const RIN = 2.6, ROUT = 13;
const T0 = 14;
// Streak brightness written into the 8-bit disk texture; small enough that the dense inner disk
// doesn't clip at 1.0, large enough to stay above 8-bit quantization. The ray pass divides it back out.
const PARTICLE_SCALE = 0.3;

const TIERS = [
  { particles: 60000, tex: 2048, live: true },
  { particles: 24000, tex: 1024, live: true },
  { particles: 14000, tex: 1024, live: false },
];

type V3 = [number, number, number];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V3): V3 => {
  const l = Math.hypot(...a);
  return [a[0] / l, a[1] / l, a[2] / l];
};

function camera(aspect: number, elev: number, yaw: number) {
  const cam: V3 = [DIST * Math.cos(elev) * Math.sin(yaw), DIST * Math.sin(elev), -DIST * Math.cos(elev) * Math.cos(yaw)];
  const tx = Math.max(0.8, 0.44 * aspect);
  return { cam, tan: [tx, tx / aspect] as [number, number] };
}

// Same camera as the shader: where a world point lands on screen (0..1) and its depth.
// lens = true bends the point's light around the hole with the point-lens equation
//   θ = (β + √(β² + 4θE²)) / 2,   θE² = 2·Rs·D_LS / (D_L·D_S)
// (β: unlensed angle from the hole, θ: where it's seen; only points behind the hole are bent).
function project(p: V3, aspect: number, elev: number, yaw: number, lens = false) {
  const { cam, tan } = camera(aspect, elev, yaw);
  const fwd = norm(sub([0, 0, 0], cam));
  const right = norm(cross(fwd, [0, 1, 0]));
  const up = cross(right, fwd);
  const rel = sub(p, cam);
  const z = dot(rel, fwd);
  let x = dot(rel, right) / z;
  let y = dot(rel, up) / z;
  if (lens && z > DIST) {
    const thetaE2 = (2 * (z - DIST)) / (DIST * z);
    const beta = Math.hypot(x, y);
    const theta = (beta + Math.sqrt(beta * beta + 4 * thetaE2)) / 2;
    if (beta > 1e-6) {
      x *= theta / beta;
      y *= theta / beta;
    } else {
      y = theta; // dead centre: show the image at the top of the ring
    }
  }
  const cr = Math.cos(-ROLL), sr = Math.sin(-ROLL);
  const sx = (cr * x - sr * y) / tan[0];
  const sy = (sr * x + cr * y) / tan[1];
  return { x: (sx + 1) / 2, y: 1 - (sy + 1) / 2, depth: z };
}

function compile(gl: WebGL2RenderingContext, type: number, src: string) {
  const s = gl.createShader(type)!;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader error");
  return s;
}
function program(gl: WebGL2RenderingContext, vs: string, fs: string) {
  const p = gl.createProgram()!;
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? "link error");
  return p;
}

// Deterministic streaks, distributed like Cosmic's disk: denser and brighter toward the hole.
function makeParticles(n: number) {
  let s = 1234567;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const d = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const u = rnd();
    const r = RIN + (ROUT - RIN) * u * u;
    const prof = Math.min(1, (r - RIN) / 0.35) * Math.pow(RIN / r, 1.25) * Math.min(1, Math.max(0, (ROUT - r) / 5));
    d[i * 4] = r;
    d[i * 4 + 1] = rnd() * Math.PI * 2;
    d[i * 4 + 2] = (0.2 + rnd() * 0.6) * 0.9;
    d[i * 4 + 3] = (0.15 + rnd() * 0.45) * prof;
  }
  return d;
}

export interface BlackHoleControl {
  /** Camera elevation above the disk plane, degrees (0 = edge-on, 90 = top-down). */
  setElevation(deg: number): void;
  /** Stop rendering while hidden (e.g. before the hub sequence reveals it). */
  setActive(on: boolean): void;
}

export function mountBlackHole(root: HTMLElement): BlackHoleControl | null {
  let elev = (Number(root.dataset.elev ?? DEFAULT_ELEV_DEG) * Math.PI) / 180;
  let active = root.dataset.active !== "false";
  const canvas = root.querySelector<HTMLCanvasElement>("canvas.render")!;
  const glowCanvas = root.querySelector<HTMLCanvasElement>("canvas.glow");
  const glow = glowCanvas?.getContext("2d") ?? null;
  const trailCanvas = root.querySelector<HTMLCanvasElement>("canvas.trails");
  const trail = trailCanvas?.getContext("2d") ?? null;
  const hole = root.querySelector<HTMLElement>(".hole")!;
  const skyCanvas = root.closest(".stage")?.querySelector<HTMLCanvasElement>("canvas.sky") ?? null;
  const orbiters = [...root.querySelectorAll<HTMLElement>(".world")];
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Mouse parallax: the camera swings a few degrees toward the pointer, so the lensing shifts live.
  let yaw = 0, yawTarget = 0, tilt = 0, tiltTarget = 0;
  if (!reduced) {
    addEventListener(
      "pointermove",
      (e) => {
        yawTarget = ((e.clientX / innerWidth) * 2 - 1) * 0.06;
        tiltTarget = ((e.clientY / innerHeight) * 2 - 1) * 0.025;
      },
      { passive: true },
    );
  }

  // ---------- world stars: slow orbit, trails, dimmed behind the disk ----------
  let orbitClock = Number(root.dataset.orbitT ?? 0), paused = false; // data-orbit-t: test hook
  for (const el of orbiters) {
    el.addEventListener("pointerenter", () => (paused = true));
    el.addEventListener("pointerleave", () => (paused = false));
    el.addEventListener("focus", () => (paused = true));
    el.addEventListener("blur", () => (paused = false));
  }
  const placeOrbiters = () => {
    const w = root.clientWidth, h = root.clientHeight, aspect = w / h;
    const e = elev + tilt;
    if (trail && trailCanvas) {
      trail.setTransform(1, 0, 0, 1, 0, 0);
      trail.clearRect(0, 0, trailCanvas.width, trailCanvas.height);
      const s = trailCanvas.width / w;
      trail.setTransform(s, 0, 0, s, 0, 0);
    }
    for (const el of orbiters) {
      const base = (Number(el.dataset.angle) * Math.PI) / 180;
      const r = Number(el.dataset.r ?? ORBIT_R);
      const a = base + (orbitClock / ORBIT_PERIOD) * Math.PI * 2;
      const p = project(orbitPos(r, a), aspect, e, yaw, true);
      el.style.setProperty("--x", `${(p.x * 100).toFixed(3)}%`);
      el.style.setProperty("--y", `${(p.y * 100).toFixed(3)}%`);
      const far = Math.max(0, Math.sin(a));
      el.style.setProperty("--behind", (far * 0.3).toFixed(3));
      if (trail) {
        const color = getComputedStyle(el).getPropertyValue("--c").trim() || "#fff";
        const steps = 36;
        let prev: { x: number; y: number } | null = null;
        for (let k = 0; k <= steps; k++) {
          const ak = a - (k / steps) * 0.55; // trail spans ~31° behind the star
          const q = project(orbitPos(r, ak), aspect, e, yaw, true);
          if (prev) {
            trail.beginPath();
            trail.moveTo(prev.x * w, prev.y * h);
            trail.lineTo(q.x * w, q.y * h);
            trail.strokeStyle = color;
            trail.globalAlpha = 0.45 * (1 - k / steps) * (1 - 0.4 * far);
            trail.lineWidth = 1.4;
            trail.stroke();
          }
          prev = q;
        }
        trail.globalAlpha = 1;
      }
    }
  };
  const layout = () => {
    const w = root.clientWidth, h = root.clientHeight, aspect = w / h;
    if (trailCanvas) {
      const dpr = Math.min(devicePixelRatio || 1, 2);
      trailCanvas.width = Math.round(w * dpr);
      trailCanvas.height = Math.round(h * dpr);
    }
    const { tan } = camera(aspect, elev, 0);
    hole.style.setProperty("--hole", `${Math.round((2.6 / DIST / tan[1]) * h * 1.1)}px`);
    placeOrbiters();
  };
  layout();
  new ResizeObserver(layout).observe(root);

  // ---------- WebGL setup ----------
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: true, premultipliedAlpha: true, powerPreference: "high-performance" });
  if (!gl) {
    root.classList.add("nogl");
    return null;
  }
  const aniso = gl.getExtension("EXT_texture_filter_anisotropic");

  let rayProg: WebGLProgram, partProg: WebGLProgram;
  try {
    rayProg = program(gl, QUAD_VS, RAY_FS);
    partProg = program(gl, PARTICLE_VS, PARTICLE_FS);
  } catch (e) {
    console.warn("Black hole shaders failed, using fallback.", e);
    root.classList.add("nogl");
    return null;
  }

  const quadVao = gl.createVertexArray();
  gl.bindVertexArray(quadVao);
  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const qLoc = gl.getAttribLocation(rayProg, "p");
  gl.enableVertexAttribArray(qLoc);
  gl.vertexAttribPointer(qLoc, 2, gl.FLOAT, false, 0, 0);

  const partVao = gl.createVertexArray();
  const partBuf = gl.createBuffer();
  const pLoc = gl.getAttribLocation(partProg, "aP");

  const ray = {
    res: gl.getUniformLocation(rayProg, "uRes"),
    time: gl.getUniformLocation(rayProg, "uTime"),
    cam: gl.getUniformLocation(rayProg, "uCam"),
    tan: gl.getUniformLocation(rayProg, "uTan"),
    roll: gl.getUniformLocation(rayProg, "uRoll"),
    disk: gl.getUniformLocation(rayProg, "uDisk"),
    gain: gl.getUniformLocation(rayProg, "uGain"),
    spin: gl.getUniformLocation(rayProg, "uSpin"),
    sky: gl.getUniformLocation(rayProg, "uSky"),
    hasSky: gl.getUniformLocation(rayProg, "uHasSky"),
  };
  const skyTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, skyTex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  const part = {
    time: gl.getUniformLocation(partProg, "uTime"),
    rout: gl.getUniformLocation(partProg, "uROut"),
    scale: gl.getUniformLocation(partProg, "uScale"),
  };

  let tierIdx = 0;
  let tex: WebGLTexture | null = null, fbo: WebGLFramebuffer | null = null, texSize = 0, nParticles = 0;
  const setTier = (i: number) => {
    tierIdx = i;
    const t = TIERS[i];
    nParticles = t.particles;
    gl.bindVertexArray(partVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, partBuf);
    gl.bufferData(gl.ARRAY_BUFFER, makeParticles(nParticles), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(pLoc);
    gl.vertexAttribPointer(pLoc, 4, gl.FLOAT, false, 0, 0);
    gl.vertexAttribDivisor(pLoc, 1);

    if (tex) gl.deleteTexture(tex);
    if (fbo) gl.deleteFramebuffer(fbo);
    texSize = t.tex;
    tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    const levels = Math.log2(texSize) + 1;
    gl.texStorage2D(gl.TEXTURE_2D, levels, gl.RGBA8, texSize, texSize);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(16, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    renderDisk(T0); // static tier draws once here
  };

  // Particle pass into the disk texture (additive), then rebuild its mip chain.
  const renderDisk = (t: number) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.viewport(0, 0, texSize, texSize);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(partProg);
    gl.uniform1f(part.time, t);
    gl.uniform1f(part.rout, ROUT);
    gl.uniform1f(part.scale, PARTICLE_SCALE);
    gl.bindVertexArray(partVao);
    gl.drawArraysInstanced(gl.LINES, 0, 12, nParticles);
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.generateMipmap(gl.TEXTURE_2D);
  };

  // Render below native resolution; the disk is soft so upscaling is invisible.
  let scale = 0.75;
  const resize = () => {
    const w = Math.max(1, Math.round(root.clientWidth * scale));
    const h = Math.max(1, Math.round(root.clientHeight * scale));
    const cap = Math.min(1, 1200 / w);
    canvas.width = Math.round(w * cap);
    canvas.height = Math.round(h * cap);
    if (glowCanvas) {
      glowCanvas.width = Math.max(1, Math.round(canvas.width / 4));
      glowCanvas.height = Math.max(1, Math.round(canvas.height / 4));
    }
  };
  resize();
  new ResizeObserver(resize).observe(root);
  setTier(0);

  // 1px streaks: per-texel density scales with 1/texSize and with particle count; normalize both.
  const gainFor = () => (2.2 / PARTICLE_SCALE) * (texSize / 2048) * (60000 / nParticles);

  const draw = (t: number) => {
    if (TIERS[tierIdx].live) renderDisk(t);
    const aspect = root.clientWidth / root.clientHeight;
    const { cam, tan } = camera(aspect, elev + tilt, yaw);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(rayProg);
    gl.bindVertexArray(quadVao);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(ray.disk, 0);
    gl.uniform2f(ray.res, canvas.width, canvas.height);
    gl.uniform1f(ray.time, t);
    gl.uniform3f(ray.cam, cam[0], cam[1], cam[2]);
    gl.uniform2f(ray.tan, tan[0], tan[1]);
    gl.uniform1f(ray.roll, ROLL);
    gl.uniform1f(ray.gain, gainFor());
    gl.uniform1f(ray.spin, TIERS[tierIdx].live ? 0 : -(t - T0) * 0.05);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, skyTex);
    if (skyCanvas && skyCanvas.width > 1) {
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, skyCanvas);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    }
    gl.uniform1i(ray.sky, 1);
    gl.uniform1f(ray.hasSky, skyCanvas ? 1 : 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (glow && glowCanvas) {
      glow.globalCompositeOperation = "copy";
      glow.drawImage(canvas, 0, 0, glowCanvas.width, glowCanvas.height);
      glow.globalCompositeOperation = "multiply";
      glow.drawImage(glowCanvas, 0, 0);
    }
  };

  let clock = T0;
  draw(clock);
  requestAnimationFrame(() => root.classList.add("ready"));

  const control: BlackHoleControl = {
    setElevation(deg) {
      elev = (Math.max(0.5, Math.min(89, deg)) * Math.PI) / 180;
      if (reduced) {
        draw(clock);
        placeOrbiters();
      }
    },
    setActive(on) {
      active = on;
    },
  };
  (root as HTMLElement & { bh?: BlackHoleControl }).bh = control;
  root.dispatchEvent(new CustomEvent("bh:ready", { detail: control }));
  if (reduced) return control;

  let visible = true;
  new IntersectionObserver(([e]) => (visible = e.isIntersecting)).observe(root);

  // Adaptive quality: watch the first frames; if slow, step down a tier, then lower resolution.
  const start = performance.now();
  let last = 0, measured = 0, slow = 0;
  const loop = (now: number) => {
    requestAnimationFrame(loop);
    if (!active || !visible || document.hidden || now - last < 33) return;
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
    last = now;
    yaw += (yawTarget - yaw) * 0.06;
    tilt += (tiltTarget - tilt) * 0.06;
    if (!paused) orbitClock += dt;
    clock = T0 + (now - start) / 1000;
    const t0 = performance.now();
    draw(clock);
    placeOrbiters();
    if (measured < 45) {
      gl.finish();
      measured++;
      if (performance.now() - t0 > 30 && ++slow > 6) {
        slow = 0;
        measured = 0;
        if (tierIdx < TIERS.length - 1) setTier(tierIdx + 1);
        else if (scale > 0.4) {
          scale *= 0.75;
          resize();
        }
      }
    }
  };
  requestAnimationFrame(loop);
  return control;
}

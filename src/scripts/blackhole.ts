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
out float vB;
void main() {
  // 12 vertices per streak = 6 line segments: vertex k sits at trail point (k+1)/2 of 0..6.
  float f = float((gl_VertexID + 1) / 2) / 6.0;
  float w = 2.2 / pow(aP.x, 1.5);               // Keplerian: inner streaks orbit faster
  float a = aP.y + w * uTime - aP.z * f;         // head at f = 0, trail behind it
  gl_Position = vec4(aP.x * vec2(cos(a), sin(a)) / uROut, 0.0, 1.0);
  vB = aP.w * pow(1.0 - f, 1.4);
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
out vec4 outColor;

const float RIN = 2.6;
const float ROUT = 13.0;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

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

  // Relativistic beaming: the side moving toward us is brighter.
  vec3 vdir = vec3(-p.z, 0.0, p.x) / r;
  float beta = min(0.6, sqrt(0.5 / (r - 1.0)));
  float D = 1.0 / (inversesqrt(1.0 - beta * beta) * (1.0 - beta * dot(vdir, -rd)));
  dens *= mix(1.0, D * D * D, 0.5);

  return vec4(vec3(1.0, 0.985, 0.96) * dens, clamp(dens * 0.85, 0.0, 0.97));
}

vec3 stars(vec3 d) {
  vec2 uv = vec2(atan(d.z, d.x), asin(clamp(d.y, -1.0, 1.0)));
  vec3 c = vec3(0.0);
  for (int k = 0; k < 2; k++) {
    float sc = k == 0 ? 90.0 : 230.0;
    vec2 g = uv * sc;
    vec2 id = floor(g);
    vec2 f = fract(g) - 0.5;
    float h = hash12(id + float(k) * 17.0);
    float thr = k == 0 ? 0.972 : 0.986;
    if (h > thr) {
      vec2 off = vec2(hash12(id + 3.1), hash12(id + 7.7)) - 0.5;
      float dd = length(f - off * 0.6);
      float b = (h - thr) / (1.0 - thr);
      c += vec3(smoothstep(0.16, 0.0, dd)) * (0.25 + 1.4 * b * b) * (k == 0 ? 1.0 : 0.55);
    }
  }
  return c;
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

  if (escaped) col += trans * stars(normalize(vel));

  col = vec3(1.0) - exp(-col * 1.35);
  col = pow(col, vec3(0.92));
  vec2 q = gl_FragCoord.xy / uRes - 0.5;
  col *= 1.0 - 0.35 * dot(q, q);
  outColor = vec4(col, 1.0);
}`;

export const DEFAULT_ELEV_DEG = 8.5;
const DIST = 30;
const ROLL = 0.13;
const ORBIT_R = 17;
const ORBIT_PERIOD = 90; // seconds per lap for the world stars
const RIN = 2.6, ROUT = 13;
const T0 = 14;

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

// Same camera as the shader, without lensing: where a world point lands on screen (0..1) and its depth.
function project(p: V3, aspect: number, elev: number, yaw: number) {
  const { cam, tan } = camera(aspect, elev, yaw);
  const fwd = norm(sub([0, 0, 0], cam));
  const right = norm(cross(fwd, [0, 1, 0]));
  const up = cross(right, fwd);
  const rel = sub(p, cam);
  const z = dot(rel, fwd);
  const x = dot(rel, right) / z;
  const y = dot(rel, up) / z;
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
  let orbitClock = 0, paused = false;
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
      const a = base + (orbitClock / ORBIT_PERIOD) * Math.PI * 2;
      const p = project([ORBIT_R * Math.cos(a), 0, ORBIT_R * Math.sin(a)], aspect, e, yaw);
      el.style.setProperty("--x", `${(p.x * 100).toFixed(3)}%`);
      el.style.setProperty("--y", `${(p.y * 100).toFixed(3)}%`);
      // Far side of the orbit, near the middle of the screen: it's behind the disk, so dim it.
      const far = Math.max(0, Math.sin(a));
      const central = Math.max(0, 1 - Math.abs(p.x - 0.5) / 0.28);
      el.style.setProperty("--behind", (far * central).toFixed(3));
      el.style.zIndex = Math.sin(a) > 0 ? "1" : "3";
      if (trail) {
        const color = getComputedStyle(el).getPropertyValue("--c").trim() || "#fff";
        const steps = 36;
        let prev: { x: number; y: number } | null = null;
        for (let k = 0; k <= steps; k++) {
          const ak = a - (k / steps) * 0.55; // trail spans ~31° behind the star
          const q = project([ORBIT_R * Math.cos(ak), 0, ORBIT_R * Math.sin(ak)], aspect, e, yaw);
          if (prev) {
            trail.beginPath();
            trail.moveTo(prev.x * w, prev.y * h);
            trail.lineTo(q.x * w, q.y * h);
            trail.strokeStyle = color;
            trail.globalAlpha = 0.45 * (1 - k / steps) * (1 - 0.7 * far * central);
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
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "high-performance" });
  if (!gl) {
    root.classList.add("nogl");
    return null;
  }
  const floatTarget = !!gl.getExtension("EXT_color_buffer_float");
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
  };
  const part = { time: gl.getUniformLocation(partProg, "uTime"), rout: gl.getUniformLocation(partProg, "uROut") };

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
    gl.texStorage2D(gl.TEXTURE_2D, levels, floatTarget ? gl.RGBA16F : gl.RGBA8, texSize, texSize);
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
  const gainFor = () => (floatTarget ? 1.9 : 2.2) * (texSize / 2048) * (60000 / nParticles);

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

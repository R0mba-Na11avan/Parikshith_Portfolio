// Ray-traced Schwarzschild black hole for the hub.
// Units: Schwarzschild radius = 1. Each pixel's light ray is integrated backwards with the
// photon-orbit acceleration a = -1.5 h^2 x / r^5 (h = |x × v|), which reproduces the bending that
// wraps the far side of the disk over the top of the shadow. The disk sits in the y = 0 plane.

const VERT = `#version 300 es
in vec2 p;
void main() { gl_Position = vec4(p, 0.0, 1.0); }`;

const FRAG = `#version 300 es
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform vec3 uCam;
uniform vec2 uTan;
uniform float uRoll;
out vec4 outColor;

const float RIN = 2.6;
const float ROUT = 13.0;

float hash13(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float noise3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash13(i), hash13(i + vec3(1, 0, 0)), u.x), mix(hash13(i + vec3(0, 1, 0)), hash13(i + vec3(1, 1, 0)), u.x), u.y),
    mix(mix(hash13(i + vec3(0, 0, 1)), hash13(i + vec3(1, 0, 1)), u.x), mix(hash13(i + vec3(0, 1, 1)), hash13(i + vec3(1, 1, 1)), u.x), u.y),
    u.z);
}

// Wispy streaks: noise sampled on a circle (no seam at phi = pi), stretched along the orbit, then
// domain-warped so the arcs wander in radius instead of forming clean concentric rings.
float streaks(float r, float a) {
  vec3 base = vec3(r * 1.25, cos(a) * 2.8, sin(a) * 2.8);
  float warp = noise3(base * vec3(0.8, 0.55, 0.55) + 11.0) - 0.5;
  vec3 q = base + vec3(warp * 2.4, 0.0, 0.0);
  float s = 0.0, amp = 0.5;
  for (int i = 0; i < 5; i++) {
    float n = noise3(q);
    s += amp * (1.0 - abs(2.0 * n - 1.0));
    q = q * vec3(2.05, 1.55, 1.55) + 7.3;
    amp *= 0.52;
  }
  return s;
}

// lod = 1 for the direct image, 0 for lensed images squeezed into a few pixels (else they alias).
vec4 disk(vec3 p, vec3 rd, float lod) {
  float r = length(p.xz);
  if (r < RIN || r > ROUT) return vec4(0.0);
  float phi = atan(p.z, p.x);
  float w = 2.2 / pow(r, 1.5);
  // Differential rotation winds noise up forever, so cross-fade two phases of a 36 s cycle.
  float P = 36.0;
  float t1 = mod(uTime, P), t2 = mod(uTime + P * 0.5, P);
  float k = abs(t1 / P - 0.5) * 2.0;
  float n = mix(streaks(r, phi - w * t1), streaks(r, phi - w * t2 + 2.0), k);
  n = mix(0.5, n, lod);
  n = pow(clamp(n, 0.0, 1.0), 2.6) * 3.2;

  float prof = smoothstep(RIN, RIN + 0.35, r) * pow(RIN / r, 1.9) * smoothstep(ROUT, ROUT - 6.0, r);
  float dens = prof * (0.45 + n);

  // Relativistic beaming: the side moving toward us is brighter.
  vec3 vdir = vec3(-p.z, 0.0, p.x) / r;
  float beta = min(0.6, sqrt(0.5 / (r - 1.0)));
  float cosT = dot(vdir, -rd);
  float D = 1.0 / (inversesqrt(1.0 - beta * beta) * (1.0 - beta * cosT));
  dens *= mix(1.0, D * D * D, 0.55);

  vec3 col = vec3(1.0, 0.985, 0.96) * dens * 3.4;
  float alpha = clamp(prof * (0.6 + n) * 1.6, 0.0, 0.98);
  return vec4(col, alpha);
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

  for (int i = 0; i < 520; i++) {
    float r2 = dot(pos, pos);
    float r = sqrt(r2);
    if (r < 1.0) break;
    if (r > 48.0 && dot(pos, vel) > 0.0) { escaped = true; break; }

    float dt = clamp(0.042 * r * r / (1.0 + r), 0.008, 1.2) * mix(0.35, 1.0, smoothstep(1.4, 3.2, r));
    vec3 acc = -1.5 * h2 * pos / (r2 * r2 * r);
    vec3 nvel = vel + acc * dt;
    vec3 npos = pos + nvel * dt;

    if (pos.y * npos.y < 0.0) {
      float t = pos.y / (pos.y - npos.y);
      vec4 d = disk(mix(pos, npos, t), normalize(nvel), hits == 0 ? 1.0 : 0.0);
      hits++;
      col += trans * d.rgb;
      trans *= 1.0 - d.a;
      if (trans < 0.02) break;
    }

    // Polar jet: a thin glowing column along the spin axis that fades with height.
    float rho = length(npos.xz);
    float ay = abs(npos.y);
    float jw = 0.18 + 0.055 * ay;
    float flick = 0.8 + 0.2 * sin(uTime * 2.3 + ay * 0.9);
    float jet = exp(-(rho * rho) / (jw * jw)) * smoothstep(1.4, 3.0, ay) * exp(-ay / 9.0) * flick;
    // Faint haze hugging the disk plane.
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

type V3 = [number, number, number];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V3): V3 => {
  const l = Math.hypot(...a);
  return [a[0] / l, a[1] / l, a[2] / l];
};

function camera(aspect: number, elev: number) {
  const cam: V3 = [0, DIST * Math.sin(elev), -DIST * Math.cos(elev)];
  const tx = Math.max(0.8, 0.44 * aspect);
  return { cam, tan: [tx, tx / aspect] as [number, number] };
}

// Same camera as the shader, without lensing: where a point in the disk plane lands on screen (0..1).
function project(p: V3, aspect: number, elev: number) {
  const { cam, tan } = camera(aspect, elev);
  const fwd = norm(sub([0, 0, 0], cam));
  const right = norm(cross(fwd, [0, 1, 0]));
  const up = cross(right, fwd);
  const rel = sub(p, cam);
  const z = dot(rel, fwd);
  const x = dot(rel, right) / z;
  const y = dot(rel, up) / z;
  // undo the shader's roll (shader rotates screen -> view, so apply the inverse here)
  const cr = Math.cos(-ROLL), sr = Math.sin(-ROLL);
  const sx = (cr * x - sr * y) / tan[0];
  const sy = (sr * x + cr * y) / tan[1];
  return { x: (sx + 1) / 2, y: 1 - (sy + 1) / 2 };
}

function compile(gl: WebGL2RenderingContext, type: number, src: string) {
  const s = gl.createShader(type)!;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader error");
  return s;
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
  const canvas = root.querySelector<HTMLCanvasElement>("canvas:not(.glow)")!;
  const glowCanvas = root.querySelector<HTMLCanvasElement>("canvas.glow");
  const glow = glowCanvas?.getContext("2d") ?? null;
  const hole = root.querySelector<HTMLElement>(".hole")!;
  const orbiters = [...root.querySelectorAll<HTMLElement>(".world")];
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const layout = () => {
    const w = root.clientWidth, h = root.clientHeight;
    const aspect = w / h;
    for (const el of orbiters) {
      const a = (Number(el.dataset.angle) * Math.PI) / 180;
      const p = project([ORBIT_R * Math.cos(a), 0, ORBIT_R * Math.sin(a)], aspect, elev);
      el.style.setProperty("--x", `${(p.x * 100).toFixed(2)}%`);
      el.style.setProperty("--y", `${(p.y * 100).toFixed(2)}%`);
    }
    // Shadow radius: critical impact parameter b = 3√3/2 ≈ 2.6 Rs, seen from DIST.
    const { tan } = camera(aspect, elev);
    const shadow = (2.6 / DIST / tan[1]) * h;
    hole.style.setProperty("--hole", `${Math.round(shadow * 1.1)}px`);
  };
  layout();
  new ResizeObserver(layout).observe(root);

  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "high-performance" });
  if (!gl) {
    root.classList.add("nogl");
    return null;
  }

  let prog: WebGLProgram;
  try {
    prog = gl.createProgram()!;
    gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? "link error");
  } catch (e) {
    console.warn("Black hole shader failed, using fallback.", e);
    root.classList.add("nogl");
    return null;
  }
  gl.useProgram(prog);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "p");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  const u = {
    res: gl.getUniformLocation(prog, "uRes"),
    time: gl.getUniformLocation(prog, "uTime"),
    cam: gl.getUniformLocation(prog, "uCam"),
    tan: gl.getUniformLocation(prog, "uTan"),
    roll: gl.getUniformLocation(prog, "uRoll"),
  };

  // Render below native resolution; the disk is soft so upscaling is invisible. Drops further if slow.
  let scale = 0.7;
  const resize = () => {
    const w = Math.max(1, Math.round(root.clientWidth * scale));
    const h = Math.max(1, Math.round(root.clientHeight * scale));
    const cap = Math.min(1, 1100 / w);
    canvas.width = Math.round(w * cap);
    canvas.height = Math.round(h * cap);
    gl.viewport(0, 0, canvas.width, canvas.height);
    if (glowCanvas) {
      // Quarter-resolution copy, blurred by CSS and screen-blended on top: a cheap bloom.
      glowCanvas.width = Math.max(1, Math.round(canvas.width / 4));
      glowCanvas.height = Math.max(1, Math.round(canvas.height / 4));
    }
  };
  resize();
  new ResizeObserver(resize).observe(root);

  const draw = (t: number) => {
    const aspect = root.clientWidth / root.clientHeight;
    const { cam, tan } = camera(aspect, elev);
    gl.uniform2f(u.res, canvas.width, canvas.height);
    gl.uniform1f(u.time, t);
    gl.uniform3f(u.cam, cam[0], cam[1], cam[2]);
    gl.uniform2f(u.tan, tan[0], tan[1]);
    gl.uniform1f(u.roll, ROLL);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (glow && glowCanvas) {
      glow.globalCompositeOperation = "copy";
      glow.drawImage(canvas, 0, 0, glowCanvas.width, glowCanvas.height);
      // Keep only the bright parts so stars and dim haze don't bloom.
      glow.globalCompositeOperation = "multiply";
      glow.drawImage(glowCanvas, 0, 0);
    }
  };

  const start = performance.now();
  const T0 = 14; // start mid-cycle so the first frame already looks settled
  draw(T0);
  requestAnimationFrame(() => root.classList.add("ready"));

  let clock = T0;
  const control: BlackHoleControl = {
    setElevation(deg) {
      elev = (Math.max(0.5, Math.min(89, deg)) * Math.PI) / 180;
      layout();
      if (reduced) draw(clock);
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

  let last = 0, slowFrames = 0, frames = 0;
  const loop = (now: number) => {
    requestAnimationFrame(loop);
    if (!active || !visible || document.hidden || now - last < 33) return;
    const t0 = performance.now();
    clock = T0 + (now - start) / 1000;
    draw(clock);
    last = now;
    if (frames >= 60) return;
    gl.finish();
    const cost = performance.now() - t0;
    if (++frames < 60 && cost > 30 && ++slowFrames > 5 && scale > 0.36) {
      scale *= 0.75;
      slowFrames = 0;
      resize();
    }
  };
  requestAnimationFrame(loop);
  return control;
}

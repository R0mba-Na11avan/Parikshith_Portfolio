/* World reveals. Inlined at the start of every page's <body> (classic script, no imports) so a
 * page can cover itself with the exact last frame of the hub's transition before its first paint,
 * then carve the live page out from under it:
 *   hardware  a laser cuts the page out of a blank soldermask sheet
 *   software  a band of code glyphs washes down the screen, decoding the page behind it
 *   research  ink blots spread from the impact point; the page bleeds through them
 *   cv        darkness, then a ring of light opens from a point (the hole run in reverse)
 * The hub's transition acts reuse the scene drawing here (window.__reveal), so the hub's last
 * frame and the page's first frame are pixel-identical. Plays when sessionStorage "reveal" is
 * set: by the hub (full act), its skip (fast), or a top-nav world link (reveal only). */
(function () {
  if (window.__reveal) return;
  var R = (window.__reveal = {});
  var reduced = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  var BG = (R.BG = { hardware: "#060706", software: "#07060b", research: "#f4f1ea", cv: "#000000" });
  var ACCENT = (R.ACCENT = { hardware: "#d9824b", software: "#a78bfa", research: "#8fb3ff", cv: "#ffffff" });
  var DUR = (R.REVEAL = { hardware: 1.2, software: 0.7, research: 0.8, cv: 1.3 });

  function clamp(x, a, b) { a = a === undefined ? 0 : a; b = b === undefined ? 1 : b; return Math.min(b, Math.max(a, x)); }
  function seg(t, a, b) { return clamp((t - a) / (b - a)); }
  function smooth(t) { return t * t * (3 - 2 * t); }
  function easeIn(t) { return t * t * t; }
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rng(seed) { var s = seed; return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
  function hexA(hex, a) {
    var n = parseInt(hex.slice(1), 16);
    return "rgba(" + ((n >> 16) & 255) + "," + ((n >> 8) & 255) + "," + (n & 255) + "," + clamp(a).toFixed(3) + ")";
  }
  function hash(a, b) {
    var h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  }
  R.u = { clamp: clamp, seg: seg, smooth: smooth, easeIn: easeIn, easeOut: easeOut, lerp: lerp, rng: rng, hexA: hexA };

  // ---------------------------------------------------------------------------------------------
  // Software: code-glyph rain (violet) and the build terminal
  // ---------------------------------------------------------------------------------------------
  var GLYPHS = "0123456789abcdef{}[]();<>=+-*/&|^~!?:#%";
  var MONO = "'IBM Plex Mono', ui-monospace, monospace";

  R.rain = function (ctx, W, H, t, alpha) {
    if (alpha <= 0) return;
    var fs = Math.max(13, Math.min(20, W / 80));
    var cols = Math.ceil(W / fs), rows = Math.ceil(H / fs) + 1;
    ctx.font = fs + "px " + MONO;
    ctx.textBaseline = "top";
    for (var c = 0; c < cols; c++) {
      var speed = 9 + hash(c, 1) * 16; // rows per second
      var len = 8 + Math.floor(hash(c, 2) * 20);
      var span = rows + len + 6;
      var head = (t * speed + hash(c, 3) * span) % span;
      for (var k = 0; k < len; k++) {
        var row = Math.floor(head) - k;
        if (row < 0 || row >= rows) continue;
        var ch = GLYPHS[Math.floor(hash(c * 131 + row, Math.floor(t * 7) + k * 3) * GLYPHS.length)];
        var b = k === 0 ? 1 : 0.85 * Math.pow(1 - k / len, 1.5);
        ctx.fillStyle = k === 0 ? "rgba(236,230,255," + (alpha * b).toFixed(3) + ")" : hexA(ACCENT.software, alpha * b);
        ctx.fillText(ch, c * fs, row * fs);
      }
    }
  };

  function termLines(symbols) {
    var hex = function (n) { return "0x" + n.toString(16).padStart(8, "0"); };
    var L = [{ t: "$ make software", c: "#ffffff" }];
    symbols.forEach(function (s) { L.push({ t: "cc -O2 -c src/" + s + ".c -o build/" + s + ".o", c: "#8f8aa3" }); });
    L.push({ t: "ld -T portfolio.ld -Map=software.map -o software.elf", c: "#8f8aa3" });
    L.push({ t: "", c: "" });
    L.push({ t: "Memory map", c: ACCENT.software });
    L.push({ t: ".featured  " + hex(0x400000) + "   <_start>: " + (symbols[0] || "ohmen"), c: "#e4e1ee" });
    symbols.slice(1).forEach(function (s, i) { L.push({ t: "  " + hex(0x410000 + i * 0x1000) + "  T  " + s, c: "#e4e1ee" }); });
    L.push({ t: "", c: "" });
    L.push({ t: "software.elf: linked. loading", c: ACCENT.software });
    return L;
  }

  // Terminal window with the build log; p in [0,1] is how far the log has run.
  R.terminal = function (ctx, W, H, symbols, p, alpha) {
    if (alpha <= 0) return;
    var lines = termLines(symbols);
    var fs = Math.max(13, Math.min(18, W / 64)), lh = fs * 1.6;
    var bw = Math.min(W - 32, 900), bh = lines.length * lh + fs * 4.2;
    var bx = (W - bw) / 2, by = Math.max(16, (H - bh) / 2);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = "rgba(7,6,11,0.94)";
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = hexA(ACCENT.software, 0.7);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
    ctx.fillStyle = hexA(ACCENT.software, 0.16);
    ctx.fillRect(bx, by, bw, fs * 1.9);
    ctx.font = fs * 0.8 + "px " + MONO;
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#8f8aa3";
    ctx.fillText("~/portfolio — make", bx + fs, by + fs * 0.95);
    ctx.font = fs + "px " + MONO;
    ctx.textBaseline = "top";
    var x0 = bx + fs * 1.2, y0 = by + fs * 2.8;
    var typed = Math.floor(lines[0].t.length * seg(p, 0, 0.18));
    var shown = p < 0.18 ? 1 : 1 + Math.floor((lines.length - 1) * seg(p, 0.2, 1));
    for (var i = 0; i < shown && i < lines.length; i++) {
      ctx.fillStyle = lines[i].c || "#fff";
      ctx.fillText(i === 0 ? lines[0].t.slice(0, typed) : lines[i].t, x0, y0 + i * lh);
    }
    var ci = Math.min(shown, lines.length) - 1;
    var cl = ci === 0 ? lines[0].t.slice(0, typed) : lines[ci].t;
    ctx.fillStyle = ACCENT.software;
    ctx.fillRect(x0 + ctx.measureText(cl).width + 4, y0 + ci * lh, fs * 0.6, fs * 1.15);
    ctx.restore();
  };

  // The whole Software act at local time u (the hub plays it; u = 1 is its last frame).
  R.sceneSoftware = function (ctx, W, H, u, symbols, t) {
    ctx.fillStyle = BG.software;
    ctx.globalAlpha = clamp(0.92 + 0.08 * seg(u, 0, 0.1));
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
    R.rain(ctx, W, H, t, seg(u, 0, 0.25) * lerp(1, 0.4, seg(u, 0.28, 0.42)));
    R.terminal(ctx, W, H, symbols, seg(u, 0.42, 0.98), seg(u, 0.3, 0.42));
  };

  // ---------------------------------------------------------------------------------------------
  // Research: the big apple, tumbling, with the camera tracking its fall
  // ---------------------------------------------------------------------------------------------
  function appleShape(ctx) {
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.bezierCurveTo(-10, -24, -30, -18, -30, 2);
    ctx.bezierCurveTo(-30, 22, -14, 32, 0, 26);
    ctx.bezierCurveTo(14, 32, 30, 22, 30, 2);
    ctx.bezierCurveTo(30, -18, 10, -24, 0, -14);
    ctx.moveTo(0, -14);
    ctx.quadraticCurveTo(2, -24, 6, -30);
    ctx.moveTo(4, -24);
    ctx.quadraticCurveTo(16, -34, 22, -24);
    ctx.quadraticCurveTo(12, -20, 4, -24);
  }
  R.drawApple = function (ctx, x, y, k, rot, a, squash) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(k * (1 + squash * 0.25), k * (1 - squash * 0.3));
    appleShape(ctx);
    ctx.fillStyle = "rgba(10,12,20," + (0.85 * a).toFixed(3) + ")";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255," + a.toFixed(3) + ")";
    ctx.lineWidth = 2.2 / k;
    ctx.stroke();
    ctx.restore();
  };
  function researchLayout(W, H) {
    var k = (0.4 * H) / 56; // the apple is ~40% of the screen tall
    return { k: k, ax: W / 2, ay0: H * 0.42, ay1: H * 0.52, groundY: H * 0.52 + 26 * k, fallWorld: 2.4 * H };
  }
  // The ripple is real water-wave physics, not a drawn curve: the Cauchy–Poisson splash. The
  // impact leaves a smooth crater; every wavelength k then travels with the capillary-gravity
  // dispersion relation ω² = g·k + s·k³ (gravity for long waves, surface tension for short), so
  // the crater collapses, rebounds and spreads into a ripple train with fine ripples racing ahead
  // of the swells. Summing the modes directly is exact, smooth (no kink) and deterministic.
  // Units: x in screen widths, t in seconds.
  var RIP = { g: 55, s: 0.0007, sigma: 0.022, nu: 1.2e-5, dk: Math.PI / 2, kmax: 300, pts: 360 };
  var ripModes = (function () {
    var m = [];
    // k = 0 (the crater's average) is left out so the surface settles back onto the ground line
    for (var k = RIP.dk; k <= RIP.kmax; k += RIP.dk) {
      var a = (RIP.dk / Math.PI) * Math.exp(-0.5 * k * k * RIP.sigma * RIP.sigma);
      m.push({ k: k, a: a, w: Math.sqrt(RIP.g * k + RIP.s * k * k * k) });
    }
    return m;
  })();
  // surface height at points across the screen, t seconds after impact at x0 (crater depth = 1)
  function rippleAt(x0, t, out) {
    var n = RIP.pts;
    for (var i = 0; i < n; i++) out[i] = 0;
    for (var j = 0; j < ripModes.length; j++) {
      var M = ripModes[j];
      var amp = -M.a * Math.cos(M.w * t) * Math.exp(-RIP.nu * M.k * M.k * t * 60);
      if (Math.abs(amp) < 1e-6) continue;
      for (var q = 0; q < n; q++) out[q] += amp * Math.cos(M.k * (q / (n - 1) - x0));
    }
    return out;
  }
  var ripBuf = new Float32Array(RIP.pts);

  // u in [0, IMPACT]: the tracked, tumbling fall. After IMPACT the apple sinks away into a ripple
  // that runs out along the ground; u = 1 (the act's last frame) is the ripple with no apple.
  var IMPACT = 0.72;
  R.sceneResearch = function (ctx, W, H, u, morph) {
    var L = researchLayout(W, H);
    ctx.fillStyle = "#000";
    ctx.globalAlpha = clamp(0.92 + 0.08 * seg(u, 0, 0.1));
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
    var fu = Math.min(1, u / IMPACT);
    var f = fu * fu; // distance fallen (fraction): constant acceleration
    var d = f * L.fallWorld, v = 2 * fu * L.fallWorld * (u > IMPACT ? 0 : 1); // camera offset and speed
    var r = rng(11);
    ctx.lineCap = "round";
    for (var i = 0; i < 170; i++) {
      var sx = r() * W, sy0 = r() * (H + 60), b = 0.25 + r() * 0.6;
      var y = (((sy0 - d) % (H + 60)) + (H + 60)) % (H + 60) - 30;
      var streak = 1 + v * 0.012;
      ctx.strokeStyle = "rgba(255,255,255," + (b * (1 - 0.3 * fu)).toFixed(3) + ")";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(sx, y);
      ctx.lineTo(sx, y + streak);
      ctx.stroke();
    }
    var ay = lerp(L.ay0, L.ay1, fu);
    // the ground rises into view as the apple nears it
    var gy = L.groundY + (1 - f) * L.fallWorld * 0.35;
    if (gy < H + 4 && u <= IMPACT) {
      ctx.strokeStyle = "rgba(255,255,255,0.6)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(W, gy);
      ctx.stroke();
      var g = ctx.createLinearGradient(0, gy, 0, gy + 160);
      g.addColorStop(0, "rgba(143,179,255,0.12)");
      g.addColorStop(1, "rgba(143,179,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, gy, W, 160);
    }
    // the ripple: a damped wave running out from the impact along the ground
    var surf = null;
    if (u > IMPACT) {
      var h = rippleAt(L.ax / W, seg(u, IMPACT, 1) * 0.55, ripBuf); // 0.55 s of ripple
      var scale = H * 0.05;
      surf = new Array(RIP.pts);
      for (var i2 = 0; i2 < RIP.pts; i2++) {
        // gentle compression so the small trailing ripples stay visible next to the crater
        var hv = h[i2], sh = (hv < 0 ? -1 : 1) * Math.pow(Math.abs(hv), 0.75);
        surf[i2] = [(i2 / (RIP.pts - 1)) * W, L.groundY - sh * scale];
      }
      // the water body: filled under the moving surface, glowing just below it
      ctx.beginPath();
      ctx.moveTo(0, H);
      for (var i3 = 0; i3 < RIP.pts; i3++) ctx.lineTo(surf[i3][0], surf[i3][1]);
      ctx.lineTo(W, H);
      ctx.closePath();
      var wg = ctx.createLinearGradient(0, L.groundY - H * 0.06, 0, L.groundY + 170);
      wg.addColorStop(0, "rgba(143,179,255,0.16)");
      wg.addColorStop(0.35, "rgba(143,179,255,0.1)");
      wg.addColorStop(1, "rgba(143,179,255,0)");
      ctx.fillStyle = wg;
      ctx.fill();
      // the surface line
      ctx.strokeStyle = "#8fb3ff";
      ctx.lineWidth = 2.2;
      ctx.lineJoin = "round";
      ctx.beginPath();
      for (var i4 = 0; i4 < RIP.pts; i4++) {
        if (i4 === 0) ctx.moveTo(surf[i4][0], surf[i4][1]);
        else ctx.lineTo(surf[i4][0], surf[i4][1]);
      }
      ctx.stroke();
    }
    // the apple, tumbling faster as it falls; at impact it squashes and sinks into the ripple
    var gone = seg(u, IMPACT, IMPACT + 0.09);
    if (gone < 1) {
      var rot = 0.25 * fu + 5.5 * fu * fu;
      ctx.save();
      ctx.beginPath(); // the water swallows it: clip to everything above the moving surface
      if (surf) {
        ctx.moveTo(0, 0);
        ctx.lineTo(W, 0);
        for (var i5 = RIP.pts - 1; i5 >= 0; i5--) ctx.lineTo(surf[i5][0], surf[i5][1]);
        ctx.closePath();
      } else ctx.rect(0, 0, W, L.groundY);
      ctx.clip();
      R.drawApple(ctx, L.ax, ay + gone * L.k * 40, L.k, rot, (morph === undefined ? 1 : morph) * (1 - gone), u > IMPACT ? 1 : 0);
      ctx.restore();
    }
  };

  // ---------------------------------------------------------------------------------------------
  // Hardware: the blank soldermask sheet the shatter leaves behind
  // ---------------------------------------------------------------------------------------------
  // The dotted grid is ~10k tiny squares at 1080p: draw it once to an off-screen canvas and copy
  // that each frame, instead of repainting every dot 60 times a second.
  var sheetCache = null;
  R.sheet = function (ctx, W, H, gridA) {
    var sc = ctx.getTransform ? ctx.getTransform().a : 1;
    var key = W + "x" + H + "@" + sc + ":" + gridA;
    if (!sheetCache || sheetCache.key !== key) {
      var c = document.createElement("canvas");
      c.width = Math.round(W * sc);
      c.height = Math.round(H * sc);
      var x2 = c.getContext("2d");
      x2.scale(sc, sc);
      x2.fillStyle = BG.hardware;
      x2.fillRect(0, 0, W, H);
      if (gridA > 0) {
        x2.fillStyle = "rgba(255,255,255," + (0.05 * gridA).toFixed(3) + ")";
        for (var y = 7; y < H; y += 14) for (var x = 7; x < W; x += 14) x2.fillRect(x, y, 1.2, 1.2);
      }
      sheetCache = { key: key, canvas: c };
    }
    ctx.drawImage(sheetCache.canvas, 0, 0, W, H);
  };

  // ---------------------------------------------------------------------------------------------
  // Reveals (run on the destination page)
  // ---------------------------------------------------------------------------------------------
  function laserTargets() {
    var sel = ".nav .wrap, main h1, main .lede, main .label, .board, .featured, .system, .zone, .comp .body, .titleblock, main header";
    var out = [];
    document.querySelectorAll(sel).forEach(function (el) {
      var b = el.getBoundingClientRect();
      if (b.width < 8 || b.height < 8 || b.bottom < 0 || b.top > innerHeight) return;
      out.push({ x: b.left - 4, y: b.top - 4, w: b.width + 8, h: b.height + 8 });
    });
    out.sort(function (a, b) { return a.y - b.y || a.x - b.x; });
    return out.slice(0, 12);
  }

  function inkBlobs(W, H, ix, iy) {
    var r = rng(23), blobs = [];
    var diag = Math.hypot(W, H);
    blobs.push({ x: ix, y: iy, R: diag * 0.95, d0: 0.05, d1: 1, main: true });
    for (var i = 0; i < 16; i++) {
      var a = -Math.PI * r(), dist = (0.08 + r() * 0.5) * diag;
      blobs.push({ x: ix + Math.cos(a) * dist * 1.3, y: iy + Math.sin(a) * dist, R: (0.03 + r() * 0.12) * diag, d0: 0.02 + r() * 0.22, d1: 0.45 + r() * 0.3 });
    }
    for (var j = 0; j < 9; j++) {
      blobs.push({ x: r() * W, y: r() * H * 0.8, R: (0.12 + r() * 0.2) * diag, d0: 0.35 + r() * 0.3, d1: 0.95 });
    }
    blobs.forEach(function (b) {
      b.ph = [r() * 6.28, r() * 6.28, r() * 6.28];
      b.am = [0.1 + r() * 0.1, 0.05 + r() * 0.07, 0.03 + r() * 0.05];
    });
    return blobs;
  }
  function blobPath(ctx, b, rad) {
    ctx.moveTo(b.x + rad * (1 + b.am[0] * Math.sin(b.ph[0])), b.y);
    for (var i = 1; i <= 48; i++) {
      var a = (i / 48) * Math.PI * 2;
      var k = 1 + b.am[0] * Math.sin(3 * a + b.ph[0]) + b.am[1] * Math.sin(7 * a + b.ph[1]) + b.am[2] * Math.sin(13 * a + b.ph[2]);
      ctx.lineTo(b.x + Math.cos(a) * rad * k, b.y + Math.sin(a) * rad * k);
    }
    ctx.closePath();
  }

  // ---------------------------------------------------------------------------------------------
  // CV wormhole: the live page, seen through the mouth of a wormhole. An SVG displacement filter
  // warps the real DOM: inside the mouth (radius rho) the whole page is squeezed in like a fisheye,
  // hardest at the rim (the Einstein ring); as rho grows the warp relaxes to nothing. The lens map
  // is regenerated each frame at low resolution (the field is smooth, so that's enough).
  // ---------------------------------------------------------------------------------------------
  function makeWormhole(el, W, H) {
    var NS = "http://www.w3.org/2000/svg";
    var top = el.getBoundingClientRect().top; // page is at the top on arrival
    var svg = document.createElementNS(NS, "svg");
    svg.setAttribute("width", "0");
    svg.setAttribute("height", "0");
    svg.setAttribute("aria-hidden", "true");
    svg.style.position = "absolute";
    svg.innerHTML =
      '<filter id="wh-lens" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" color-interpolation-filters="sRGB" ' +
      'x="0" y="' + -top + '" width="' + W + '" height="' + H + '">' +
      '<feFlood flood-color="rgb(128,128,128)" result="neutral"/>' +
      '<feImage id="wh-map" x="0" y="' + -top + '" width="' + W + '" height="' + H + '" preserveAspectRatio="none" result="map"/>' +
      '<feComposite in="map" in2="neutral" operator="over" result="field"/>' +
      '<feDisplacementMap id="wh-disp" in="SourceGraphic" in2="field" scale="0" xChannelSelector="R" yChannelSelector="G"/>' +
      "</filter>";
    document.body.appendChild(svg);
    var mapEl = svg.querySelector("#wh-map"), dispEl = svg.querySelector("#wh-disp");
    var mw = 160, mh = Math.max(40, Math.round((160 * H) / W));
    var mc = document.createElement("canvas");
    mc.width = mw;
    mc.height = mh;
    var mctx = mc.getContext("2d"), img = mctx.createImageData(mw, mh);
    var cx = W / 2, cy = H / 2, diag = Math.hypot(W, H) / 2;
    el.style.filter = "url(#wh-lens)";
    return {
      // rho: mouth radius in px; returns nothing, updates the filter
      set: function (rho) {
        var relax = smooth(seg(rho, diag * 0.35, diag * 1.15)); // 0 = full fisheye, 1 = flat
        var maxD = 1, i, x, y, px, py, dx, dy, r, src, d;
        var field = new Float32Array(mw * mh * 2);
        for (y = 0; y < mh; y++)
          for (x = 0; x < mw; x++) {
            px = ((x + 0.5) / mw) * W;
            py = ((y + 0.5) / mh) * H;
            dx = px - cx;
            dy = py - cy;
            r = Math.hypot(dx, dy) || 1e-3;
            i = (y * mw + x) * 2;
            if (r >= rho) continue; // outside the mouth: covered by darkness anyway
            // fisheye: the whole page (radius diag) squeezed into the mouth, steepest at the rim
            src = lerp(diag * Math.pow(r / rho, 0.62), r, relax);
            d = src - r;
            field[i] = (dx / r) * d;
            field[i + 1] = (dy / r) * d;
            maxD = Math.max(maxD, Math.abs(field[i]), Math.abs(field[i + 1]));
          }
        var S = maxD * 2.02;
        for (i = 0; i < mw * mh; i++) {
          img.data[i * 4] = Math.round(255 * (0.5 + field[i * 2] / S));
          img.data[i * 4 + 1] = Math.round(255 * (0.5 + field[i * 2 + 1] / S));
          img.data[i * 4 + 2] = 128;
          img.data[i * 4 + 3] = 255;
        }
        mctx.putImageData(img, 0, 0);
        mapEl.setAttribute("href", mc.toDataURL());
        dispEl.setAttribute("scale", (S * (1 - relax * 0.999)).toFixed(2));
      },
      done: function () {
        el.style.filter = "";
        svg.remove();
      },
    };
  }

  R.runReveal = function (spec) {
    if (reduced || !document.body) return;
    var world = spec.world, fast = spec.mode === "skip";
    var root = document.documentElement;
    root.setAttribute("data-revealing", "");
    var finished = false;
    var finish = function () {
      if (finished) return;
      finished = true;
      root.removeAttribute("data-revealing");
      document.dispatchEvent(new Event("reveal:done"));
    };
    setTimeout(finish, 5000); // never hold the page's heavy work back for long
    var dur = fast ? 0.3 : DUR[world];
    var cv = document.createElement("canvas");
    cv.setAttribute("aria-hidden", "true");
    cv.style.cssText = "position:fixed;inset:0;width:100vw;height:100vh;z-index:2147483000;pointer-events:none";
    document.body.prepend(cv);
    var ctx = cv.getContext("2d");
    var dpr = Math.min(window.devicePixelRatio || 1, 2), W = innerWidth, H = innerHeight;
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
    var symbols = spec.symbols || [];
    var rainT = spec.rainT || 0;
    var fromHub = spec.mode === "hub";
    var targets = null, blobs = null, mainEl = null, lens = null;
    var L = researchLayout(W, H);

    // The cover: the act's last frame (from the hub) or the reveal's starting state (nav/skip).
    function cover(now) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = "source-over";
      if (world === "hardware") R.sheet(ctx, W, H, 1);
      else if (world === "software") {
        ctx.fillStyle = BG.software;
        ctx.fillRect(0, 0, W, H);
        R.rain(ctx, W, H, rainT + now, fromHub ? 0.4 : 0.9);
        if (fromHub) R.terminal(ctx, W, H, symbols, 1, 1);
      } else if (world === "research") {
        if (fromHub) R.sceneResearch(ctx, W, H, 1);
        else {
          ctx.fillStyle = "#000";
          ctx.fillRect(0, 0, W, H);
        }
      } else {
        ctx.fillStyle = "#000";
        ctx.fillRect(0, 0, W, H);
      }
    }

    function frame(v, now) {
      cover(now);
      if (world === "hardware") {
        // laser: trace each target's outline, then cut it out; the sheet lifts at the end
        var n = targets.length || 1, per = 0.85 / n;
        var lx = W / 2, ly = -20;
        ctx.globalCompositeOperation = "destination-out";
        ctx.fillStyle = "#000"; // erase fully (alpha 1), whatever was drawn last
        targets.forEach(function (r, i) {
          if (v >= i * per + per) ctx.fillRect(r.x, r.y, r.w, r.h);
        });
        ctx.globalCompositeOperation = "source-over";
        ctx.lineCap = "round";
        targets.forEach(function (r, i) {
          var a = seg(v, i * per, i * per + per);
          if (a <= 0) return;
          var P = 2 * (r.w + r.h), d = a * P;
          var pts = [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h], [r.x, r.y]];
          var cool = seg(v, i * per + per, i * per + per + 0.25);
          ctx.strokeStyle = "rgba(255," + Math.round(160 - 90 * cool) + "," + Math.round(80 - 80 * cool) + "," + (0.9 * (1 - cool)).toFixed(3) + ")";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(pts[0][0], pts[0][1]);
          var acc = 0, hx = pts[0][0], hy = pts[0][1];
          for (var s = 0; s < 4; s++) {
            var sl = s % 2 === 0 ? r.w : r.h;
            var take = Math.min(sl, d - acc);
            if (take <= 0) break;
            var t2 = take / sl;
            hx = lerp(pts[s][0], pts[s + 1][0], t2);
            hy = lerp(pts[s][1], pts[s + 1][1], t2);
            ctx.lineTo(hx, hy);
            acc += sl;
          }
          ctx.stroke();
          if (a < 1) { lx = hx; ly = hy; }
        });
        if (v < 0.86) {
          // beam from the gantry and the hot point
          ctx.strokeStyle = "rgba(255,138,61,0.18)";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(lx, 0);
          ctx.lineTo(lx, ly);
          ctx.stroke();
          var g = ctx.createRadialGradient(lx, ly, 0, lx, ly, 22);
          g.addColorStop(0, "rgba(255,255,255,1)");
          g.addColorStop(0.25, "rgba(255,170,90,0.9)");
          g.addColorStop(1, "rgba(255,120,40,0)");
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(lx, ly, 22, 0, Math.PI * 2);
          ctx.fill();
          for (var q = 0; q < 6; q++) {
            var aa = hash(q, Math.floor(now * 30)) * Math.PI * 2, rr = 6 + hash(q + 9, Math.floor(now * 30)) * 18;
            ctx.fillStyle = "rgba(255,200,120,0.8)";
            ctx.fillRect(lx + Math.cos(aa) * rr, ly + Math.sin(aa) * rr, 1.6, 1.6);
          }
        }
        var lift = seg(v, 0.86, 1);
        if (lift > 0) {
          ctx.globalCompositeOperation = "destination-out";
          ctx.fillStyle = "rgba(0,0,0," + lift.toFixed(3) + ")";
          ctx.fillRect(0, 0, W, H);
        }
      } else if (world === "software") {
        // a band of glyphs washes down; above it the page is decoded
        var hb = H * 0.14, by = lerp(-hb, H + hb, easeIn(v) * 0.4 + v * 0.6);
        ctx.globalCompositeOperation = "destination-out";
        var gr = ctx.createLinearGradient(0, by - hb, 0, by);
        gr.addColorStop(0, "rgba(0,0,0,1)");
        gr.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = "#000";
        ctx.fillRect(0, 0, W, Math.max(0, by - hb));
        ctx.fillStyle = gr;
        ctx.fillRect(0, by - hb, W, hb);
        ctx.globalCompositeOperation = "source-over";
        var fs = Math.max(13, Math.min(20, W / 80));
        ctx.font = fs + "px " + MONO;
        ctx.textBaseline = "top";
        for (var yy = Math.floor((by - hb) / fs) * fs; yy < by + hb * 0.4; yy += fs) {
          var dist = Math.abs(yy - by) / hb;
          for (var xx = 0; xx < W; xx += fs) {
            var hv = hash(xx * 7 + yy, Math.floor(now * 20));
            if (hv > 1 - (1 - dist) * 0.9) continue;
            ctx.fillStyle = hv < 0.08 ? "rgba(255,255,255," + (1 - dist).toFixed(3) + ")" : hexA(ACCENT.software, (1 - dist) * 0.95);
            ctx.fillText(GLYPHS[Math.floor(hv * 1e4) % GLYPHS.length], xx, yy);
          }
        }
      } else if (world === "research") {
        // ink blots spread from the impact; the page bleeds through, tinted wet-ink blue, drying clear
        ctx.globalCompositeOperation = "destination-out";
        ctx.fillStyle = "#000";
        ctx.filter = "blur(" + Math.round(9 * dpr) + "px)"; // feathered edges
        ctx.beginPath();
        blobs.forEach(function (b) {
          var g2 = b.main ? easeIn(seg(v, b.d0, b.d1)) : easeOut(seg(v, b.d0, b.d1));
          if (g2 > 0) blobPath(ctx, b, b.R * g2);
        });
        ctx.fill();
        ctx.globalCompositeOperation = "source-over";
        ctx.filter = "blur(" + Math.round(14 * dpr) + "px)";
        ctx.fillStyle = "rgba(24,38,92," + (0.32 * (1 - seg(v, 0.35, 1))).toFixed(3) + ")";
        ctx.beginPath();
        blobs.forEach(function (b) {
          var g3 = b.main ? easeIn(seg(v, b.d0, b.d1)) : easeOut(seg(v, b.d0, b.d1));
          if (g3 > 0) blobPath(ctx, b, b.R * g3);
        });
        ctx.fill();
        ctx.filter = "none";
      } else {
        // cv: total darkness, then a wormhole mouth opens showing the lensed page; we fly through it
        var o = easeIn(seg(v, 0.18, 1)) * 0.7 + seg(v, 0.18, 1) * 0.3;
        var Rr = o * Math.hypot(W, H) * 0.62, cx = W / 2, cy = H / 2;
        if (lens) lens.set(Math.max(1, Rr));
        // inside the hole there is nothing to see but the way out: no stars, just the mouth
        if (Rr > 0.5) {
          ctx.globalCompositeOperation = "destination-out";
          ctx.fillStyle = "#000";
          ctx.beginPath();
          ctx.arc(cx, cy, Rr, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalCompositeOperation = "source-over";
          var rg = ctx.createRadialGradient(cx, cy, Math.max(0, Rr - 26), cx, cy, Rr + 10);
          rg.addColorStop(0, "rgba(255,255,255,0)");
          rg.addColorStop(0.7, "rgba(255,255,255," + (0.95 * (1 - o * 0.6)).toFixed(3) + ")");
          rg.addColorStop(1, "rgba(255,255,255,0)");
          ctx.fillStyle = rg;
          ctx.beginPath();
          ctx.arc(cx, cy, Rr + 10, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    var t0 = 0, started = false, base = performance.now();
    function start() {
      if (started) return;
      started = true;
      targets = laserTargets();
      blobs = inkBlobs(W, H, W / 2, fromHub ? L.groundY : H * 0.6);
      mainEl = world === "cv" ? document.querySelector("main") : null;
      if (mainEl) {
        try {
          lens = makeWormhole(mainEl, W, H);
        } catch (e) {
          lens = null;
        }
      }
      t0 = performance.now();
    }
    function tick(now) {
      var secs = (now - base) / 1000;
      if (!started) {
        cover(secs);
        requestAnimationFrame(tick);
        return;
      }
      if (spec.freeze !== undefined) return frame(spec.freeze, 0); // test hook: hold one moment
      var v = clamp((now - t0) / 1000 / dur);
      frame(v, secs);
      if (v < 1) requestAnimationFrame(tick);
      else {
        cv.remove();
        if (lens) lens.done();
        finish();
      }
    }
    cover(0); // drawn before first paint: the page never flashes uncovered
    var go = function () {
      var fonts = document.fonts && document.fonts.load ? document.fonts.load("16px 'IBM Plex Mono'") : null;
      (fonts ? fonts.catch(function () {}) : Promise.resolve()).then(start);
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", go, { once: true });
    else go();
    requestAnimationFrame(tick);
  };

  // ---------------------------------------------------------------------------------------------
  // Boot: run a pending reveal; tag top-nav world links so moving between worlds plays one.
  // ---------------------------------------------------------------------------------------------
  try {
    var pending = sessionStorage.getItem("reveal");
    if (pending) {
      sessionStorage.removeItem("reveal");
      R.runReveal(JSON.parse(pending));
    }
  } catch (e) {}
  document.addEventListener(
    "click",
    function (e) {
      var a = e.target && e.target.closest ? e.target.closest("a[data-reveal]") : null;
      if (!a || reduced || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      try {
        sessionStorage.setItem("reveal", JSON.stringify({ world: a.getAttribute("data-reveal"), mode: "nav" }));
      } catch (err) {}
    },
    true,
  );
})();

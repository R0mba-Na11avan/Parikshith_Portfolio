// Lists asset slots: files the owner provides (3D exports, posters, PDFs, preview images).
// Filled slots show up on the site automatically; empty ones are hidden in production.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const root = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const pub = join(root, "public");
const slots = [
  { path: "/parikshith-venkataraghavan-cv.pdf", why: "public CV (no phone, no location)" },
  { path: "/og/hub.png", why: "link preview, hub + CV (1200x630)" },
  { path: "/og/hardware.png", why: "link preview, hardware (1200x630)" },
  { path: "/og/software.png", why: "link preview, software (1200x630)" },
  { path: "/og/research.png", why: "link preview, research (1200x630)" },
];

const walk = (dir, out = []) => {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (n.endsWith(".mdx")) out.push(p);
  }
  return out;
};
for (const f of walk(join(root, "src/content/projects"))) {
  const fm = readFileSync(f, "utf8").split(/^---$/m)[1] ?? "";
  for (const m of fm.matchAll(/^\s+(model|poster|video):\s*(\S+)/gm)) {
    slots.push({ path: m[2], why: `${m[1]} for ${relative(root, f).replace(/\\/g, "/")}` });
  }
}

let empty = 0;
for (const s of slots) {
  const ok = existsSync(join(pub, s.path));
  if (!ok) empty++;
  console.log(`${ok ? "filled" : "EMPTY "}  public${s.path}  (${s.why})`);
}
console.log(`\n${empty} empty slot(s) of ${slots.length}.`);

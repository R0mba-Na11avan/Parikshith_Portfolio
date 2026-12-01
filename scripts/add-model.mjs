// Usage: pnpm model <file.glb | file.gltf | file.obj> <slug>
// Compresses a 3D export into public/models/<slug>.glb (meshopt, ~10x smaller) and prints the
// frontmatter line that points a project at it. KiCad: export GLB. Fusion 360: export OBJ.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { tmpdir } from "node:os";
import obj2gltf from "obj2gltf";

const [input, slug] = process.argv.slice(2);
if (!input || !slug || !/^[a-z0-9-]+$/.test(slug)) {
  console.error("Usage: pnpm model <file.glb|file.gltf|file.obj> <slug>   (slug like function-generator)");
  process.exit(1);
}
if (!existsSync(input)) {
  console.error(`Not found: ${input}`);
  process.exit(1);
}

const root = resolve(new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
const out = join(root, "public", "models", `${slug}.glb`);
mkdirSync(join(root, "public", "models"), { recursive: true });

let source = input;
const ext = extname(input).toLowerCase();
if (ext === ".obj") {
  source = join(tmpdir(), `${slug}-${Date.now()}.glb`);
  writeFileSync(source, await obj2gltf(input, { binary: true }));
} else if (ext !== ".glb" && ext !== ".gltf") {
  console.error("Supported: .glb, .gltf, .obj (export OBJ from Fusion 360; STEP/STL need converting first)");
  process.exit(1);
}

const cli = join(root, "node_modules", "@gltf-transform", "cli", "bin", "cli.js");
const r = spawnSync(process.execPath, [cli, "optimize", source, out, "--compress", "meshopt", "--simplify", "false", "--texture-compress", "webp"], { stdio: "inherit" });
if (source !== input) rmSync(source, { force: true });
if (r.status !== 0) process.exit(r.status ?? 1);

const mb = (p) => (statSync(p).size / 1e6).toFixed(2);
console.log(`\n✔ public/models/${slug}.glb  (${mb(input)} MB → ${mb(out)} MB)`);
console.log(`\nIn the project's .mdx frontmatter, under hero:, make sure it says:\n  model: /models/${slug}.glb`);

// Lists every unverified claim: <V>...</V> in MDX and "# VERIFY" comments in YAML/frontmatter.
// Not a gate. Run before deploying so you know what is still unchecked on the live site.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const root = new URL("../src", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(mdx|ya?ml)$/.test(name)) files.push(p);
  }
};
walk(root);

let count = 0;
for (const f of files) {
  const lines = readFileSync(f, "utf8").split(/\r?\n/);
  lines.forEach((line, i) => {
    const hits = [...line.matchAll(/<V>(.*?)<\/V>/g)].map((m) => m[1]);
    const comment = line.match(/#\s*VERIFY:?\s*(.*)$/);
    if (comment) hits.push(comment[1] || line.trim());
    for (const h of hits) {
      count++;
      console.log(`${relative(root, f)}:${i + 1}  ${h}`);
    }
  });
}
console.log(count ? `\n${count} unverified claim(s).` : "No unverified claims.");

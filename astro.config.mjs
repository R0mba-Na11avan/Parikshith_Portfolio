import { defineConfig } from "astro/config";
import mdx from "@astrojs/mdx";
import sitemap from "@astrojs/sitemap";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";

// GitHub Pages project site. With a custom domain later, set BASE to "" and update `site`.
const BASE = "/Parikshith_Portfolio";

// Prefix root-relative links written in MDX content (e.g. [Ohmen](/software/ohmen/)) with the base.
function rehypeBaseLinks() {
  const fix = (v) => (typeof v === "string" && v.startsWith("/") && !v.startsWith("//") && !v.startsWith(BASE + "/") ? BASE + v : v);
  const walk = (node) => {
    if (node.type === "element" && node.properties?.href) node.properties.href = fix(node.properties.href);
    if ((node.type === "mdxJsxTextElement" || node.type === "mdxJsxFlowElement") && node.attributes)
      for (const a of node.attributes) if (a.name === "href") a.value = fix(a.value);
    node.children?.forEach(walk);
  };
  return walk;
}

export default defineConfig({
  site: "https://r0mba-na11avan.github.io",
  base: BASE,
  integrations: [mdx({ remarkPlugins: [remarkGfm, remarkMath], rehypePlugins: [rehypeKatex, rehypeBaseLinks] }), sitemap()],
});

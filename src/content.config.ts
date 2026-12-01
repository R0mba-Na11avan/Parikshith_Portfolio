import { defineCollection, z } from "astro:content";
import { glob } from "astro/loaders";

const projects = defineCollection({
  loader: glob({ pattern: "**/*.mdx", base: "./src/content/projects" }),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      world: z.enum(["hardware", "software", "research"]),
      zone: z.enum(["electrical", "mechanical", "tools", "apps", "neuromorphic", "power"]).optional(),
      role: z.enum(["Solo", "Lead", "Chief Engineer", "Co-developer", "Team member", "Undergraduate researcher"]),
      org: z.string().optional(),
      status: z.enum(["shipped", "ongoing", "in fabrication", "bring-up", "complete", "archived"]),
      start: z.string(),
      end: z.string().optional(),
      summary: z.string(),
      tldr: z.string(),
      tools: z.array(z.string()).default([]),
      tags: z.array(z.string()).default([]),
      links: z
        .object({
          repo: z.string().url().optional(),
          demo: z.string().url().optional(),
          store: z.string().url().optional(),
          pdf: z.string().optional(),
        })
        .default({}),
      codeOnRequest: z.boolean().default(false),
      featured: z.boolean().default(false),
      order: z.number().default(100),
      hero: z
        .object({
          image: image().optional(),
          // Asset slots (paths under public/): a GLB 3D model and a still poster for cards.
          model: z.string().startsWith("/models/").optional(),
          poster: z.string().startsWith("/").optional(),
          // Looping screen capture (muted WebM/MP4) for software projects.
          video: z.string().startsWith("/video/").optional(),
          alt: z.string().optional(),
          caption: z.string().optional(),
        })
        .optional(),
    }),
});

export const collections = { projects };

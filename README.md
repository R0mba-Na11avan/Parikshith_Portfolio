# Parikshith Venkataraghavan · Portfolio

Live: https://r0mba-na11avan.github.io/Parikshith_Portfolio/

Astro static site, deployed to GitHub Pages by `.github/workflows/deploy.yml` on every push to `main`.

## Run it locally

```sh
pnpm install
pnpm dev        # http://localhost:4321/Parikshith_Portfolio/
pnpm build      # production build into dist/
```

## Everyday maintenance

| Task | Do this |
|---|---|
| Edit CV entries, awards, skills | `src/data/cv.yaml` |
| Edit name, one-liner, links | `src/data/site.ts` |
| Add or edit a project | one `.mdx` file in `src/content/projects/<hardware\|software\|research>/` |
| Add a 3D model | `pnpm model <export.glb or .obj> <slug>` then set `hero.model` (below) |
| Add a card image | put it in `public/img/`, set `hero.poster: /img/<file>` |
| Public CV PDF | `public/parikshith-venkataraghavan-cv.pdf` (no phone, no location) |
| Change the hub photo | `pnpm hero:photo <photo.jpg>` (needs `pip install "rembg[cpu]" opencv-python-headless`), then rebuild |
| See empty asset slots | `pnpm assets` |
| See unverified claims | `pnpm verify` |

Then publish:

```sh
git add -A
git commit -m "One sentence saying what changed"
git push        # live in ~1-2 minutes
```

## Adding a 3D model

1. Export it.
   - KiCad (PCB editor): File → Export → GLB.
   - Fusion 360: File → Export → OBJ.
2. Compress it into the site. Runs about 10× smaller with meshopt:
   ```sh
   pnpm model "C:\path\to\Board.glb" my-board
   ```
   This writes `public/models/my-board.glb`.
3. Point the project at it in the project's `.mdx` frontmatter:
   ```yaml
   hero:
     model: /models/my-board.glb
     alt: 3D model of my board
   ```
4. Check it with `pnpm dev`. The model appears on the project page and on its card on `/hardware`. Then commit and push.

Missing files never break the site. `pnpm dev` shows a labeled placeholder in their place, and production hides that spot.

## Adding a project

Copy an existing `.mdx` in the same world and edit the frontmatter. The schema in `src/content.config.ts` lists every field.

- **`role` is required.** Always say honestly what you did.
- **Sorting:** `order` sorts projects within a world. `featured: true` puts one first.
- **Links:** internal links inside MDX are written from the site root, e.g. `[Ohmen](/software/ohmen/)`. The base path is added automatically.
- **Unconfirmed claims:** wrap a sentence you haven't confirmed in `<V>…</V>` (import `V` from `components/V.astro`). It's highlighted in dev, plain text in production, and listed by `pnpm verify`.

## Moving to a custom domain

In `astro.config.mjs`:
1. Set `BASE` to `""`.
2. Set `site` to the domain.
3. Add the domain under Settings → Pages in GitHub.

Every internal link goes through `url()` in `src/lib/url.ts`, so nothing else changes.

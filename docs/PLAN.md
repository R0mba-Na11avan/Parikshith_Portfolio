# Portfolio plan (temporary)

Decision record from the planning session on 2026-11-30. Delete this file once all three phases ship.

## Purpose

- Owner: EE student (BS EE + CSSE minor, UW Bothell, graduating Spring 2027), GPA 3.97.
- Near term: MS EE applications (robotics/space), deadline 2026-12-15. Phase 1 must be live before ~2026-12-06.
- Long term: evergreen, general-purpose portfolio. The site intro stays curiosity-driven; the SOP carries any application-specific pitch.

## Structure

```
/                hub: photo, epicycle constellation, supernova, black hole, 3 orbiting stars
/cv              black hole center: resume with rich entries, public PDF
/hardware        board-as-page: featured CAN board, rover with hotspots, Electrical + Mechanical zones
/software        memory map: _start = Ohmen, .tools, .apps, docked console
/research        preprint: research abstract, numbered sections, live figures
/<world>/<slug>  lean detail page: hero, meta strip (role), TL;DR, freeform body
```

- URLs never change once shipped. Direct URLs skip all cinematics.
- Honest roles: every project has a `role` field. Team work is included and labeled. The rover is credited to TrickFire subteams.
- Flagship projects get a real writeup. The rest get hero + meta + TL;DR + a link to the GitHub README.

## Transitions (Phase 3)

Every transition follows the same shape: the star pulls to the center, a unique middle plays, then it bursts into the page. Each runs 2-3 s, can be skipped, is abbreviated on repeat visits, and falls back to a crossfade under `prefers-reduced-motion`.

- Hub scroll: pinned and scrubbed, never hijacked. Photo, then Fourier-epicycle outline, harmonics drop to constellation points, zoom into one star, supernova, black hole, tilt to ~65 deg, orbits. A skip button is always visible.
- Hardware: a Norse smith (mythology, not the Marvel look) strikes the star; the sparks become copper traces.
- Software: terminal build log; the raw page builds behind it; the linker memory map becomes the page.
- Research: the star becomes an apple and falls; the impact ripple becomes a waveform, then plot axes, then the page grid.
- CV: fall through the event horizon.

## Design

| Area | Background | Accent |
|---|---|---|
| Hub + CV | black | white/grey only |
| Hardware | black soldermask | copper + ember |
| Software | near-black | flat cosmic violet (no gradients) |
| Research | off-white paper | ink + plot blue |

- Display font: Michroma (OFL). One token: `--font-display`.
- Text fonts: IBM Plex Sans (hub/CV/hardware), Plex Sans Condensed caps (silkscreen labels), Plex Mono (software), KaTeX_Main / Computer Modern (research).
- Despair Time (Cosmic's font) is NOT usable: its license is non-commercial and forbids server install.

## Tech

- Astro 6 + MDX content collections. CV data lives in `src/data/cv.yaml`. KaTeX for math.
- Later: React Three Fiber (3D models, black hole), GSAP ScrollTrigger.
- GitHub Pages, repo `Parikshith_Portfolio`, served at `/Parikshith_Portfolio/` (Astro `base`). Every internal link goes through `url()` in `src/lib/url.ts`; a custom domain later only changes `base` and `site`.
- Open Graph tags + sitemap. Analytics withheld until the owner decides.
- `pnpm hero:photo` script (Phase 3): background cutout + Fourier contour.

## Privacy

- Email is obfuscated. LinkedIn and GitHub are shown. No phone or location anywhere on the site.
- The site serves a public PDF without phone or location. The full PDF goes to applications only.
- The transcript is never published.
- Lab code (NGC-LAB, Vemuri) is marked "code available on request" until the PI approves. EV feeder: courtesy email to the faculty advisor before going public.

## Phases

1. Research, CV, minimal hub, CAN board + rover detail pages, OG images, simple /hardware and /software lists.
2. Hardware board page, Software memory map, 3D viewer, video heroes, remaining projects.
3. Cinematics, docked console. Known issue: the black hole's thin secondary (lensed) disk ring aliases into dashes; use a low-detail disk texture for crossings after the first.

## Process

- Claude drafts, the owner verifies. `[VERIFY]` marks unchecked claims. It is not a hard stop; list the remaining markers before each deploy.
- Commits: one sentence, no body, no co-author trailer.

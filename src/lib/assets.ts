// Asset slots: files only the owner can provide (3D exports, photos, PDFs) live at fixed paths
// under public/. Pages ask whether a slot is filled; empty slots show a placeholder in dev and
// disappear in production. `pnpm assets` lists the empty ones.
import { existsSync } from "node:fs";
import { join } from "node:path";

export const hasPublicFile = (publicPath: string) => existsSync(join(process.cwd(), "public", publicPath.replace(/^\//, "")));

// PUBLIC_SHOW_SLOTS=1 shows empty-slot placeholders in a production build (for previews only).
export const isDev = import.meta.env.DEV || import.meta.env.PUBLIC_SHOW_SLOTS === "1";

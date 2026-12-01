// Every internal link goes through url() so the site works under a subpath
// (/Parikshith_Portfolio/ on GitHub Pages) and at a domain root later, by changing only `base`.
const base = import.meta.env.BASE_URL.replace(/\/$/, "");

export const url = (path: string) => (path.startsWith("/") && !path.startsWith("//") ? base + path : path);

/** Current path with the base removed, e.g. "/cv/". */
export const localPath = (pathname: string) => (base && pathname.startsWith(base) ? pathname.slice(base.length) || "/" : pathname);

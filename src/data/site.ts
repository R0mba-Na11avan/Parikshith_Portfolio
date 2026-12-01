import { url } from "../lib/url";

export const site = {
  name: "Parikshith Venkataraghavan",
  shortName: "Parikshith",
  oneLiner:
    "Electrical engineer. I build boards, robots and the software around them, and research running neural networks in silicon.",
  description:
    "Portfolio of Parikshith Venkataraghavan: electrical engineering student building hardware, software tools and neuromorphic computing research.",
  github: "https://github.com/R0mba-Na11avan",
  linkedin: "https://www.linkedin.com/in/parikshith-venkataraghavan",
  // Split so the address never appears whole in the HTML source.
  emailParts: ["parik0107", "outlook.com"] as const,
  // public path (unprefixed) so slot checks can find the file; link with url(site.cvPdf)
  cvPdf: "/parikshith-venkataraghavan-cv.pdf",
};

export const worlds = {
  hardware: { label: "Hardware", href: url("/hardware/"), color: "var(--hw)" },
  software: { label: "Software", href: url("/software/"), color: "var(--sw)" },
  research: { label: "Research", href: url("/research/"), color: "var(--rs)" },
} as const;

export type World = keyof typeof worlds;

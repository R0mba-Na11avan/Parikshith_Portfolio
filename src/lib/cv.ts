import { parse } from "yaml";
import raw from "../data/cv.yaml?raw";

export interface CvLink {
  label: string;
  href: string;
}

export interface Cv {
  education: {
    school: string;
    degree: string;
    dates: string;
    gpa: string;
    honors: string[];
    coursework: string[];
  }[];
  experience: { role: string; org: string; dates: string; bullets: string[]; links?: CvLink[] }[];
  awards: { title: string; detail: string; year: string }[];
  skills: { group: string; items: string[] }[];
  outside: string[];
}

export const cv = parse(raw) as Cv;

// The Compass's languages (docs/compass.md): Python for the LangChain course, JavaScript (with TypeScript's type
// syntax) for the TypeScript course. Each has its own concepts, cards and signals, kept apart by `language` in the
// tables. This file is read by the browser too: names only. What each language runs and links to is lib/compass/kit.ts.

export const COMPASS_LANGUAGES = ["python", "javascript"] as const;
export type CompassLanguage = (typeof COMPASS_LANGUAGES)[number];

export const isCompassLanguage = (value: unknown): value is CompassLanguage => (COMPASS_LANGUAGES as readonly unknown[]).includes(value);

export const COMPASS: Record<CompassLanguage, {
  name: string;
  admin: string;
  docs: string;
  runtime: string;
  /** The learners' guide (docs/compass.md, "The guide"), and what it's called there: the course's name for the language. */
  guide: string;
  guideName: string;
  /** The scratchbook language its examples run in (lib/practice/language.ts). */
  runs: "python" | "typescript";
}> = {
  python: { name: "Python", admin: "/admin/python", docs: "the official Python 3.12 docs", runtime: "Python 3.12", guide: "/python", guideName: "Python", runs: "python" },
  javascript: { name: "JavaScript", admin: "/admin/javascript", docs: "MDN and the Node.js 26 docs", runtime: "Node.js 26 and TypeScript 7", guide: "/typescript", guideName: "TypeScript", runs: "typescript" },
};

/** The guide of a course's practice language (Course.practiceLanguage): TypeScript's is the JavaScript Compass. */
export const compassOfPractice = (practiceLanguage: string | null | undefined): CompassLanguage => (practiceLanguage === "typescript" ? "javascript" : "python");

/**
 * The guide a course's pages link to, for a course that teaches with code (its scratchbook is on, Admin → Courses): the
 * Python guide or the TypeScript guide, so a learner looks up a syntax without leaving the course.
 */
export function courseGuide(course: { practiceScratchbook?: boolean | null; practiceLanguage?: string | null }): { href: string; name: string } | null {
  if (!course.practiceScratchbook) return null;
  const compass = COMPASS[compassOfPractice(course.practiceLanguage)];
  return { href: compass.guide, name: compass.guideName };
}

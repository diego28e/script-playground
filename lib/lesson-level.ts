// A lesson's interview levels (docs/lesson-levels.md): read on import from the header line a challenge lesson starts
// with, "**Difficulty:** Medium–Hard · **Target level:** Mid-Senior / Senior · **Topics:** …", and turned into the three
// levels the course page filters by. Shared by the importer (scripts/import-course.ts) and the course page.

export const LEVELS = ["junior", "mid", "senior"] as const;
export type Level = (typeof LEVELS)[number];

export const isLevel = (value: unknown): value is Level => typeof value === "string" && (LEVELS as readonly string[]).includes(value);

/**
 * The wording after a bold `**Label:**` in a lesson's header, up to the next `·` or the end of the line, or null. Only
 * the header is read (the text before the first `##` heading), so a lesson that quotes the same words later, in an
 * exercise or a solution, isn't misread.
 */
export function lessonHeaderValue(body: string, label: string): string | null {
  const header = body.split(/^##\s/m)[0];
  const match = header.match(new RegExp(`\\*\\*${label}:\\*\\*[ \\t]*([^·\\n]+)`));
  return match?.[1].trim() || null;
}

/**
 * The levels a "Target level" wording covers. Each word counts:
 * - "Junior" and "Junior+" are junior;
 * - "Mid", "Mid-Level", "Mid-Senior" and "Intermediate" are mid;
 * - "Senior" and "Mid-Senior" are senior.
 * So "Junior+ / Mid-Level" is junior and mid, "Mid-Senior / Senior" is mid and senior, and "Senior / Advanced
 * TypeScript" is senior: a lesson shows under every level it names. Wording with none of these gives no level.
 */
export function levelsOf(targetLevel: string | null): Level[] {
  if (!targetLevel) return [];
  const text = targetLevel.toLowerCase();
  const found = new Set<Level>();
  if (/\bjunior/.test(text)) found.add("junior");
  if (/\b(mid|intermediate)/.test(text)) found.add("mid");
  if (/senior/.test(text)) found.add("senior");
  return LEVELS.filter((level) => found.has(level));
}

/** A lesson's level fields from its Markdown: what the importer stores. */
export function lessonLevel(body: string) {
  const targetLevel = lessonHeaderValue(body, "Target level");
  return { levels: levelsOf(targetLevel), targetLevel, difficulty: lessonHeaderValue(body, "Difficulty") };
}

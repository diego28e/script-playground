import { createHash } from "node:crypto";

// A fingerprint of what a lesson says (docs/practice.md, "When a lesson changes"): its title, its objectives, and its
// text (a guide's Markdown, or every cell of a notebook). The import stores it on the lesson and notes when it changes,
// so practice skills drafted from an older version of the lesson can be found and redrafted. Line endings are ignored,
// so a checkout on Windows and one on Linux give the same fingerprint.

export function lessonFingerprint(title: string, objectives: string[], text: string | null): string {
  const clean = (value: string) => value.replace(/\r/g, "").trim();
  return createHash("sha256")
    .update(JSON.stringify([clean(title), objectives.map(clean), clean(text ?? "")]))
    .digest("hex")
    .slice(0, 32);
}

/**
 * A guide's objectives: the numbered list under its "## Learning objectives" heading, up to the next heading or rule
 * (the TypeScript course's lessons have one). A guide without that heading has none. Read by the import and by an
 * approved lesson edit (lib/lesson-edits.ts), so both store the same.
 */
export function guideObjectives(body: string): string[] {
  const section = body.replace(/\r/g, "").match(/^##\s+Learning objectives\s*\n([\s\S]*?)(?=^#{1,6}\s|^---\s*$|^>\s|(?![\s\S]))/m)?.[1] ?? "";
  return [...section.matchAll(/^\s*\d+\.\s+(.+)$/gm)].map((match) => match[1].trim());
}

/** Splits a lesson heading into its code and title: "01.04 · Structured output" → ["01.04", "Structured output"]. */
export function splitHeading(heading: string): [string | null, string] {
  const cleaned = heading.replace(/\s*\((Starter notebook|guide)\)/gi, "").trim();
  const parts = cleaned.split(" · ");
  if (parts.length < 2) return [null, cleaned];
  const [code, ...rest] = parts;
  return /^\d{2}\.\d{2}$/.test(code) ? [code, rest.join(" · ")] : [null, cleaned];
}

/** The upper bound of a time estimate in minutes ("30-40 min" gives 40, "1-2 h" gives 120), for totals. */
export function upperMinutes(text: string | null): number | null {
  const match = text?.match(/(\d+(?:\.\d+)?)\s*(?:[–-]\s*(\d+(?:\.\d+)?))?\s*(minutes?|min|hours?|h)\b/i);
  if (!match) return null;
  const value = Number(match[2] ?? match[1]);
  return Math.round(match[3].toLowerCase().startsWith("h") ? value * 60 : value);
}

/** A guide's time estimate, from its "**Time:** 30-40 min" line, and its upper bound in minutes. */
export function guideTime(body: string): { estimatedTime: string | null; estimatedMinutes: number | null } {
  const estimatedTime = body.match(/\*\*Time:\*\*\s*(\d+\s*[–-]\s*\d+\s*(?:minutes|min|hours|h))/i)?.[1] ?? null;
  return { estimatedTime, estimatedMinutes: upperMinutes(estimatedTime) };
}

/** A guide's code and title from its top heading, or null when it has none. */
export function guideHeading(body: string): [string | null, string] | null {
  const heading = body.match(/^#\s+(.+)$/m)?.[1];
  return heading ? splitHeading(heading) : null;
}

import { Type, type Content, type Schema, type ThinkingLevel } from "@google/genai";
import { z } from "zod";
import { authoringChain, generateWithFallback } from "@/lib/ai/gemini";
import { prisma } from "@/lib/prisma";
import { guideHeading, guideObjectives, guideTime, lessonFingerprint } from "@/lib/lesson-content";
import { lessonLevel } from "@/lib/lesson-level";
import { REQUEST_BUDGET_MS } from "@/lib/request-budget";

// Lesson edits by an admin, with a model (docs/lesson-edits.md). The admin says what to change ("say this more
// simply", "explain the closure with a counter instead"); the model answers with exact replacements, never a whole new
// lesson, so nothing it wasn't asked to touch can change. Each replacement must match the lesson's text exactly once.
// The proposal is kept apart and the lesson stays as it was until the admin approves it; an approved edit can be
// undone while the lesson still reads as the edit left it. Only a lesson with a written guide (its text in the
// platform) can be edited this way.

export type EditChange = { find: string; replace: string };

/** The admin's request, as long as anyone would write one. */
export const REQUEST_MAX = 2_000;
/** Changes in one proposal: enough for a rewording through the lesson, few enough to review. */
export const CHANGES_MAX = 20;

/**
 * The lesson's text with the changes made, one after another: each must be found exactly once in the text as it is by
 * then, so a short or repeated passage is refused rather than replacing the wrong place.
 */
export function applyChanges(text: string, changes: readonly EditChange[]): { ok: true; text: string } | { ok: false; error: string } {
  let result = text.replace(/\r/g, "");
  for (const [index, change] of changes.entries()) {
    const find = change.find.replace(/\r/g, "");
    const replace = change.replace.replace(/\r/g, "");
    const label = `Change ${index + 1}`;
    if (!find.trim()) return { ok: false, error: `${label} doesn't say what text to replace.` };
    if (find === replace) continue;
    const first = result.indexOf(find);
    if (first === -1) return { ok: false, error: `${label}: its text isn't in the lesson word for word.` };
    if (result.indexOf(find, first + 1) !== -1) return { ok: false, error: `${label}: its text appears more than once in the lesson.` };
    result = result.slice(0, first) + replace + result.slice(first + find.length);
  }
  return { ok: true, text: result };
}

/** What the lesson's row says once its text is `body`: what the import would store for that text. */
export function lessonFieldsOf(body: string, title: string, code: string | null) {
  const heading = guideHeading(body);
  const nextTitle = heading?.[1] || title;
  const objectives = guideObjectives(body);
  return {
    body,
    title: nextTitle,
    code: heading ? heading[0] ?? code : code,
    objectives,
    ...guideTime(body),
    ...lessonLevel(body),
    contentHash: lessonFingerprint(nextTitle, objectives, body),
    // So practice skills drafted from the old text can be found (docs/practice.md, "When a lesson changes").
    contentChangedAt: new Date(),
  };
}

const PROMPT = `You edit one lesson of an online course for an admin of the course. The admin tells you what to change; you
answer with exact replacements in the lesson's Markdown, as JSON:

{"summary": "what you changed, in one or two sentences, in the admin's language", "changes": [{"find": "...", "replace": "..."}]}

- "find" is copied from THE LESSON word for word, with its Markdown, spaces and line breaks, and is long enough to
  appear only once in it: a whole sentence, line or paragraph, never a lone word.
- "replace" is the new text for that passage. Keep the lesson's language, voice, Markdown (headings, lists, code
  fences, tables) and terms, unless the admin asks otherwise.
- Change only what the admin asks for, and everything it needs (a renamed term everywhere it appears, a figure and
  the sentence that refers to it). Never rewrite passages they didn't ask about, and never add a closing summary.
- Code inside the lesson must stay correct: if you change code, change its explanation to match, and the other way
  round.
- Several passages are several changes, in the order they appear. At most ${CHANGES_MAX}.
- When the request is unclear, can't be done in this lesson, or is already true, answer with no changes and say why
  in the summary.`;

const RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    summary: { type: Type.STRING },
    changes: {
      type: Type.ARRAY,
      items: { type: Type.OBJECT, properties: { find: { type: Type.STRING }, replace: { type: Type.STRING } }, required: ["find", "replace"] },
    },
  },
  required: ["summary", "changes"],
};

const Answer = z.object({
  summary: z.string().max(2_000).default(""),
  changes: z.array(z.object({ find: z.string(), replace: z.string() })).max(CHANGES_MAX),
});

export type ProposeResult =
  | { ok: true; editId: string; summary: string; changes: number; model: string }
  | { ok: true; editId: null; summary: string; changes: 0; model: string }
  | { ok: false; error: string };

/**
 * Asks the model for the admin's change and keeps it as a proposal. A proposal whose replacements don't match the
 * text is sent back to the model once with the reason, when there is time; the lesson itself isn't touched.
 */
export async function proposeLessonEdit(input: { lessonId: string; request: string; userId: string; model?: string }): Promise<ProposeResult> {
  const lesson = await prisma.lesson.findUnique({ where: { id: input.lessonId }, select: { id: true, title: true, body: true } });
  if (!lesson) return { ok: false, error: "That lesson doesn't exist." };
  if (!lesson.body) return { ok: false, error: "Only a lesson with a written guide can be edited here." };
  const request = input.request.trim().slice(0, REQUEST_MAX);
  if (!request) return { ok: false, error: "Say what to change." };

  const deadline = Date.now() + REQUEST_BUDGET_MS;
  const base = lesson.body.replace(/\r/g, "");
  const ask = (retry?: string): Content[] => [
    { role: "user", parts: [{ text: `# THE LESSON: ${lesson.title}\n<lesson>\n${base}\n</lesson>` }, { text: `# WHAT THE ADMIN ASKS\n${request}` }] },
    ...(retry ? [{ role: "user", parts: [{ text: `Your last answer couldn't be applied: ${retry} Answer again, with each "find" copied exactly from THE LESSON.` }] }] : []),
  ];

  let reason = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt > 0 && deadline - Date.now() < 12_000) break;
    const result = await generateWithFallback({
      feature: "lesson-edit",
      pool: "AUTHORING",
      userId: input.userId,
      models: authoringChain(input.model),
      chosenFirst: Boolean(input.model),
      deadline,
      contents: ask(attempt > 0 ? reason : undefined),
      config: {
        systemInstruction: PROMPT,
        responseMimeType: "application/json",
        responseSchema: RESPONSE_SCHEMA,
        thinkingConfig: { thinkingLevel: "LOW" as ThinkingLevel },
        maxOutputTokens: 16_384,
      },
    });
    if (!result.ok) {
      return { ok: false, error: result.reason === "quota" ? `Today's authoring allowance is used up; it resets at ${result.retryAt.toISOString()}.` : "No model could answer. Try again in a minute." };
    }
    let answer: z.infer<typeof Answer>;
    try {
      answer = Answer.parse(JSON.parse(result.text));
    } catch {
      reason = "it wasn't the JSON object asked for.";
      continue;
    }
    const changes = answer.changes.filter((change) => change.find !== change.replace);
    if (!changes.length) return { ok: true, editId: null, summary: answer.summary || "The model proposed no change.", changes: 0, model: result.model };
    const applied = applyChanges(base, changes);
    if (!applied.ok) {
      reason = applied.error;
      continue;
    }
    const edit = await prisma.lessonEdit.create({
      data: { lessonId: lesson.id, requestedBy: input.userId, request, summary: answer.summary, changes, before: base, after: applied.text, model: result.model },
      select: { id: true },
    });
    return { ok: true, editId: edit.id, summary: answer.summary, changes: changes.length, model: result.model };
  }
  return { ok: false, error: `The model's changes didn't match the lesson's text (${reason.replace(/\.$/, "")}). Try again, or say exactly which sentence to change.` };
}

const same = (a: string | null, b: string | null) => (a ?? "").replace(/\r/g, "") === (b ?? "").replace(/\r/g, "");

/** Puts an edit's text in the lesson, if the lesson still reads as the edit started from. */
export async function approveLessonEdit(editId: string): Promise<{ ok: true; lessonId: string } | { ok: false; error: string }> {
  return prisma.$transaction(async (tx) => {
    const edit = await tx.lessonEdit.findUnique({ where: { id: editId }, select: { id: true, status: true, before: true, after: true, lesson: { select: { id: true, body: true, title: true, code: true } } } });
    if (!edit) return { ok: false as const, error: "That edit doesn't exist." };
    if (edit.status !== "PROPOSED") return { ok: false as const, error: "That edit was already decided." };
    if (!same(edit.lesson.body, edit.before)) return { ok: false as const, error: "The lesson changed since this was proposed. Discard it and ask again." };
    await tx.lesson.update({ where: { id: edit.lesson.id }, data: lessonFieldsOf(edit.after, edit.lesson.title, edit.lesson.code) });
    await tx.lessonEdit.update({ where: { id: edit.id }, data: { status: "APPROVED", decidedAt: new Date() } });
    return { ok: true as const, lessonId: edit.lesson.id };
  });
}

/** Leaves a proposal out: the lesson was never touched by it. */
export async function discardLessonEdit(editId: string): Promise<{ ok: true; lessonId: string } | { ok: false; error: string }> {
  const edit = await prisma.lessonEdit.findUnique({ where: { id: editId }, select: { status: true, lessonId: true } });
  if (!edit) return { ok: false, error: "That edit doesn't exist." };
  if (edit.status !== "PROPOSED") return { ok: false, error: "That edit was already decided." };
  await prisma.lessonEdit.update({ where: { id: editId }, data: { status: "DISCARDED", decidedAt: new Date() } });
  return { ok: true, lessonId: edit.lessonId };
}

/** Puts back the text from before an approved edit, while the lesson still reads as the edit left it. */
export async function undoLessonEdit(editId: string): Promise<{ ok: true; lessonId: string } | { ok: false; error: string }> {
  return prisma.$transaction(async (tx) => {
    const edit = await tx.lessonEdit.findUnique({ where: { id: editId }, select: { id: true, status: true, before: true, after: true, lesson: { select: { id: true, body: true, title: true, code: true } } } });
    if (!edit) return { ok: false as const, error: "That edit doesn't exist." };
    if (edit.status !== "APPROVED") return { ok: false as const, error: "Only an approved edit can be undone." };
    if (!same(edit.lesson.body, edit.after)) return { ok: false as const, error: "The lesson changed after this edit (a later edit or an import). Undo the later one first." };
    await tx.lesson.update({ where: { id: edit.lesson.id }, data: lessonFieldsOf(edit.before, edit.lesson.title, edit.lesson.code) });
    await tx.lessonEdit.update({ where: { id: edit.id }, data: { status: "UNDONE", decidedAt: new Date() } });
    return { ok: true as const, lessonId: edit.lesson.id };
  });
}

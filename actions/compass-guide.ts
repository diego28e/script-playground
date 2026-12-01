"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { TUTOR_CHAIN, chainStartingAt, generateWithFallback } from "@/lib/ai/gemini";
import { guideConcept, publishedConcepts } from "@/lib/compass/guide";
import { COMPASS, COMPASS_LANGUAGES, type CompassLanguage } from "@/lib/compass/languages";
import { recordSignal } from "@/lib/compass/signals";
import { REQUEST_BUDGET_MS } from "@/lib/request-budget";

// The learners' guides (docs/compass.md, "The guide"): what they record as they're used, the labels the scratchbook
// links constructs with, and the AI a learner asks about any syntax. Searching itself happens in the browser over the
// guide's index (instant).

async function userId(): Promise<string | null> {
  const session = await auth.api.getSession({ headers: await headers() }).catch(() => null);
  return session?.user.id ?? null;
}

const Compass = z.enum(COMPASS_LANGUAGES).default("python");
const SearchSchema = z.object({ query: z.string().trim().min(2).max(200), results: z.number().int().min(0).max(1000), top: z.string().max(100).nullable(), compass: Compass });

/** A search the learner settled on (they paused or pressed Enter): what they typed, and whether anything matched. */
export async function logGuideSearch(input: z.input<typeof SearchSchema>): Promise<void> {
  const parsed = SearchSchema.safeParse(input);
  if (!parsed.success) return;
  await recordSignal({ kind: "SEARCH", userId: await userId(), text: parsed.data.query, empty: parsed.data.results === 0, conceptKey: parsed.data.top, surface: "guide", language: parsed.data.compass });
}

/** A card a learner opened. */
export async function logCardView(key: string, from: string | null = null, compass: CompassLanguage = "python"): Promise<void> {
  if (!/^[a-z0-9:_.()-]{1,80}$/i.test(key) || !COMPASS_LANGUAGES.includes(compass)) return;
  // Where the learner came from: a lesson's "Python in this lesson", the scratchbook, or the guide itself.
  const surface = from === "lesson" ? "lesson" : from === "scratchbook" ? "scratchbook" : "guide";
  await recordSignal({ kind: "CARD_VIEW", userId: await userId(), conceptKey: key, surface, language: compass });
}

/** Every concept with a published card, by key: the scratchbook turns the constructs it finds into links to them. */
export async function getPublishedConcepts(): Promise<Record<string, { es: string; en: string }>> {
  return publishedConcepts();
}

// ── The guide's AI ────────────────────────────────────────────────────────────────────────────────────────────────

// Explaining one construct is a small job: the fast Flash-Lite models first, as the scratchbook's AI.
const ASK_CHAIN = chainStartingAt(TUTOR_CHAIN, "gemini-3.1-flash-lite");

const AskSchema = z.object({
  compass: Compass,
  /** The construct the page is about; null on a guide's home (any question about the language). */
  key: z.string().max(100).nullable(),
  question: z.string().trim().min(1).max(2000),
  language: z.enum(["es", "en"]),
  /** The conversation so far on this page, oldest first, so "another example" means one more of the same. */
  history: z.array(z.object({ role: z.enum(["learner", "ai"]), text: z.string().max(8000) })).max(8).default([]),
});

const RUNS: Record<CompassLanguage, string> = {
  python:
    "Python 3.12, the course's Python. Examples are complete scripts that run as they are and use print() to show results; only the standard library unless the question is about a package.",
  javascript:
    "TypeScript checked by tsc 7 in strict mode and run by Node.js 26 (Node's built-in modules only, no npm packages), the course's setup: JavaScript itself and TypeScript's types both. Examples are complete files that compile with no error and run as they are, using console.log() to show results; no syntax Node can't strip (enum, namespace, parameter properties). For type-only syntax, show what tsc accepts and what it refuses next to what the code prints; name a tsc error code (like TS2322) only when you are sure of it, and otherwise say that tsc refuses it and let the learner run it to see its exact message.",
};

const SYSTEM = (compass: CompassLanguage, language: "es" | "en") => `You are a patient programming teacher on Academia del Código, inside its ${COMPASS[compass].guideName} guide: the reference learners open while taking a course to look up the syntax they meet. They may be beginners. The code runs on ${RUNS[compass]}

- Start with the answer: no greeting, and don't introduce the guide or yourself.
- Explain whatever they ask about the language, freely: what a piece of syntax means, how it works, why it exists, when to reach for it and when not, how it differs from something similar, and what an error about it means.
- Give simple examples: short, one idea each, with realistic names (no foo or bar). Put each in a Markdown code block marked \`${compass === "python" ? "python" : "ts"}\`, and right after it say exactly what it prints. The learner can run every block on the page, so it must run as it is and print what you say.
- When they ask for more examples, a harder one or a variation, build on the ones before.
- If the page's card is given, stay consistent with it and add to it; don't repeat it word for word.
- Never say "simply", "just" or "obviously": what is easy for you may not be for them.
- Answer in ${language === "es" ? "Spanish (Latin American, keep technical terms and code in English)" : "English"}. Warm and to the point: about 250 words, longer when they ask for more examples or a deeper explanation.`;

/** What the page shows, so the AI's answer builds on it: the published card, or the construct's name. */
async function pageFor(compass: CompassLanguage, key: string | null): Promise<string> {
  if (!key) return "";
  const concept = await guideConcept(compass, key, false);
  if (!concept) return "";
  const card = concept.card;
  if (!card) return `# The page they are on: ${concept.label.en} (no card is written yet: your answer is its explanation)`;
  return [
    `# The page they are on: ${card.titleEn} (${concept.label.en})`,
    card.summaryEn,
    card.explanationEn,
    card.examples.length ? `Examples on the page:\n${card.examples.map((example) => `\`\`\`\n${example.code}\n\`\`\`\nPrints: ${example.output}`).join("\n\n")}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

/** The guide's AI: explains any syntax and writes simple runnable examples, on a construct's page or the guide's home. */
export async function askSyntax(input: z.input<typeof AskSchema>): Promise<{ success: true; text: string } | { success: false; error: string }> {
  const parsed = AskSchema.safeParse(input);
  const es = parsed.success && parsed.data.language === "es";
  const user = await userId();
  if (!user) return { success: false, error: es ? "Entra para preguntarle a la IA." : "Sign in to ask the AI." };
  if (!parsed.success) return { success: false, error: es ? "Esa pregunta no se puede enviar." : "That question can't be sent." };
  const { compass, key, question, language, history } = parsed.data;

  // The page goes with the conversation's first question; the rest follows as it was said.
  const page = await pageFor(compass, key);
  const turns = [...history, { role: "learner" as const, text: question }];
  const contents = turns.map((turn, index) => ({
    role: turn.role === "learner" ? "user" : "model",
    parts: [{ text: index === 0 ? [page, `# Their question\n${turn.text}`].filter(Boolean).join("\n\n") : turn.text }],
  }));

  void recordSignal({ kind: "ASK", userId: user, conceptKey: key, text: question, surface: "guide", language: compass });
  const result = await generateWithFallback({
    feature: "compass",
    userId: user,
    models: ASK_CHAIN,
    deadline: Date.now() + REQUEST_BUDGET_MS,
    contents,
    config: { systemInstruction: SYSTEM(compass, language), temperature: 0.4, maxOutputTokens: 2400 },
  });
  if (!result.ok) {
    if (result.reason === "quota") return { success: false, error: es ? "La IA llegó a su límite por ahora. Inténtalo más tarde." : "The AI has reached its limit for now. Try again later." };
    return { success: false, error: es ? "La IA no responde ahora. Inténtalo en un momento." : "The AI isn't answering right now. Try again in a moment." };
  }
  return { success: true, text: result.text };
}

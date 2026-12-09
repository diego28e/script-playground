import { createHash, randomUUID } from "node:crypto";
import { Type, type Schema, type ThinkingLevel } from "@google/genai";
import { admitCandidate, validateItems, type CandidateItem, type CandidateProof, type PracticeItem, type SkillNode } from "@intellectif/lk-practice";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { AUTHORING_CHAIN, authoringChain, chainStartingAt, generateWithFallback, isAuthoringModel } from "@/lib/ai/gemini";
import { prisma } from "@/lib/prisma";
import { practice } from "@/lib/practice/config";
import type { PublishedGraph } from "@/lib/practice/graph";
import { gradeCode, type GradeOutcome } from "@/lib/practice/grader";
import { gradeExplanation } from "@/lib/practice/explain";
import { COMPILE_CHECK, LANGUAGE, PRACTICE_LANGUAGES, practiceLanguage, type PracticeLanguage } from "@/lib/practice/language";

// Practice tasks (docs/practice.md, "Tasks"): a model writes one task for one skill at one stage; the platform proves it
// (code runs on the grader: the reference passes and wrong code fails; a question is answered blind by a second
// model, from another provider, which must agree with the key; an explanation's rubric must pass an expert's blind
// answer and fail a weak one, lib/practice/explain.ts); lk-practice admits it as a proven item; it joins the skill's
// pool. One task per call, so a call fits inside one Amplify request (about 30 s).

export const FORMS = ["choice", "fill", "predict", "code", "debug", "explain"] as const;
export type TaskForm = (typeof FORMS)[number];

// The task-writing model, unless the admin picks another: fast, and good at code and tests.
export const DEFAULT_TASK_MODEL = "claude-sonnet-5-5";

/** What each stage of the two ladders asks of the learner. */
const STAGES: Record<string, string> = {
  recognise: "RECOGNISE: tell the correct statement, term or behaviour apart from plausible wrong ones.",
  recall: "RECALL: produce a fact, name, parameter or value from memory, with no options to pick from.",
  produce: "PRODUCE: use the idea in a very small, guided case: predict what short code does, or write a few lines.",
  apply: "APPLY: use the idea to solve a small realistic problem, without being told how.",
  example: "EXAMPLE: study a short worked example and show you understand it, usually by predicting what it prints.",
  complete: "COMPLETE: finish partly written code (one missing piece), or fix one small mistake in it.",
  write: "WRITE: write the code from a short description.",
  transfer: "TRANSFER: apply the skill in a new context, different from the lesson's, without hints.",
};

/** The forms that are the same whatever the course's language. */
const FORM_RULES: Record<Exclude<TaskForm, "predict" | "code" | "debug">, string> = {
  choice:
    "choice: a question with exactly 4 options and one correct answer. Distractors come from real misconceptions, are about as long as the answer, and are clearly wrong to someone who has the skill. Fill options (es and en, same order) and answerIndex (0-based). No 'all/none of the above'.",
  fill:
    "fill: the prompt shows exactly one blank written as ____ (in a sentence or in a code block). answers lists 1 to 4 accepted answers, each short (a word, a name, a value or a tiny expression); comparison ignores case, spaces at the ends and surrounding backticks or quotes.",
  explain:
    "explain: the learner explains an idea aloud (or types it), as they would to a colleague or in a job interview, in 30 seconds to 2 minutes. The prompt asks ONE open question: why something is so, what happens when…, how two things differ, or when to choose one over the other, in a concrete situation where possible. It never lists what to cover. pointsEs/pointsEn are the same 3 to 5 points a good answer makes (one short sentence each, in the same order): ideas, not wording, each checkable on its own, together enough to answer well. Only what an expert answering THIS question unprompted would say: an answer is checked by having an expert answer the question without seeing the points, and it must make most of them. Make the question ask for anything more. misconceptionsEs/misconceptionsEn are the same 1 to 3 wrong ideas learners commonly hold about it, each as a learner would state it. modelAnswerEs/modelAnswerEn: a good spoken answer of 60 to 150 words in plain sentences (no lists, headings or code blocks) that makes every point. The explanation says why these points are the ones that matter. At the RECALL stage, keep it to one idea the lesson taught (what it is, or why it is so), answerable in 30 to 60 seconds, with 3 points.",
};

/**
 * What the writer is told about code, per language (lib/practice/language.ts): what the sandbox runs, the rules for
 * code and tests, the three forms that hold code, and an example. Python's words are the ones tasks were always
 * written with.
 */
const CODE: Record<PracticeLanguage, { sandbox: string; rules: string; predict: string; code: string; debug: string; example: string }> = {
  python: {
    sandbox: "Python 3.12 and the course's packages (langchain, langchain-core, langgraph and their usual dependencies), with NO network and NO API keys",
    rules: `- Never require the network, an API key, a real model, a GPU or files outside /tmp. Where a chat model is needed in code, use LangChain's fake models (from langchain_core.language_models.fake_chat_models import FakeListChatModel, GenericFakeChatModel).
- Tests run after the code, in the same namespace: they use its names directly. Never write \`import solution\` or \`from solution import …\`.
- A run has 30 seconds including imports (importing langchain takes a few seconds in the sandbox): keep code and tests light, with no loops that wait, sleep or retry.
- Write against the package versions listed under THE SANDBOX when given: APIs change between versions (in recent langchain-core, for example, a message's .text is a TextAccessor, not a str).
- Code is valid Python 3.12, deterministic, and uses English names.`,
    predict:
      "predict: code is a Python snippet of at most 20 lines that prints something deterministic (no randomness, time, network, set or dict-order tricks, object ids). expectedOutput is exactly what it prints; wrongOutput is the most likely wrong prediction. The prompt asks what it prints and shows nothing of the output.",
    code:
      "code: code is the starter the learner edits (imports, a function signature with a docstring, and `raise NotImplementedError`). tests holds 2 to 5 functions named test_* that use plain assert with a short English message, are deterministic, print nothing and run in under 5 seconds. solution is a correct full replacement of the starter; wrongSolution is a plausible wrong one (a typical mistake) that fails at least one test. recipeEs and recipeEn are the same 3 to 7 steps (one string each, in the same order in both languages) a learner can follow to write the solution themselves, like a teacher's recipe: what to compute, in what order, and what to call each result. Plain words only: no code, no function calls, no operators or expressions; a step may name a variable, parameter or function in backticks (`max_budget`), never show how to write it. Precise enough to follow, leaving every bit of Python to the learner.",
    debug:
      "debug: code is a short program (at most 25 lines) with exactly one realistic bug. tests holds 2 to 5 functions named test_* (plain assert, short English message) that fail on the bug and pass when it is fixed. solution is the fixed program. The prompt says what the code should do and that it has a bug, without saying where.",
    example: `{"form": "predict", "difficulty": 0, "expectedSeconds": 60, "promptEs": "¿Qué imprime este código?\\n\\n\`\`\`python\\nprint(sorted([3, 1, 2])[0])\\n\`\`\`", "promptEn": "What does this code print?\\n\\n\`\`\`python\\nprint(sorted([3, 1, 2])[0])\\n\`\`\`", "code": "print(sorted([3, 1, 2])[0])", "expectedOutput": "1", "wrongOutput": "3", "explanationEs": "…", "explanationEn": "…"}`,
  },
  typescript: {
    sandbox: "Node.js 26 and TypeScript 7 (`tsc` checks the code in strict mode, then Node runs the .ts file itself by stripping its types), with Node's built-in modules only: NO npm packages, NO network and NO API keys",
    rules: `- One file, an ES module. It may import Node's built-in modules (\`import { readFile } from "node:fs/promises"\`) and nothing else: no npm packages, no other files, no network, no API keys, no files outside /tmp.
- The compiler is the course's: strict (no implicit \`any\`, \`null\` and \`undefined\` checked, \`catch (error)\` is \`unknown\`), Node's types, modern JavaScript without the browser's (no \`document\` or \`window\`), and only syntax Node can strip: never \`enum\`, \`namespace\`, parameter properties (\`constructor(private x: number)\`) or \`import x = require()\`.
- \`tsc\` checks the code and the tests together, and ANY compiler error fails the run: the reference solution and the tests must compile with no error at all, and so must a code task's starter.
- Tests are added after the code, in the same module: they use its names directly, so the code needs no \`export\` and the tests never import it. Two things are there already, with nothing to import: \`test(name, fn)\` and \`assert\` (Node's node:assert/strict: \`assert.equal\`, \`assert.deepEqual\`, \`assert.throws\`, \`assert.rejects\`…). Write each test as \`test("short English name", () => { assert.equal(actual, expected, "short English message"); });\`; \`fn\` may be async.
- To test that something must NOT compile (a wrong argument, an impossible state), put \`// @ts-expect-error <what must not compile, in a few English words>\` on the line just before it, inside a test: the run fails when that line compiles.
- A run has 30 seconds, most of it spare: keep code and tests light, with no loops that wait, sleep or retry, and no timer longer than 50 ms.
- Write against the versions listed under THE SANDBOX when given.
- Code is valid TypeScript, deterministic (no \`Math.random\`, dates, time or object ids), and uses English names. What a snippet prints is what Node prints: \`console.log\` of a string, number or boolean is safe; print an object or an array with \`JSON.stringify\`, since Node's own layout of them is easy to get wrong.`,
    predict:
      "predict: code is a TypeScript snippet of at most 20 lines that compiles with no error and prints something deterministic with `console.log`. expectedOutput is exactly what Node prints when it runs; wrongOutput is the most likely wrong prediction. The prompt asks what it prints and shows nothing of the output.",
    code:
      "code: code is the starter the learner edits (any imports, the types the task gives, and a function signature with a `/** … */` comment whose body is `throw new Error(\"Not implemented\");`); it compiles. tests holds 2 to 5 `test(\"…\", () => { … })` calls that use `assert` with a short English message, are deterministic, print nothing and run in under 5 seconds. solution is a correct full replacement of the starter; wrongSolution is a plausible wrong one (a typical mistake) that fails at least one test, or doesn't compile. recipeEs and recipeEn are the same 3 to 7 steps (one string each, in the same order in both languages) a learner can follow to write the solution themselves, like a teacher's recipe: what to compute, in what order, and what to call each result. Plain words only: no code, no function calls, no operators or expressions; a step may name a variable, parameter, function or type in backticks (`maxBudget`), never show how to write it. Precise enough to follow, leaving every bit of TypeScript to the learner.",
    debug:
      "debug: code is a short program (at most 25 lines) with exactly one realistic bug: either it gives a wrong result when it runs, or it has a mistake `tsc` reports (then it doesn't compile until it is fixed). tests holds 2 to 5 `test(\"…\", () => { … })` calls (`assert`, short English message) that fail on the bug and pass when it is fixed; for a compiler error, the failed compile is the failure, and the tests check the fixed code's behaviour. solution is the fixed program. The prompt says what the code should do and that it has a bug, without saying where.",
    example: `{"form": "predict", "difficulty": 0, "expectedSeconds": 60, "promptEs": "¿Qué imprime este código?\\n\\n\`\`\`ts\\nconst sorted: number[] = [3, 1, 2].sort((a, b) => a - b);\\nconsole.log(sorted[0]);\\n\`\`\`", "promptEn": "What does this code print?\\n\\n\`\`\`ts\\nconst sorted: number[] = [3, 1, 2].sort((a, b) => a - b);\\nconsole.log(sorted[0]);\\n\`\`\`", "code": "const sorted: number[] = [3, 1, 2].sort((a, b) => a - b);\\nconsole.log(sorted[0]);", "expectedOutput": "1", "wrongOutput": "3", "explanationEs": "…", "explanationEn": "…"}`,
  },
};

/** One form's rules, in the course's language where the form holds code. */
const formRule = (form: TaskForm, language: PracticeLanguage) => (form === "predict" || form === "code" || form === "debug" ? CODE[language][form] : FORM_RULES[form]);

/** The writer's instructions for a course whose code practice is in `language`. */
export function systemPrompt(language: PracticeLanguage): string {
  const code = CODE[language];
  return `You write practice tasks for an online course, for spaced practice after each lesson; THE COURSE says what it teaches. Learners practise on a web page: they answer questions there, explain ideas aloud or in writing, and, in programming courses, write code that runs in a sandbox with ${code.sandbox}.

Write ONE task, for the skill and stage given, in the form given.

RULES
- The task practises exactly this skill at this stage, and is answerable by someone who has the skill in 1 to 5 minutes. It doesn't need the lesson's text open.
- Text fields come in Spanish (Es) and English (En), saying the same thing; keep code, API names, identifiers and the field's usual English terms in English in both. Write prompts in Markdown; put code in fenced blocks.
- explanationEs/En: 2 to 4 sentences the learner reads after answering: why the answer is right, and the misconception behind the likely wrong one.
- difficulty: your estimate for this stage, from -1 (easy for it) to 1 (hard for it); 0 is typical.
- expectedSeconds: how long someone with the skill needs: about 30 for choice, 45 for fill, 60 for predict, 120 to 240 for code and debug, 60 to 120 for explain (thinking and saying it).
- Leave fields that don't belong to the form out.
- Don't repeat the tasks listed under EXISTING TASKS; vary the situation, not just the names.

CODE (predict, code and debug tasks)
${code.rules}

FORMS
${FORMS.map((form) => `- ${formRule(form, language)}`).join("\n")}

Answer with one JSON object, for example (the content is only an illustration):
${code.example}`;
}

const TaskSchema = z.object({
  form: z.enum(FORMS),
  // The language its code is in (lib/practice/language.ts); left out for Python, the language of every older task.
  language: z.enum(PRACTICE_LANGUAGES).optional(),
  difficulty: z.number().min(-3).max(3),
  expectedSeconds: z.number().int().min(10).max(900),
  promptEs: z.string().min(10),
  promptEn: z.string().min(10),
  explanationEs: z.string().min(10),
  explanationEn: z.string().min(10),
  optionsEs: z.array(z.string().min(1)).optional(),
  optionsEn: z.array(z.string().min(1)).optional(),
  answerIndex: z.number().int().optional(),
  answers: z.array(z.string().min(1)).optional(),
  code: z.string().optional(),
  expectedOutput: z.string().optional(),
  wrongOutput: z.string().optional(),
  tests: z.string().optional(),
  solution: z.string().optional(),
  wrongSolution: z.string().optional(),
  // Code tasks: the steps to the solution in plain words (docs/practice.md, "Recipes").
  recipeEs: z.array(z.string().min(1)).optional(),
  recipeEn: z.array(z.string().min(1)).optional(),
  // Explain tasks: the rubric (docs/practice.md, "Explain in your words") and a good answer, shown after answering.
  pointsEs: z.array(z.string().min(1)).optional(),
  pointsEn: z.array(z.string().min(1)).optional(),
  misconceptionsEs: z.array(z.string().min(1)).optional(),
  misconceptionsEn: z.array(z.string().min(1)).optional(),
  modelAnswerEs: z.string().optional(),
  modelAnswerEn: z.string().optional(),
});
export type TaskContent = z.infer<typeof TaskSchema>;

export const RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    form: { type: Type.STRING, enum: [...FORMS] },
    difficulty: { type: Type.NUMBER },
    expectedSeconds: { type: Type.INTEGER },
    promptEs: { type: Type.STRING },
    promptEn: { type: Type.STRING },
    optionsEs: { type: Type.ARRAY, items: { type: Type.STRING } },
    optionsEn: { type: Type.ARRAY, items: { type: Type.STRING } },
    answerIndex: { type: Type.INTEGER },
    answers: { type: Type.ARRAY, items: { type: Type.STRING } },
    code: { type: Type.STRING },
    expectedOutput: { type: Type.STRING },
    wrongOutput: { type: Type.STRING },
    tests: { type: Type.STRING },
    solution: { type: Type.STRING },
    wrongSolution: { type: Type.STRING },
    recipeEs: { type: Type.ARRAY, items: { type: Type.STRING } },
    recipeEn: { type: Type.ARRAY, items: { type: Type.STRING } },
    pointsEs: { type: Type.ARRAY, items: { type: Type.STRING } },
    pointsEn: { type: Type.ARRAY, items: { type: Type.STRING } },
    misconceptionsEs: { type: Type.ARRAY, items: { type: Type.STRING } },
    misconceptionsEn: { type: Type.ARRAY, items: { type: Type.STRING } },
    modelAnswerEs: { type: Type.STRING },
    modelAnswerEn: { type: Type.STRING },
    explanationEs: { type: Type.STRING },
    explanationEn: { type: Type.STRING },
  },
  required: ["form", "difficulty", "expectedSeconds", "promptEs", "promptEn", "explanationEs", "explanationEn"],
  propertyOrdering: [
    "form",
    "difficulty",
    "expectedSeconds",
    "promptEs",
    "promptEn",
    "optionsEs",
    "optionsEn",
    "answerIndex",
    "answers",
    "code",
    "expectedOutput",
    "wrongOutput",
    "tests",
    "solution",
    "wrongSolution",
    "recipeEs",
    "recipeEn",
    "pointsEs",
    "pointsEn",
    "misconceptionsEs",
    "misconceptionsEn",
    "modelAnswerEs",
    "modelAnswerEn",
    "explanationEs",
    "explanationEn",
  ],
};

/**
 * A task with its language set as stored: named for TypeScript, left out for Python, so a Python task is stored exactly
 * as one was before there were other languages.
 */
function withLanguage(task: TaskContent, language: PracticeLanguage): TaskContent {
  const { language: _ignored, ...rest } = task;
  void _ignored;
  return language === "python" ? rest : { ...rest, language };
}

/** The fields of each form, beside the ones every task has. */
const FORM_FIELDS: Record<TaskForm, (keyof TaskContent)[]> = {
  choice: ["optionsEs", "optionsEn", "answerIndex"],
  fill: ["answers"],
  predict: ["code", "expectedOutput", "wrongOutput"],
  code: ["code", "tests", "solution", "wrongSolution", "recipeEs", "recipeEn"],
  debug: ["code", "tests", "solution"],
  explain: ["pointsEs", "pointsEn", "misconceptionsEs", "misconceptionsEn", "modelAnswerEs", "modelAnswerEn"],
};

/**
 * The response schema for one form: only its fields, all required. The form is chosen before the model is asked, and a
 * schema of every form's fields, mostly optional, is more than Claude's structured outputs take ("Schema is too
 * complex", once code tasks gained their recipe).
 */
export function schemaFor(form: TaskForm): Schema {
  const keep = new Set<string>(["form", "difficulty", "expectedSeconds", "promptEs", "promptEn", ...FORM_FIELDS[form], "explanationEs", "explanationEn"]);
  const properties = Object.fromEntries(Object.entries(RESPONSE_SCHEMA.properties ?? {}).filter(([key]) => keep.has(key)));
  properties.form = { type: Type.STRING, enum: [form] };
  const ordering = (RESPONSE_SCHEMA.propertyOrdering ?? []).filter((key) => keep.has(key));
  return { type: Type.OBJECT, properties, required: ordering, propertyOrdering: ordering };
}

/** The fields each form needs, and its shape rules. Null when the task is complete. */
function shapeProblem(task: TaskContent): string | null {
  const need = (fields: (keyof TaskContent)[]) => fields.find((field) => task[field] === undefined || task[field] === "");
  switch (task.form) {
    case "choice": {
      const missing = need(["optionsEs", "optionsEn", "answerIndex"]);
      if (missing) return `choice without ${missing}`;
      if (task.optionsEs!.length !== 4 || task.optionsEn!.length !== 4) return "choice needs exactly 4 options in each language";
      if (task.answerIndex! < 0 || task.answerIndex! > 3) return "answerIndex out of range";
      return null;
    }
    case "fill": {
      const missing = need(["answers"]);
      if (missing) return `fill without ${missing}`;
      if (!task.promptEn.includes("____") || !task.promptEs.includes("____")) return "fill prompt without a ____ blank";
      return null;
    }
    case "predict":
      return need(["code", "expectedOutput", "wrongOutput"]) ? "predict without code, expectedOutput or wrongOutput" : null;
    case "code":
      if (need(["code", "tests", "solution", "wrongSolution"])) return "code without code, tests, solution or wrongSolution";
      return recipeProblem(task);
    case "debug":
      return need(["code", "tests", "solution"]) ? "debug without code, tests or solution" : null;
    case "explain":
      return rubricProblem(task);
  }
}

/** An explain task's rubric: 3 to 5 points and 1 to 3 misconceptions, the same in both languages, and a good answer. */
export function rubricProblem(task: Pick<TaskContent, "pointsEs" | "pointsEn" | "misconceptionsEs" | "misconceptionsEn" | "modelAnswerEs" | "modelAnswerEn">): string | null {
  const points = [task.pointsEs ?? [], task.pointsEn ?? []];
  const wrong = [task.misconceptionsEs ?? [], task.misconceptionsEn ?? []];
  if (!points[1].length || !points[0].length) return "explain without points (pointsEs and pointsEn)";
  if (points[0].length !== points[1].length) return "the points differ in number between Spanish and English";
  if (points[1].length < 3 || points[1].length > 5) return "an explain task needs 3 to 5 points";
  if (!wrong[1].length || !wrong[0].length) return "explain without misconceptions (misconceptionsEs and misconceptionsEn)";
  if (wrong[0].length !== wrong[1].length) return "the misconceptions differ in number between Spanish and English";
  if (wrong[1].length > 3) return "an explain task needs 1 to 3 misconceptions";
  if ([...points.flat(), ...wrong.flat()].some((line) => line.length > 300)) return "a point or misconception is longer than 300 characters";
  for (const answer of [task.modelAnswerEs ?? "", task.modelAnswerEn ?? ""]) {
    // 60 to 150 words asked for; some room either side, and Spanish runs longer.
    const count = answer.trim().split(/\s+/).filter(Boolean).length;
    if (count < 40 || count > 220) return "the model answer needs 60 to 150 words";
  }
  return null;
}

/**
 * A code task's recipe (docs/practice.md, "Recipes"): 3 to 7 steps, the same number in both languages, each a short
 * plain sentence. It may name things in backticks (a variable, a parameter, a function) but never show code: no code
 * block, no backticked call, operator or expression, and no line of the solution.
 */
export function recipeProblem(task: Pick<TaskContent, "recipeEs" | "recipeEn" | "solution"> & Partial<Pick<TaskContent, "code" | "language">>): string | null {
  const es = task.recipeEs ?? [];
  const en = task.recipeEn ?? [];
  if (!es.length || !en.length) return "code without a recipe (recipeEs and recipeEn)";
  if (es.length !== en.length) return "the recipe has a different number of steps in Spanish and English";
  if (en.length < 3 || en.length > 7) return "the recipe needs 3 to 7 steps";
  const tidy = (line: string) => line.trim().replace(/\s+/g, " ");
  const typescript = practiceLanguage(task.language) === "typescript";
  // TypeScript: comments, imports and the lines the starter already shows say nothing about the solution.
  const given = typescript ? new Set((task.code ?? "").split("\n").map(tidy)) : new Set<string>();
  const solutionLines = (task.solution ?? "")
    .split("\n")
    .map(tidy)
    .filter((line) => line.length >= 12 && !(typescript ? /^(\/\/|\/\*|\*|import |export \{)/ : /^(#|def |"""|'''|from |import )/).test(line) && !given.has(line));
  for (const step of [...es, ...en]) {
    if (step.length > 280) return "a recipe step is longer than 280 characters";
    if (step.includes("```")) return "a recipe step holds a code block";
    for (const span of step.match(/`[^`]*`/g) ?? []) {
      // A name (`max_budget`), a short quoted value the task asks for (`'buffer'`), or a number: not code.
      if (!/^`([A-Za-z_][\w.]*|(['"])[^'"`]{0,30}\2|-?\d+(\.\d+)?)`$/.test(span)) return `a recipe step shows code (${span.slice(0, 40)})`;
    }
    const flat = step.replace(/\s+/g, " ");
    if (solutionLines.some((line) => flat.includes(line))) return "a recipe step repeats a line of the solution";
  }
  return null;
}

/** Printed output compared line by line, ignoring trailing spaces and blank lines at the end. */
export const sameOutput = (a: string, b: string) => {
  const tidy = (text: string) => text.replace(/\r/g, "").split("\n").map((line) => line.trimEnd()).join("\n").trimEnd();
  return tidy(a) === tidy(b);
};

/** A fill answer as compared: no surrounding spaces, backticks or quotes; spaces collapsed; case ignored. */
export const normaliseAnswer = (text: string) =>
  text
    .trim()
    .replace(/^[`'"]+|[`'"]+$/g, "")
    .replace(/\s+/g, " ")
    .toLowerCase();

/**
 * A proof's outcome. A failure says why in one line (`reason`, shown to the admin and stored with a rejected task);
 * `detail` is what the sandbox or the checker said in full, for the writer to repair the task with, and `fixable`
 * says whether the task itself is at fault (a repair can help) or something passing is (the grader, the time).
 */
type Proof = { ok: true; proof: CandidateProof; note: string } | { ok: false; reason: string; detail?: string; fixable?: boolean };

/** The last line of a message that says something: tracebacks end with a newline, and an empty reason helps no one. */
const lastLine = (text: string | null | undefined) =>
  (text ?? "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .at(-1) ?? "";

const clip = (text: string, limit = 2500) => (text.length > limit ? `${text.slice(0, limit)}\n… (${text.length - limit} more characters)` : text);

/** What a run said, in full, for a repair: the error, the failing tests, and what it printed. */
function runDetail(label: string, run: Exclude<GradeOutcome, { status: "unavailable" }>): string {
  const failing = run.tests.filter((test) => !test.passed).map((test) => `- ${test.name}: ${test.message ?? "failed"}`);
  return clip(
    [
      `${label}: ${run.status}${run.seconds !== undefined ? ` in ${run.seconds} s` : ""}`,
      run.error ? `Error (${run.error.type}):\n${run.error.message}` : "",
      failing.length ? `Failing tests:\n${failing.join("\n")}` : "",
      run.stdout.trim() ? `It printed:\n${run.stdout.trim()}` : "",
    ]
      .filter(Boolean)
      .join("\n"),
  );
}

/** One line on why a run didn't pass: its first failing test, else its error, else its status. Never blank. */
function whyRun(run: Exclude<GradeOutcome, { status: "unavailable" }>): string {
  const test = run.tests.find((entry) => !entry.passed);
  if (test) return `${test.name}: ${lastLine(test.message) || "failed"}`;
  if (run.error) return `${run.error.type}: ${lastLine(run.error.message) || "no message"}`;
  if (run.status === "timeout") return "it ran longer than the time allowed";
  return run.status;
}

/** Proofs run with the grader's longest time (learners' own runs keep its default): imports alone take seconds. */
const PROOF_TIMEOUT_MS = 30_000;

/**
 * Code tasks: the starter or buggy code fails the tests, the solution passes, wrong code fails. The runs end by
 * `deadline`: a grader that answers later would get the whole request killed (lib/request-budget.ts).
 */
async function proveByRunning(task: TaskContent, deadline: number): Promise<Proof> {
  const language = practiceLanguage(task.language);
  const left = deadline - Date.now();
  if (left < 1_500) return { ok: false, reason: "no time left to run it on the grader (the writing took too long); try again" };
  const signal = AbortSignal.timeout(left);
  if (task.form === "predict") {
    const run = await gradeCode({ code: task.code!, timeoutMs: PROOF_TIMEOUT_MS, language }, { signal });
    if (run.status === "unavailable") return { ok: false, reason: `grader unavailable: ${run.message}` };
    if (run.status !== "passed") return { ok: false, reason: `the snippet didn't run cleanly (${whyRun(run)})`, detail: runDetail("The snippet", run), fixable: true };
    if (!sameOutput(run.stdout, task.expectedOutput!)) {
      return {
        ok: false,
        reason: `the snippet prints ${JSON.stringify(run.stdout.slice(0, 200))}, not the key ${JSON.stringify(task.expectedOutput!.slice(0, 200))}`,
        detail: clip(`The snippet really prints, exactly:\n${run.stdout}\nThe task's key (expectedOutput) says:\n${task.expectedOutput}`),
        fixable: true,
      };
    }
    if (sameOutput(run.stdout, task.wrongOutput!)) return { ok: false, reason: "the wrong prediction equals the real output", detail: `Both the key and wrongOutput are what the snippet prints:\n${run.stdout}`, fixable: true };
    return { ok: true, proof: { kind: "executable", at: Date.now(), referencePassed: true, wrongSolutionsFailed: 1, runner: "academia-grader" }, note: `printed the key in ${run.wallMs} ms` };
  }
  const wrongs = task.form === "code" ? [task.code!, task.wrongSolution!] : [task.code!];
  const [reference, ...others] = await Promise.all([task.solution!, ...wrongs].map((code) => gradeCode({ code, tests: task.tests!, timeoutMs: PROOF_TIMEOUT_MS, language }, { signal })));
  if (reference.status === "unavailable") return { ok: false, reason: `grader unavailable: ${reference.message}` };
  if (reference.status !== "passed") {
    return { ok: false, reason: `the reference solution doesn't pass (${whyRun(reference)})`, detail: runDetail("The reference solution with the tests", reference), fixable: true };
  }
  // A TypeScript run adds its compile check to the task's own tests: it isn't one of them.
  const ran = reference.tests.filter((test) => test.name !== COMPILE_CHECK).length;
  if (ran < 2) {
    const what = language === "typescript" ? 'test("…", …) call(s)' : "test function(s) named test_*";
    return { ok: false, reason: "fewer than 2 tests ran", detail: `Only ${ran} ${what} ran: write 2 to 5.`, fixable: true };
  }
  if (others.some((run) => run.status === "unavailable")) return { ok: false, reason: "grader unavailable while checking the wrong versions" };
  const passing = others.map((run, index) => ({ run, name: task.form === "debug" ? "the buggy code" : index === 0 ? "the starter" : "the wrong solution" })).filter(({ run }) => run.status === "passed");
  const caught = others.length - passing.length;
  if (passing.length) {
    return {
      ok: false,
      reason: `${passing.map(({ name }) => name).join(" and ")} ${passing.length > 1 ? "pass" : "passes"} the tests`,
      detail: `${passing.map(({ name }) => name).join(" and ")} passed every test, so the tests don't tell right from wrong: make them check what the wrong version gets wrong.`,
      fixable: true,
    };
  }
  return { ok: true, proof: { kind: "executable", at: Date.now(), referencePassed: true, wrongSolutionsFailed: caught, runner: "academia-grader" }, note: `reference passed ${ran} tests${language === "typescript" ? " and compiled" : ""}; ${caught} wrong version(s) failed` };
}

// What the sandbox really has, read from the grader: the writer is told, so it writes against these versions.
const PYTHON_FACTS = `import sys, importlib.metadata as metadata
print("Python", sys.version.split()[0])
for name in ["langchain", "langchain-core", "langgraph", "langsmith", "langchain-text-splitters", "langchain-community", "pydantic"]:
    try:
        print(name, metadata.version(name))
    except metadata.PackageNotFoundError:
        pass`;
// The TypeScript sandbox (infra/lab/grader/ts-sandbox) says where its packages are.
const TYPESCRIPT_FACTS = `import { readFileSync } from "node:fs";
console.log("Node.js", process.versions.node);
for (const name of ["typescript", "@types/node"]) {
  try {
    const found: { version: string } = JSON.parse(readFileSync(\`\${process.env.TS_SANDBOX_ROOT ?? "/opt/ts-sandbox"}/node_modules/\${name}/package.json\`, "utf8"));
    console.log(name, found.version);
  } catch {
    // Not there: nothing to say about it.
  }
}`;
const FACTS_CODE: Record<PracticeLanguage, string> = { python: PYTHON_FACTS, typescript: TYPESCRIPT_FACTS };
const FACTS_TTL_MS = 6 * 60 * 60 * 1000;
const sandboxCache = new Map<PracticeLanguage, { text: string; at: number }>();

/**
 * The sandbox's language and package versions, as lines ("langchain-core 1.0.4", "typescript 7.0.2"). Read once per
 * process and language and kept for six hours; `fetch: false` only uses what's kept (a request on Amplify can't spare
 * the seconds).
 */
export async function sandboxFacts({ fetch, language = "python" }: { fetch: boolean; language?: PracticeLanguage }): Promise<string> {
  const kept = sandboxCache.get(language);
  if (kept && Date.now() - kept.at < FACTS_TTL_MS) return kept.text;
  if (!fetch) return "";
  const run = await gradeCode({ code: FACTS_CODE[language], timeoutMs: PROOF_TIMEOUT_MS, language }, { signal: AbortSignal.timeout(40_000) });
  if (run.status !== "passed" || !run.stdout.trim()) return "";
  sandboxCache.set(language, { text: run.stdout.trim(), at: Date.now() });
  return run.stdout.trim();
}

const CheckSchema: Schema = {
  type: Type.OBJECT,
  properties: { answerIndex: { type: Type.INTEGER }, answer: { type: Type.STRING } },
};

/** Questions: a model from another provider answers blind; its answer must match the key. */
async function proveByModel(task: TaskContent, writer: string, userId: string, deadline: number, subject: string): Promise<Proof> {
  const checker = writer.startsWith("claude") ? "deepseek-flash" : "claude-sonnet-5-5";
  const question =
    task.form === "choice"
      ? `${task.promptEn}\n\nOptions:\n${task.optionsEn!.map((option, index) => `${index}. ${option}`).join("\n")}\n\nAnswer with JSON: {"answerIndex": <the number of the correct option>}.`
      : `${task.promptEn}\n\nWhat goes in the blank (____)? Answer with JSON: {"answer": "<only the text that fills the blank>"}.`;
  const result = await generateWithFallback({
    feature: "graph",
    pool: "AUTHORING",
    userId,
    models: chainStartingAt(AUTHORING_CHAIN, checker).filter((entry) => entry.model !== writer),
    chosenFirst: true,
    deadline,
    contents: [{ role: "user", parts: [{ text: question }] }],
    config: {
      systemInstruction: `You answer a practice question about ${subject} as an expert would. Reply with the JSON object only.`,
      responseMimeType: "application/json",
      responseSchema: CheckSchema,
      thinkingConfig: { thinkingLevel: "LOW" as ThinkingLevel },
      maxOutputTokens: 2048,
    },
  });
  if (!result.ok) return { ok: false, reason: "no second model could check the key" };
  let reply: { answerIndex?: number; answer?: string };
  try {
    reply = JSON.parse(result.text);
  } catch {
    return { ok: false, reason: "the checking model didn't answer in JSON" };
  }
  const agreed =
    task.form === "choice"
      ? reply.answerIndex === task.answerIndex
      : typeof reply.answer === "string" && task.answers!.map(normaliseAnswer).includes(normaliseAnswer(reply.answer));
  if (!agreed) {
    const given = task.form === "choice" && typeof reply.answerIndex === "number" ? `option ${reply.answerIndex} (${JSON.stringify(task.optionsEn?.[reply.answerIndex] ?? "")})` : JSON.stringify(reply.answer ?? reply.answerIndex);
    return {
      ok: false,
      reason: `${result.model} answered ${JSON.stringify(reply.answerIndex ?? reply.answer)}, not the key`,
      detail: `An expert model answered the question blind and chose ${given}; the key is ${task.form === "choice" ? `option ${task.answerIndex}` : JSON.stringify(task.answers)}. Either the question is ambiguous or the key is wrong: make exactly one answer clearly right.`,
      fixable: true,
    };
  }
  return { ok: true, proof: { kind: "model-checked", at: Date.now(), model: result.model, agreed: true }, note: `${result.model} agreed` };
}

const AnswerOnly: Schema = { type: Type.OBJECT, properties: { answer: { type: Type.STRING } }, required: ["answer"] };

/**
 * Explain tasks: a model from another provider answers the question blind, as an expert, and writes a weak answer
 * from the rubric; the grader learners get (lib/practice/explain.ts) must pass the first and fail the second. That
 * shows the points are what a good answer to this question says, and specific enough to tell a weak one apart.
 */
async function proveByExplaining(task: TaskContent, writer: string, userId: string, deadline: number, subject: string): Promise<Proof> {
  const left = deadline - Date.now();
  if (left < 6_000) return { ok: false, reason: "no time left to check the rubric (the writing took too long); try again" };
  const checker = writer.startsWith("claude") ? "deepseek-flash" : "claude-sonnet-5-5";
  const models = chainStartingAt(AUTHORING_CHAIN, checker).filter((entry) => entry.model !== writer);
  // Leave the grading a few seconds.
  const answerDeadline = deadline - Math.min(5_000, left / 3);
  const ask = (system: string, text: string) =>
    generateWithFallback({
      feature: "graph",
      pool: "AUTHORING",
      userId,
      models,
      chosenFirst: true,
      deadline: answerDeadline,
      contents: [{ role: "user", parts: [{ text }] }],
      config: { systemInstruction: system, responseMimeType: "application/json", responseSchema: AnswerOnly, thinkingConfig: { thinkingLevel: "LOW" as ThinkingLevel }, maxOutputTokens: 2048 },
    });
  const points = (task.pointsEn ?? []).map((point, index) => `${index + 1}. ${point}`).join("\n");
  const [good, weak] = await Promise.all([
    ask(`You are an expert in ${subject}. Answer the question the way you would say it aloud to a colleague: 80 to 150 words, plain sentences. Answer with JSON: {"answer": "..."}.`, task.promptEn),
    ask(
      `You write test answers for a grader. Write the answer a learner who half-knows the topic would say aloud. Answer with JSON: {"answer": "..."}.`,
      `${task.promptEn}\n\nA good answer makes these points:\n${points}\n\nWrite 50 to 90 words that sound sure of themselves but make at most one of the points, stay vague, and state this as if it were true: ${task.misconceptionsEn?.[0] ?? ""}`,
    ),
  ]);
  // The answer as the model gave it: {"answer": ...} asked for, but a model in plain "JSON mode" may name the key
  // otherwise, or answer in prose.
  const read = (result: Awaited<ReturnType<typeof ask>>) => {
    if (!result.ok) {
      console.info(JSON.stringify({ event: "practice.explain_proof_answer_failed", reason: result.reason }));
      return null;
    }
    let answer = "";
    try {
      const parsed = JSON.parse(result.text) as Record<string, unknown>;
      answer = String(parsed.answer ?? Object.values(parsed).find((value) => typeof value === "string") ?? "").trim();
    } catch {
      answer = result.text.trim();
    }
    return answer.split(/\s+/).length >= 20 ? { answer, model: result.model } : null;
  };
  const expert = read(good);
  const poor = read(weak);
  if (!expert || !poor) return { ok: false, reason: "no second model could answer the question to check the rubric" };
  const [expertGrade, poorGrade] = await Promise.all(
    [expert, poor].map((entry) => gradeExplanation({ content: task, answer: entry.answer, language: "en", userId, pool: "AUTHORING", deadline, subject })),
  );
  if (!expertGrade.ok || !poorGrade.ok) return { ok: false, reason: "the grader couldn't be reached to check the rubric" };
  const percent = (score: number) => `${Math.round(score * 100)}%`;
  if (!expertGrade.grade.passed) {
    const missed = expertGrade.grade.points
      .map((point, index) => (point.made === "yes" ? null : `- point ${index + 1} (${point.made}): ${task.pointsEn?.[index]}`))
      .filter(Boolean)
      .join("\n");
    const errors = [...expertGrade.grade.misconceptions.map((index) => task.misconceptionsEn?.[index] ?? ""), ...expertGrade.grade.otherErrors].filter(Boolean);
    return {
      ok: false,
      reason: `an expert's blind answer scored ${percent(expertGrade.grade.score)} and didn't pass`,
      detail: clip(
        `An expert (${expert.model}) answered the question without seeing the rubric, and the grader didn't pass it (${percent(expertGrade.grade.score)}).\nPoints it didn't make:\n${missed || "(none)"}\n${errors.length ? `The grader also found errors: ${errors.join("; ")}\n` : ""}The expert's answer:\n${expert.answer}\n\nThe points must be what any good answer to THIS question says: drop or rewrite a point the question doesn't ask for, or make the question ask for it.`,
      ),
      fixable: true,
    };
  }
  if (poorGrade.grade.passed) {
    return {
      ok: false,
      reason: `a weak answer scored ${percent(poorGrade.grade.score)} and passed`,
      detail: clip(
        `A deliberately weak answer passed the grader (${percent(poorGrade.grade.score)}), so the rubric doesn't tell a weak answer from a good one.\nThe weak answer:\n${poor.answer}\n\nMake each point specific enough that touching the topic isn't making the point, and make the misconceptions ones a grader can recognise.`,
      ),
      fixable: true,
    };
  }
  return {
    ok: true,
    proof: { kind: "model-checked", at: Date.now(), model: `${expert.model} (answers), ${expertGrade.model ?? "grader"} (grades)`, agreed: true },
    note: `an expert's blind answer scored ${percent(expertGrade.grade.score)}, a weak one ${percent(poorGrade.grade.score)}`,
  };
}

/**
 * The writing model rates a task from -1 (easy for its stage) to 1 (hard); 0 is typical. lk-practice's difficulty is in
 * logits against the learner's ability (a newcomer's is 0), and its planner aims tasks at 85% expected success, which
 * is -1.73 for a newcomer. So a typical task maps to -1.73, and -1..1 to about 93% .. 72% expected success.
 */
export function toItemDifficulty(rated: number): number {
  const clamped = Math.min(Math.max(rated, -1.5), 1.5);
  return Math.round((clamped * 0.8 - 1.73) * 100) / 100;
}

/** A newcomer's chance of getting a task right, from its lk-practice difficulty (shown on the admin page). */
export const expectedSuccess = (difficulty: number) => 1 / (1 + Math.exp(difficulty));

export type GenerateResult =
  | { ok: true; taskId: string; form: TaskForm; model: string; note: string }
  | {
      ok: false;
      error: string;
      taskId?: string;
      form?: TaskForm;
      model?: string;
      /** A failed proof: what the sandbox or the checker said in full, and whether fixing the task can help. */
      detail?: string;
      fixable?: boolean;
    };

/** The skill a task practises: its node (published, or a skill a diagnosis found), its lesson, and a graph to check items with. */
async function skillFor(courseId: string, skillKey: string) {
  const version = await prisma.skillGraphVersion.findFirst({ where: { courseId }, orderBy: { version: "desc" }, select: { graph: true } });
  if (!version) return { error: "Publish a version of the skill graph first: tasks are written for published skills." } as const;
  const published = version.graph as unknown as PublishedGraph;
  let node: SkillNode | undefined = published.graph.skills.find((skill) => skill.id === skillKey);
  let meta: { lessonId: string } | undefined = published.skills[skillKey];
  // A skill a diagnosis found, which the course doesn't teach (docs/practice.md, "Missing prerequisites").
  let found: { forLabel: string; tutor: boolean; context: string | null } | null = null;
  if (!node || !meta) {
    const row = await prisma.practiceFoundSkill.findUnique({ where: { courseId_key: { courseId, key: skillKey } } });
    if (row) {
      node = row.node as unknown as SkillNode;
      meta = { lessonId: row.lessonId };
      const edge = await prisma.practiceDiscoveredEdge.findFirst({ where: { courseId, fromKey: row.key }, orderBy: { createdAt: "asc" }, select: { toKey: true } });
      found = {
        forLabel: (edge && published.graph.skills.find((skill) => skill.id === edge.toKey)?.label) ?? "a later skill",
        tutor: row.origin === "TUTOR",
        context: row.context,
      };
    }
  }
  if (!node || !meta) return { error: "This skill isn't in the published graph yet: approve its lesson and publish." } as const;
  // Items are checked against a graph that has the skill: a found one joins the published graph for the check.
  const checkGraph = found ? { ...published.graph, skills: [...published.graph.skills, node] } : published.graph;
  const course = await prisma.course.findUnique({ where: { id: courseId }, select: { title: true, summary: true, practiceLanguage: true } });
  // New code tasks are written in the course's language (Admin → Courses); a task keeps the one it was written in.
  return { node, meta, found, checkGraph, subject: courseSubject(course), language: practiceLanguage(course?.practiceLanguage) } as const;
}

/** The course, as a model is told what it's about: its title, and its summary when it has one. */
export function courseSubject(course: { title: string; summary: string | null } | null): string {
  if (!course) return "the course's subject";
  return course.summary ? `${course.title} (${course.summary.replace(/\s+/g, " ").slice(0, 300)})` : course.title;
}

/** What a model is told about the skill, stage and form, before it writes or edits a task. */
async function taskContext(skill: Exclude<Awaited<ReturnType<typeof skillFor>>, { error: string }>, stage: string, form: TaskForm, language: PracticeLanguage) {
  const { node, meta, found } = skill;
  const plain = language === "python" ? "Plain Python" : `Plain ${LANGUAGE[language].label}`;
  const inPlain = language === "python" ? "in plain Python" : `in plain ${LANGUAGE[language].label}`;
  const lesson = await prisma.lesson.findUnique({ where: { id: meta.lessonId }, select: { code: true, title: true, objectives: true } });
  const ladder = Object.keys(node.forms ?? {});
  return [
    `# THE COURSE\n${skill.subject}`,
    `# Skill: ${node.label} (key ${node.id})\n${node.description ?? ""}\nKind: ${node.knowledge}. Ladder: ${ladder.join(" → ")}.${node.criteriaHint ? `\nWhat shows the skill: ${node.criteriaHint}` : ""}`,
    `# Stage: ${stage}\n${STAGES[stage] ?? stage}`,
    `# Form: ${form}\n${formRule(form, language)}`,
    found?.tutor
      ? `# A skill a learner asked their tutor to practise\nIt came up while working on "${found.forLabel}" (a detour, or the learner asking for more practice). The tutor's challenge looked like this: ${found.context ?? "(not kept)"}\nWrite the task in the same spirit: a small realistic scenario (calling AI models, rate limits, costs, tokens, audio, data) with concrete numbers, where this skill is the heart of the solution. ${plain}; the course's libraries only if the skill is about them.`
      : found
        ? `# Background skill\nThe course doesn't teach this skill: it's a prerequisite found because a learner kept failing "${found.forLabel}". Practise the basic idea itself, ${inPlain} where possible, without the course's libraries unless the skill is about them.`
        : "",
    lesson ? `# ${found ? "Where the learner met the gap: lesson" : "From lesson"} ${lesson.code ?? ""}: ${lesson.title}\nObjectives:\n${lesson.objectives.map((objective) => `- ${objective}`).join("\n")}` : "",
  ].filter(Boolean);
}

/**
 * Proves a task (code on the grader, a question by a second model) and stores it: PROVEN with lk-practice's item when
 * it passes; when it fails, REJECTED with the reason if `keepRejected`, otherwise not at all.
 */
async function proveAndStore(input: {
  courseId: string;
  skillKey: string;
  stage: string;
  form: TaskForm;
  task: TaskContent;
  model: string;
  traceId?: string;
  userId: string;
  deadline: number;
  checkGraph: PublishedGraph["graph"];
  /** The course, for the models that check a task (courseSubject). */
  subject: string;
  keepRejected: boolean;
  editedFromId?: string;
  /**
   * When a proof fails because of the task itself (a reference that doesn't pass, a key that isn't what the snippet
   * prints, tests that let a wrong version through, an ambiguous question), `fix` gets the task and what the sandbox
   * or the checker said and returns a corrected task, proven again, up to `max` times while time allows.
   */
  repair?: { max: number; fix: (task: TaskContent, failure: Extract<Proof, { ok: false }>) => Promise<{ task: TaskContent; model: string } | null> };
}): Promise<GenerateResult> {
  const { form } = input;
  let task = input.task;
  let model = input.model;
  const prove = async (candidate: TaskContent, writer: string): Promise<Proof> => {
    const shape = shapeProblem(candidate);
    if (shape) return { ok: false, reason: shape, detail: `The task's fields don't fit its form: ${shape}.`, fixable: true };
    if (form === "explain") return proveByExplaining(candidate, writer, input.userId, input.deadline, input.subject);
    return form === "choice" || form === "fill" ? proveByModel(candidate, writer, input.userId, input.deadline, input.subject) : proveByRunning(candidate, input.deadline);
  };
  let proof = await prove(task, model);
  // A repair needs time for a rewrite and a second proof: about a minute.
  let repaired = 0;
  while (!proof.ok && proof.fixable && input.repair && repaired < input.repair.max && input.deadline - Date.now() > 60_000) {
    const fixed = await input.repair.fix(task, proof).catch(() => null);
    if (!fixed) break;
    repaired += 1;
    task = { ...fixed.task, form };
    model = fixed.model;
    proof = await prove(task, model);
  }
  const repairs = repaired ? ` (after ${repaired} ${repaired === 1 ? "repair" : "repairs"})` : "";

  const taskId = randomUUID();
  const contentHash = createHash("sha256").update(JSON.stringify([form, task.promptEn, task.code ?? "", task.optionsEn ?? []])).digest("hex");
  const expectedSeconds = Math.round(Math.min(Math.max(task.expectedSeconds, 15), 600));
  const difficulty = toItemDifficulty(task.difficulty);

  let item: PracticeItem | null = null;
  let reason = proof.ok ? null : `${proof.reason}${repairs}`;
  if (proof.ok) {
    const candidate: CandidateItem = {
      id: `task:${taskId}`,
      skills: [{ skillId: input.skillKey, weight: 1 }],
      stage: input.stage,
      difficulty,
      expectedSeconds,
      fluentSeconds: Math.round(expectedSeconds * 0.5),
      // Saying an explanation takes as long as it takes: only a very long one counts as slow.
      slowSeconds: Math.round(expectedSeconds * (form === "explain" ? 3 : 1.5)),
      form,
      contentHash,
      origin: "generated",
      status: "unproven",
      content: null,
    };
    const admitted = admitCandidate(candidate, proof.proof, practice.config);
    if (!admitted.ok) reason = `lk-practice refused it: ${admitted.issues.map((issue) => issue.code).join(", ")}`;
    else {
      const valid = validateItems([admitted.item], input.checkGraph, practice.config);
      if (!valid.ok) reason = `lk-practice refused it: ${valid.issues.map((issue) => issue.code).join(", ")}`;
      else item = admitted.item;
    }
  }
  const failure = proof.ok ? { fixable: false } : { detail: proof.detail, fixable: Boolean(proof.fixable) };
  if (!item && !input.keepRejected) return { ok: false, form, model, error: `It didn't pass its proof: ${reason}`, ...failure };

  try {
    await prisma.practiceTask.create({
      data: {
        id: taskId,
        courseId: input.courseId,
        skillKey: input.skillKey,
        stage: input.stage,
        form,
        difficulty,
        expectedSeconds,
        content: task as unknown as Prisma.InputJsonObject,
        item: item ? (item as unknown as Prisma.InputJsonObject) : undefined,
        status: item ? "PROVEN" : "REJECTED",
        rejectReason: reason,
        model,
        traceId: input.traceId,
        contentHash,
        editedFromId: input.editedFromId,
      },
    });
  } catch {
    // A repeat: writing a different task fixes it.
    return { ok: false, form, model, error: input.editedFromId ? "Nothing changed: the pool already has this exact task." : "The model repeated a task the pool already has.", fixable: true };
  }
  if (!item) return { ok: false, taskId, form, model, error: `Rejected: ${reason}`, ...failure };
  return { ok: true, taskId, form, model, note: proof.ok ? `${proof.note}${repairs}` : "" };
}

/**
 * What a writer needs for one task: the skill, the form (the one asked for when the stage takes it, else the form the
 * stage's pool has least of), the course's language, and what the writer is told (the skill, stage and form, the
 * sandbox's versions when known, and the pool's latest tasks so it doesn't repeat them).
 */
async function prepareTask(input: { courseId: string; skillKey: string; stage: string; form?: TaskForm; facts: "fetch" | "kept" | number }) {
  const skill = await skillFor(input.courseId, input.skillKey);
  if ("error" in skill) return { ok: false, error: skill.error ?? "This skill isn't published yet." } as const;
  const forms = (skill.node.forms?.[input.stage] ?? []) as TaskForm[];
  if (!forms.length) return { ok: false, error: `The skill has no stage "${input.stage}".` } as const;

  const existing = await prisma.practiceTask.findMany({
    where: { courseId: input.courseId, skillKey: input.skillKey, stage: input.stage, status: "PROVEN" },
    select: { form: true, content: true },
    orderBy: { createdAt: "desc" },
    take: 12,
  });
  // The form this stage's pool has least of, unless one was asked for.
  const form = input.form && forms.includes(input.form) ? input.form : [...forms].sort((a, b) => existing.filter((task) => task.form === a).length - existing.filter((task) => task.form === b).length)[0];
  const { language } = skill;
  // A number: fetch the versions, but wait at most that long for them (a request can't spare the grader's 40 s).
  const facts =
    typeof input.facts === "number"
      ? await Promise.race([sandboxFacts({ fetch: true, language }), new Promise<string>((resolve) => setTimeout(() => resolve(""), input.facts as number))])
      : await sandboxFacts({ fetch: input.facts === "fetch", language });
  const context = [
    ...(await taskContext(skill, input.stage, form, language)),
    ...(facts ? [`# THE SANDBOX (the versions code runs with)\n${facts}`] : []),
    `# EXISTING TASKS (don't repeat)\n${existing.map((task) => `- (${task.form}) ${String((task.content as TaskContent).promptEn).replace(/\s+/g, " ").slice(0, 160)}`).join("\n") || "(none yet)"}`,
  ].join("\n\n");
  return { ok: true, skill, forms, form, language, context } as const;
}

/**
 * Writes, proves and stores one task for `skillKey` at `stage`, in `form` (or the form the pool has least of). A task
 * that fails its proof is stored as REJECTED with the reason. Everything ends by `deadline` (epoch ms).
 */
export async function generateTask(input: {
  courseId: string;
  skillKey: string;
  stage: string;
  form?: TaskForm;
  model?: string;
  userId: string;
  deadline: number;
  /**
   * The practice worker's way (lib/practice/jobs.ts), with time to spare: it reads the sandbox's versions for the
   * writer, and repairs a task that fails its proof up to twice, from what the sandbox said, instead of rejecting it.
   */
  thorough?: boolean;
}): Promise<GenerateResult> {
  const prepared = await prepareTask({ ...input, facts: input.thorough ? "fetch" : "kept" });
  if (!prepared.ok) return { ok: false, error: prepared.error };
  const { skill, form, language, context } = prepared;

  const chosen = isAuthoringModel(input.model) ? input.model : DEFAULT_TASK_MODEL;
  // Leave room for the proof: running code or asking a second model takes a few seconds.
  // A question's proof is a second model's answer; an explanation's, two answers and two grades, in parallel pairs:
  // about 4 s with DeepSeek (measured 2026-11-20).
  const writeDeadline = input.deadline - (form === "choice" || form === "fill" || form === "explain" ? 9_000 : 6_000);
  const written = await generateWithFallback({
    feature: "graph",
    pool: "AUTHORING",
    userId: input.userId,
    models: authoringChain(chosen),
    chosenFirst: true,
    deadline: writeDeadline,
    contents: [{ role: "user", parts: [{ text: context }, { text: `Write the ${form} task as the JSON object.` }] }],
    config: {
      systemInstruction: systemPrompt(language),
      responseMimeType: "application/json",
      responseSchema: schemaFor(form),
      thinkingConfig: { thinkingLevel: "LOW" as ThinkingLevel },
      maxOutputTokens: 8192,
    },
  });
  if (!written.ok) return { ok: false, form, error: written.reason === "quota" ? "Today's authoring allowance is used up." : "No model could write the task in time. Try again." };

  let task: TaskContent;
  try {
    task = TaskSchema.parse(JSON.parse(written.text));
  } catch {
    return { ok: false, form, model: written.model, error: `${written.model} didn't answer with a valid task.` };
  }
  task = shuffleChoice(withLanguage({ ...task, form }, language));
  const repair = input.thorough
    ? {
        max: 2,
        fix: (current: TaskContent, failure: Extract<Proof, { ok: false }>) =>
          repairTask({ context, form, language, task: current, failure, userId: input.userId, model: chosen, deadline: input.deadline }),
      }
    : undefined;
  return proveAndStore({ ...input, form, task, model: written.model, traceId: written.traceId, checkGraph: skill.checkGraph, subject: skill.subject, keepRejected: true, repair });
}

/**
 * One repair: the writer gets its task back with what the sandbox or the checker said, and returns the task fixed.
 * It may change whatever is wrong (the code, the tests, the key, the options), keeping the skill, stage and form.
 */
async function repairTask(input: {
  context: string;
  form: TaskForm;
  language: PracticeLanguage;
  task: TaskContent;
  failure: Extract<Proof, { ok: false }>;
  userId: string;
  model: string;
  deadline: number;
}): Promise<{ task: TaskContent; model: string } | null> {
  // Leave time for the proof that follows.
  const deadline = Math.min(input.deadline - 20_000, Date.now() + 75_000);
  const written = await generateWithFallback({
    feature: "graph",
    pool: "AUTHORING",
    userId: input.userId,
    models: authoringChain(input.model),
    chosenFirst: true,
    deadline,
    contents: [
      {
        role: "user",
        parts: [
          { text: input.context },
          { text: `# YOUR TASK\n${JSON.stringify(input.task, null, 1)}` },
          { text: `# WHAT HAPPENED WHEN IT WAS CHECKED\n${input.failure.reason}\n\n${input.failure.detail ?? ""}` },
          {
            text:
              input.form === "explain"
                ? "The task failed its check. Fix it so it passes, as an explain task for the same skill and stage: align the points with what the question asks, and make each one specific (rewrite the question if it is too open). Keep the model answer making every point, and Spanish and English saying the same thing. Answer with the whole task as the JSON object."
                : `The task failed its check. Fix it so it passes, as a ${input.form} task for the same skill and stage. The sandbox's output is the truth: when the code is right and teaches the skill, fix the key, the expected output or the explanation to match it; when the code or the tests are wrong, fix them (and keep the solution, the wrong solution and the recipe consistent). Keep Spanish and English saying the same thing. Answer with the whole task as the JSON object.`,
          },
        ],
      },
    ],
    config: {
      systemInstruction: systemPrompt(input.language),
      responseMimeType: "application/json",
      responseSchema: schemaFor(input.form),
      thinkingConfig: { thinkingLevel: "LOW" as ThinkingLevel },
      maxOutputTokens: 8192,
    },
  });
  if (!written.ok) return null;
  try {
    return { task: withLanguage({ ...TaskSchema.parse(JSON.parse(written.text)), form: input.form }, input.language), model: written.model };
  } catch {
    return null;
  }
}

/** Models tend to put the right option first: shuffle, the same way in both languages, and move the key with it. */
function shuffleChoice(task: TaskContent): TaskContent {
  if (task.form !== "choice" || task.optionsEs?.length !== 4 || task.optionsEn?.length !== 4 || task.answerIndex === undefined) return task;
  const order = [0, 1, 2, 3].sort(() => Math.random() - 0.5);
  return { ...task, optionsEs: order.map((i) => task.optionsEs![i]), optionsEn: order.map((i) => task.optionsEn![i]), answerIndex: order.indexOf(task.answerIndex!) };
}

// --- Tasks written elsewhere (docs/practice.md, "Claude Code") -------------------------------------------------------

/**
 * Everything a writer outside the platform (a Claude Code scheduled task, lib/practice/authoring.ts) needs to write one
 * task: the instructions and context the platform's own writer gets, the form, and the response schema of that form.
 */
export async function taskBrief(input: { courseId: string; skillKey: string; stage: string }) {
  // The sandbox's versions matter to code tasks; a request waits a few seconds at most for them.
  const prepared = await prepareTask({ ...input, facts: 6_000 });
  if (!prepared.ok) return prepared;
  const { form, language, context, forms } = prepared;
  return {
    ok: true,
    form,
    forms,
    system: systemPrompt(language),
    context,
    instruction: `Write the ${form} task as the JSON object.`,
    responseSchema: schemaFor(form),
  } as const;
}

/**
 * A task written elsewhere, proven and stored like the platform's own (proveAndStore). It is stored as REJECTED only
 * when `final` (the writer's last try); before that a failed proof stores nothing and says why, in full, so the writer
 * can fix the task and send it again. `writer` names the model: it starts with "claude", so DeepSeek checks questions.
 */
export async function submitTask(input: {
  courseId: string;
  skillKey: string;
  stage: string;
  task: unknown;
  writer: string;
  userId: string;
  final: boolean;
  deadline: number;
}): Promise<GenerateResult> {
  const parsed = TaskSchema.safeParse(input.task);
  if (!parsed.success) {
    const issues = parsed.error.issues.slice(0, 5).map((issue) => `${issue.path.join(".")}: ${issue.message}`);
    return { ok: false, error: "The task doesn't match the task JSON.", detail: issues.join("\n"), fixable: true };
  }
  const skill = await skillFor(input.courseId, input.skillKey);
  if ("error" in skill) return { ok: false, error: skill.error ?? "This skill isn't published yet." };
  const forms = (skill.node.forms?.[input.stage] ?? []) as TaskForm[];
  const form = parsed.data.form;
  if (!forms.includes(form)) return { ok: false, error: `The stage "${input.stage}" takes ${forms.join(", ") || "no form"}, not ${form}.`, fixable: true };
  const task = shuffleChoice(withLanguage({ ...parsed.data, form }, skill.language));
  return proveAndStore({
    courseId: input.courseId,
    skillKey: input.skillKey,
    stage: input.stage,
    form,
    task,
    model: input.writer,
    userId: input.userId,
    deadline: input.deadline,
    checkGraph: skill.checkGraph,
    subject: skill.subject,
    keepRejected: input.final,
  });
}

// --- Admins' edits (docs/practice.md, "Editing a task") --------------------------------------------------------------

/**
 * A model's rewrite of one task, following the admin's instruction: returned for the admin to review, not stored.
 * The form stays; everything the instruction doesn't mention should too.
 */
export async function aiEditTask(input: { taskId: string; instruction: string; model: string; userId: string; deadline: number }): Promise<{ ok: true; task: TaskContent; model: string } | { ok: false; error: string }> {
  const row = await prisma.practiceTask.findUnique({ where: { id: input.taskId }, select: { courseId: true, skillKey: true, stage: true, form: true, content: true } });
  if (!row) return { ok: false, error: "That task is gone." };
  const skill = await skillFor(row.courseId, row.skillKey);
  if ("error" in skill) return { ok: false, error: skill.error ?? "This skill isn't published yet." };
  const form = row.form as TaskForm;
  const language = practiceLanguage((row.content as unknown as TaskContent).language);
  const facts = await sandboxFacts({ fetch: false, language });
  const context = [
    ...(await taskContext(skill, row.stage, form, language)),
    ...(facts ? [`# THE SANDBOX (the versions code runs with)\n${facts}`] : []),
    `# THE TASK NOW\n${JSON.stringify(row.content, null, 1)}`,
    `# WHAT THE ADMIN WANTS CHANGED\n${input.instruction}`,
  ].join("\n\n");
  const chosen = isAuthoringModel(input.model) ? input.model : DEFAULT_TASK_MODEL;
  const written = await generateWithFallback({
    feature: "graph",
    pool: "AUTHORING",
    userId: input.userId,
    models: authoringChain(chosen),
    chosenFirst: true,
    deadline: input.deadline,
    contents: [
      {
        role: "user",
        parts: [
          { text: context },
          {
            text: `Rewrite THE TASK NOW as the admin asks, as a ${form} task for the same skill and stage. Keep everything the request doesn't ask to change, keep Spanish and English saying the same thing, and keep the key, tests and solutions consistent with any change. Answer with the whole task as the JSON object.`,
          },
        ],
      },
    ],
    config: {
      systemInstruction: systemPrompt(language),
      responseMimeType: "application/json",
      responseSchema: schemaFor(form),
      thinkingConfig: { thinkingLevel: "LOW" as ThinkingLevel },
      maxOutputTokens: 8192,
    },
  });
  if (!written.ok) return { ok: false, error: written.reason === "quota" ? "Today's authoring allowance is used up." : "No model could rewrite the task in time. Try again." };
  try {
    const task = TaskSchema.parse(JSON.parse(written.text));
    return { ok: true, task: withLanguage({ ...task, form }, language), model: written.model };
  } catch {
    return { ok: false, error: `${written.model} didn't answer with a valid task.` };
  }
}

/**
 * Saves an admin's edit (made by hand or with a model): the edited task is proven like a new one; when it passes, it
 * joins the pool as a new task and the old one is retired, so past answers keep pointing at what learners saw.
 */
export async function saveTaskEdit(input: { taskId: string; task: unknown; editedWith: string | null; userId: string; deadline: number }): Promise<GenerateResult> {
  const row = await prisma.practiceTask.findUnique({ where: { id: input.taskId }, select: { id: true, courseId: true, skillKey: true, stage: true, form: true, status: true, content: true } });
  if (!row) return { ok: false, error: "That task is gone." };
  if (row.status === "RETIRED") return { ok: false, error: "That task was retired or already replaced by an edit." };
  const parsed = TaskSchema.safeParse(input.task);
  if (!parsed.success) return { ok: false, error: `The task isn't complete: ${parsed.error.issues.map((issue) => `${issue.path.join(".")} ${issue.message}`).slice(0, 3).join("; ")}` };
  const skill = await skillFor(row.courseId, row.skillKey);
  if ("error" in skill) return { ok: false, error: skill.error ?? "This skill isn't published yet." };
  const form = row.form as TaskForm;
  // The writer decides who checks a question: a model other than the one that wrote it.
  const writer = isAuthoringModel(input.editedWith) ? input.editedWith : "admin";
  const result = await proveAndStore({
    courseId: row.courseId,
    skillKey: row.skillKey,
    stage: row.stage,
    form,
    task: withLanguage({ ...parsed.data, form }, practiceLanguage((row.content as unknown as TaskContent).language)),
    model: writer === "admin" ? "edited by an admin" : `${writer}, edited`,
    userId: input.userId,
    deadline: input.deadline,
    checkGraph: skill.checkGraph,
    subject: skill.subject,
    keepRejected: false,
    editedFromId: row.id,
  });
  if (result.ok) await prisma.practiceTask.update({ where: { id: row.id }, data: { status: "RETIRED" } });
  return result;
}

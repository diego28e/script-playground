// Checks the parts of lesson edits (docs/lesson-edits.md) that need no database and no model: how a model's
// replacements are applied to a lesson, the word diff the editor shows, what the lesson's row says after an edit, and
// the lesson scratchbook's rule (lib/lesson-scratchbook.ts). Pure functions only.
//
//   pnpm lesson-edit:check
import { applyChanges, lessonFieldsOf } from "@/lib/lesson-edits";
import { diffWords } from "@/lib/text-diff";
import { guideHeading, guideObjectives, lessonFingerprint } from "@/lib/lesson-content";
import { lessonScratchbook } from "@/lib/lesson-scratchbook";

let failures = 0;
const check = (name: string, pass: boolean, detail = "") => {
  if (!pass) failures += 1;
  console.log(`${pass ? "ok  " : "FAIL"} ${name}${detail ? `: ${detail}` : ""}`);
};

const lesson = [
  "# 01.01 · Bounded Promise Pool",
  "",
  "## Learning objectives",
  "",
  "1. Run tasks with at most `concurrency` in flight.",
  "2. Fail fast on the first rejection.",
  "",
  "## The challenge",
  "",
  "A pool runs tasks. A pool never runs more than its limit.",
  "",
  "```ts",
  "function runWithConcurrency() {}",
  "```",
].join("\n");

// Applying changes.
const one = applyChanges(lesson, [{ find: "A pool runs tasks.", replace: "A promise pool runs async tasks." }]);
check("a change found once is made", one.ok && one.text.includes("A promise pool runs async tasks.") && one.text.includes("A pool never runs more than its limit."));
const twice = applyChanges(lesson, [{ find: "A pool", replace: "The pool" }]);
check("a passage that appears twice is refused, not replaced in the wrong place", !twice.ok && /more than once/.test(twice.error));
const missing = applyChanges(lesson, [{ find: "A pool runs every task.", replace: "x" }]);
check("a passage not in the lesson word for word is refused", !missing.ok && /isn't in the lesson/.test(missing.error));
const empty = applyChanges(lesson, [{ find: "  ", replace: "x" }]);
check("a change with nothing to find is refused", !empty.ok);
const chained = applyChanges(lesson, [
  { find: "1. Run tasks with at most `concurrency` in flight.", replace: "1. Run async tasks with at most `concurrency` in flight." },
  { find: "2. Fail fast on the first rejection.", replace: "2. Fail fast on the first rejection or synchronous throw." },
]);
check("several changes are made in order", chained.ok && chained.text.includes("Run async tasks") && chained.text.includes("synchronous throw"));
const crlf = applyChanges(lesson.replace(/\n/g, "\r\n"), [{ find: "## The challenge\n\nA pool runs tasks.", replace: "## The challenge\n\nA promise pool runs tasks." }]);
check("a lesson stored with Windows line endings is matched as text", crlf.ok && crlf.text.includes("A promise pool runs tasks.") && !crlf.text.includes("\r"));
const same = applyChanges(lesson, [{ find: "A pool runs tasks.", replace: "A pool runs tasks." }]);
check("a change that changes nothing is skipped", same.ok && same.text === lesson);

// The diff the editor shows.
const parts = diffWords("A pool runs tasks.", "A promise pool runs async tasks.");
check("the diff joins back into the old text", parts.filter((p) => p.kind !== "added").map((p) => p.text).join("") === "A pool runs tasks.");
check("the diff joins back into the new text", parts.filter((p) => p.kind !== "removed").map((p) => p.text).join("") === "A promise pool runs async tasks.");
check("the diff marks only the new words as added", parts.filter((p) => p.kind === "added").map((p) => p.text.trim()).join("|") === "promise|async", JSON.stringify(parts));
check("a removal with nothing added is one removed part", JSON.stringify(diffWords("a b c", "a c")) === JSON.stringify([{ kind: "same", text: "a " }, { kind: "removed", text: "b " }, { kind: "same", text: "c" }]));

// The lesson's row after an edit: what the import would store for the same text.
const edited = chained.ok ? chained.text : "";
const fields = lessonFieldsOf(edited, "Bounded Promise Pool", "01.01");
check("objectives are read again from the edited text", JSON.stringify(fields.objectives) === JSON.stringify(guideObjectives(edited)) && fields.objectives[0] === "Run async tasks with at most `concurrency` in flight.");
check("the fingerprint is the import's for that text", fields.contentHash === lessonFingerprint("Bounded Promise Pool", fields.objectives, edited));
check("the fingerprint changes with the text", fields.contentHash !== lessonFingerprint("Bounded Promise Pool", guideObjectives(lesson), lesson));
const retitled = lessonFieldsOf(lesson.replace("# 01.01 · Bounded Promise Pool", "# 01.01 · A Bounded Promise Pool"), "Bounded Promise Pool", "01.01");
check("an edited top heading changes the title, and keeps the code", retitled.title === "A Bounded Promise Pool" && retitled.code === "01.01");
const timed = lessonFieldsOf(`# 01.01 · Pool\n\n**Time:** 35-45 min\n`, "Pool", "01.01");
check("an edited time estimate is read again, with its minutes", timed.estimatedTime === "35-45 min" && timed.estimatedMinutes === 45);
check("the heading parse is the import's", JSON.stringify(guideHeading(lesson)) === JSON.stringify(["01.01", "Bounded Promise Pool"]));

// The scratchbook beside a lesson.
const ts = { practiceScratchbook: true, practiceLanguage: "typescript" };
check("a TypeScript lesson with TypeScript code gets the TypeScript scratchbook", lessonScratchbook(ts, "Text\n\n```ts\nconst a = 1;\n```", true) === "typescript");
check("a lesson with no code in the course's language gets none", lessonScratchbook(ts, "Text\n\n```bash\nls\n```", true) === null);
check("a challenge lesson gets it even without a fence", lessonScratchbook(ts, "## The challenge\n\nDo it.\n\n## Solutions\n\nDone.", true) === "typescript");
check("signed out: none", lessonScratchbook(ts, "```ts\nx\n```", false) === null);
check("a course with the scratchbook off: none", lessonScratchbook({ ...ts, practiceScratchbook: false }, "```ts\nx\n```", true) === null);
check("a Python course's lesson with Python code gets Python", lessonScratchbook({ practiceScratchbook: true, practiceLanguage: "python" }, "```python\nprint(1)\n```", true) === "python");

console.log(failures ? `${failures} failed.` : "All passed.");
process.exit(failures ? 1 : 0);

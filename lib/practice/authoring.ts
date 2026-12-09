import { createHash, timingSafeEqual } from "node:crypto";
import type { PracticeJob, PracticeJobItem, PracticeJobKind } from "@prisma/client";
import { logAi } from "@/lib/ai/gemini";
import { prisma } from "@/lib/prisma";
import { REQUEST_BUDGET_MS } from "@/lib/request-budget";
import { draftBrief, RESPONSE_SCHEMA as DRAFT_SCHEMA, submitDraft } from "@/lib/practice/draft";
import { ACTIVE, claimNext, finishItem, HALTS, MAX_ATTEMPTS } from "@/lib/practice/jobs";
import { submitTask, taskBrief } from "@/lib/practice/tasks";

// The authoring API (docs/practice.md, "Claude Code"): a Claude Code scheduled task works through the practice jobs an
// admin started with "Claude Code" as the model. It writes each draft or task itself, and the platform checks it, proves
// it and stores it exactly as it does its own writers' work:
//   - next: claims the next item of an active Claude Code job, with everything a writer is told about it (the brief);
//   - submit: a draft is saved for review; a task is proven (grader, blind check) and joins the pool, or comes back with
//     what the proof said so the writer can fix it and send it again.
// The scheduled task never reaches the database or a model key: one token, PRACTICE_AUTHORING_TOKEN, opens these two
// routes and nothing else.

/** An item a run took and never finished (its session ended) goes back in the queue after this long. */
export const LEASE_MS = 20 * 60_000;
/** How many tries a writer gets at one item before the last one is stored as rejected. */
export const TRIES = 3;

const log = (event: string, entry: Record<string, unknown>) => logAi("info", { event, ...entry });

/** Whether the request carries the authoring token (compared in constant time). False while none is configured. */
export function authoringAuthorized(request: Request): boolean {
  const token = process.env.PRACTICE_AUTHORING_TOKEN ?? "";
  if (token.length < 32) return false;
  const header = request.headers.get("authorization") ?? "";
  const given = /^Bearer\s+(.+)$/i.exec(header)?.[1]?.trim() ?? "";
  if (!given) return false;
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(given), digest(token));
}

export const KINDS = { drafts: "DRAFT_LESSONS", tasks: "WRITE_TASKS" } as const satisfies Record<string, PracticeJobKind>;

/** Items a run took and abandoned: back in the queue, or failed once they've had every attempt. */
async function releaseStale() {
  const before = new Date(Date.now() - LEASE_MS);
  const stale = await prisma.practiceJobItem.findMany({
    where: { status: "RUNNING", startedAt: { lt: before }, job: { runner: "CLAUDE_CODE" } },
    select: { id: true, attempts: true, label: true, jobId: true },
  });
  for (const item of stale) {
    const failed = item.attempts >= MAX_ATTEMPTS;
    await prisma.practiceJobItem.updateMany({
      where: { id: item.id, status: "RUNNING" },
      data: failed
        ? { status: "FAILED", result: `After ${item.attempts} attempts: no answer from Claude Code within ${LEASE_MS / 60_000} minutes`, finishedAt: new Date() }
        : { status: "PENDING", result: `Attempt ${item.attempts}: Claude Code took it and didn't answer within ${LEASE_MS / 60_000} minutes` },
    });
    log("practice.authoring.released", { jobId: item.jobId, item: item.label, failed });
  }
}

/** Closes a job with nothing left to do here; true when it's closed (stopped or done). */
async function closeIfFinished(job: PracticeJob): Promise<boolean> {
  const running = await prisma.practiceJobItem.count({ where: { jobId: job.id, status: "RUNNING" } });
  if (job.status === "STOPPING") {
    if (running) return false;
    await prisma.practiceJob.updateMany({ where: { id: job.id, status: "STOPPING" }, data: { status: "STOPPED", finishedAt: new Date() } });
    log("practice.job.finished", { jobId: job.id, status: "STOPPED" });
    return true;
  }
  const open = await prisma.practiceJobItem.count({ where: { jobId: job.id, status: { in: ["PENDING", "RUNNING"] } } });
  if (open) return false;
  await prisma.practiceJob.updateMany({ where: { id: job.id, status: "RUNNING" }, data: { status: "DONE", finishedAt: new Date() } });
  log("practice.job.finished", { jobId: job.id, status: "DONE" });
  return true;
}

type Brief = {
  system: string;
  context: string;
  instruction: string;
  /** The JSON the answer must be (Google's schema notation: OBJECT, STRING, ARRAY…; `required` lists what must be there). */
  responseSchema: unknown;
  /** Tasks: the form to write, and the forms the stage takes. */
  form?: string;
  forms?: string[];
};

export type NextItem =
  | { status: "item"; item: { id: string; kind: "draft" | "task"; label: string; course: string; attempt: number; triesLeft: number }; brief: Brief }
  | { status: "none"; message: string; waiting: number };

/**
 * The next item to write, from the oldest active Claude Code job (narrowed to a course and a kind when asked), claimed
 * for this run: no other run gets it while it's in progress. Drafts come one at a time per job, in course order.
 */
export async function nextItem(filter: { course?: string; kind?: PracticeJobKind }): Promise<NextItem> {
  await releaseStale();
  const jobs = await prisma.practiceJob.findMany({
    where: {
      runner: "CLAUDE_CODE",
      status: { in: [...ACTIVE] },
      ...(filter.kind ? { kind: filter.kind } : {}),
      ...(filter.course ? { course: { slug: filter.course } } : {}),
    },
    orderBy: { createdAt: "asc" },
    include: { course: { select: { slug: true } } },
  });
  let waiting = 0;
  for (const job of jobs) {
    if (await closeIfFinished(job)) continue;
    if (job.status === "STOPPING") continue;
    const now = new Date();
    if (job.status === "QUEUED") {
      await prisma.practiceJob.update({ where: { id: job.id }, data: { status: "RUNNING", startedAt: job.startedAt ?? now, heartbeatAt: now } });
      log("practice.job.started", { jobId: job.id, kind: job.kind, runner: "CLAUDE_CODE" });
    } else {
      await prisma.practiceJob.update({ where: { id: job.id }, data: { heartbeatAt: now } });
    }
    const running = await prisma.practiceJobItem.count({ where: { jobId: job.id, status: "RUNNING" } });
    if (running >= job.concurrency) {
      waiting += 1;
      continue;
    }
    const item = await claimNext(job.id);
    if (!item) {
      // Items waiting for their retry time, or in progress in another run.
      waiting += 1;
      continue;
    }
    const brief = await briefFor(job, item);
    if ("error" in brief) {
      const halt = HALTS.test(brief.error);
      await finishItem(job, item, halt ? { status: "HALT", result: brief.error } : { status: "REJECTED", result: brief.error });
      if (halt) continue;
      return nextItem(filter);
    }
    log("practice.authoring.next", { jobId: job.id, item: item.label, attempt: item.attempts });
    return {
      status: "item",
      item: { id: item.id, kind: job.kind === "DRAFT_LESSONS" ? "draft" : "task", label: item.label, course: job.course.slug, attempt: item.attempts, triesLeft: TRIES },
      brief,
    };
  }
  return {
    status: "none",
    waiting,
    message: waiting
      ? "Nothing to take right now: the remaining items are in progress in another run or wait for a retry. End this run."
      : "No Claude Code job has work left. End this run.",
  };
}

async function briefFor(job: PracticeJob, item: PracticeJobItem): Promise<Brief | { error: string }> {
  if (job.kind === "DRAFT_LESSONS") {
    const brief = await draftBrief(item.lessonId!);
    if (!brief) return { error: "That lesson is gone." };
    return { system: brief.system, context: brief.context, instruction: brief.instruction, responseSchema: DRAFT_SCHEMA };
  }
  const brief = await taskBrief({ courseId: job.courseId, skillKey: item.skillKey!, stage: item.stage! });
  if (!brief.ok) return { error: brief.error };
  return { system: brief.system, context: brief.context, instruction: brief.instruction, responseSchema: brief.responseSchema, form: brief.form, forms: [...brief.forms] };
}

export type SubmitAnswer =
  /** Saved: a draft waiting for review, or a proven task in the pool. Take the next item. */
  | { status: "saved"; message: string }
  /** The proof failed and the task can be fixed: send the fixed version with the same item id. */
  | { status: "fix"; reason: string; detail: string; triesLeft: number }
  /** Done with this item without a saved result (rejected on the last try, skipped, or left for a retry). Move on. */
  | { status: "closed"; message: string }
  | { status: "error"; message: string; httpStatus: number };

/** Ends an item as failed, with why: it shows among the job's problems for the admin. */
async function failItem(item: PracticeJobItem, why: string) {
  await prisma.practiceJobItem.update({ where: { id: item.id }, data: { status: "FAILED", result: why.slice(0, 1000), finishedAt: new Date() } });
  log("practice.authoring.failed", { jobId: item.jobId, item: item.label, why: why.slice(0, 200) });
}

/** Writer names are kept short and start with "claude" (so a model of another provider checks its questions). */
const writerName = (model: string | undefined) => `claude-code${model ? `:${model.replace(/[^\w.-]/g, "").slice(0, 40)}` : ""}`;

/**
 * A run's answer for the item it took: a draft or a task (`result`, the JSON its brief asked for), or `skip` with why.
 * `tries` counts this run's sends for the item, 1 to TRIES; the last one's failed proof is stored as rejected.
 */
export async function submitItem(input: { itemId: string; result?: unknown; skip?: string; tries: number; model?: string }): Promise<SubmitAnswer> {
  const item = await prisma.practiceJobItem.findUnique({ where: { id: input.itemId }, include: { job: true } });
  if (!item || item.job.runner !== "CLAUDE_CODE") return { status: "error", message: "No such item.", httpStatus: 404 };
  if (item.status !== "RUNNING") return { status: "error", message: `This item is ${item.status.toLowerCase()}, not in progress: take another with next.`, httpStatus: 409 };
  const job = item.job;
  await prisma.practiceJob.update({ where: { id: job.id }, data: { heartbeatAt: new Date() } });
  const writer = writerName(input.model);

  if (input.skip !== undefined) {
    await failItem(item, `Skipped by Claude Code: ${input.skip.slice(0, 500) || "no reason given"}`);
    return { status: "closed", message: "Skipped; it's listed among the job's problems for the admin." };
  }
  if (input.result === undefined) return { status: "error", message: "Send result (the JSON object) or skip (why).", httpStatus: 400 };
  const final = input.tries >= TRIES;

  if (job.kind === "DRAFT_LESSONS") {
    const saved = await submitDraft(item.lessonId!, input.result, writer);
    if (saved.ok) {
      await finishItem(job, item, { status: "OK", result: `${saved.skills} skills, ${saved.edges} prerequisites${saved.dropped.length ? `; dropped ${saved.dropped.join(", ")}` : ""}`, model: writer });
      return { status: "saved", message: `Saved for review: ${saved.skills} skills, ${saved.edges} prerequisites.${saved.dropped.length ? ` Dropped: ${saved.dropped.join("; ")}.` : ""}` };
    }
    if (!final && saved.error !== "Lesson not found.") return { status: "fix", reason: saved.error, detail: "detail" in saved ? (saved.detail ?? "") : "", triesLeft: TRIES - input.tries };
    await failItem(item, `Claude Code's draft wasn't saved: ${saved.error}`);
    return { status: "closed", message: `Not saved: ${saved.error}` };
  }

  const result = await submitTask({
    courseId: job.courseId,
    skillKey: item.skillKey!,
    stage: item.stage!,
    task: input.result,
    writer,
    userId: job.createdById,
    final,
    deadline: Date.now() + REQUEST_BUDGET_MS,
  });
  if (result.ok) {
    await finishItem(job, item, { status: "OK", result: result.note || "written and proven", model: writer });
    log("practice.authoring.proven", { jobId: job.id, item: item.label, tries: input.tries });
    return { status: "saved", message: `Proven and in the pool (${result.note}).` };
  }
  if (HALTS.test(result.error)) {
    await finishItem(job, item, { status: "HALT", result: result.error });
    return { status: "closed", message: `The job stopped: ${result.error}` };
  }
  if (result.taskId) {
    // The last try failed its proof: stored as rejected, under its skill, like the worker's.
    await finishItem(job, item, { status: "REJECTED", result: `${result.error} (after ${input.tries} tries)`, model: writer });
    return { status: "closed", message: `${result.error}. Stored as rejected; move on.` };
  }
  if (result.fixable && !final) return { status: "fix", reason: result.error, detail: result.detail ?? "", triesLeft: TRIES - input.tries };
  // Something passing (the grader or the checking model didn't answer): the item goes back for a later retry.
  await finishItem(job, item, { status: "RETRY", result: result.error });
  return { status: "closed", message: `${result.error}. The platform will offer it again later; move on.` };
}

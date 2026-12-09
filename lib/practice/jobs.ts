import { Prisma, type PracticeJob, type PracticeJobItem, type PracticeJobKind, type PracticeJobRunner } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { logAi } from "@/lib/ai/gemini";
import { draftLesson } from "@/lib/practice/draft";
import type { PublishedGraph } from "@/lib/practice/graph";
import { generateTask } from "@/lib/practice/tasks";
import { claudeCodeFireable } from "@/lib/practice/claude-code";

// Practice jobs (docs/practice.md, "Jobs"): bulk work the admin starts and the practice worker on the lab server
// (services/practice-worker) carries out, with no request time limit, so it keeps going with the admin page closed.
//   - createPracticeJob lists the items (every published stage with no proven task, or every lesson not drafted);
//   - the worker's runWorkerTick picks the oldest active job and keeps `concurrency` items in progress, each with a
//     generous budget, retrying an item that failed for a passing reason (a model or the grader didn't answer)
//     with a pause, until every item is done, the admin stops it, or something every item would hit halts it;
//   - jobView is what the admin page polls.

/** How long one item may work in the worker: there's no request limit there, only good sense. */
export const ITEM_BUDGET_MS = 150_000;
/** Attempts per item before it counts as failed, and the pause before each retry. */
export const MAX_ATTEMPTS = 3;
const RETRY_AFTER_MS = [30_000, 120_000];
/** The page warns when an active job's worker has been quiet this long (it beats every few seconds while working). */
export const WORKER_QUIET_MS = 60_000;
/** A Claude Code run's item it took and never finished (its session ended) goes back in the queue after this long. */
export const LEASE_MS = 20 * 60_000;
/**
 * A Claude Code job with nothing in progress and no word from a run for this long is between runs: the last run did its
 * batch and ended (a run beats on every claim and every answer, a few seconds to a minute or two apart).
 */
export const RUN_QUIET_MS = 3 * 60_000;
/** Finishes further apart than this belong to different runs, for "the last run wrote N". */
const RUN_GAP_MS = 10 * 60_000;
/** Items the problem list keeps. */
const PROBLEMS = 200;
/** A skill with this many rejected tasks in one job, repairs and all, is flagged: its tasks may need a live service. */
const STRUGGLING = 3;

export const ACTIVE = ["QUEUED", "RUNNING", "STOPPING"] as const;

const LADDER = ["recognise", "recall", "produce", "apply", "example", "complete", "write", "transfer"];
const ladderOrder = (stages: string[]) => [...stages].sort((a, b) => (LADDER.indexOf(a) === -1 ? 99 : LADDER.indexOf(a)) - (LADDER.indexOf(b) === -1 ? 99 : LADDER.indexOf(b)));

const log = (event: string, entry: Record<string, unknown>) => logAi("info", { event, ...entry });

/** The course's published stages that have no proven task yet, in course order. */
async function missingStages(courseId: string): Promise<{ skillKey: string; stage: string }[]> {
  const latest = await prisma.skillGraphVersion.findFirst({ where: { courseId }, orderBy: { version: "desc" }, select: { graph: true } });
  if (!latest) return [];
  const graph = (latest.graph as unknown as PublishedGraph).graph;
  const counts = await prisma.practiceTask.groupBy({ by: ["skillKey", "stage"], where: { courseId, status: "PROVEN" }, _count: { _all: true } });
  const proven = new Set(counts.map((row) => `${row.skillKey}\u0000${row.stage}`));
  return graph.skills.flatMap((skill) => ladderOrder(Object.keys(skill.forms ?? {})).filter((stage) => !proven.has(`${skill.id}\u0000${stage}`)).map((stage) => ({ skillKey: skill.id, stage })));
}

/** Starts a job for a course: refuses when one is already active there, or when there's nothing to do. */
/**
 * Lessons whose text changed after their skills were drafted (lib/lesson-content.ts, docs/practice.md "When a lesson
 * changes"): an import found them different after the draft's date. Redrafting one clears it.
 */
export async function changedLessons(courseId: string): Promise<{ id: string; code: string | null; title: string }[]> {
  const lessons = await prisma.lesson.findMany({
    where: { module: { courseId }, contentChangedAt: { not: null }, missingSince: null, practiceDraft: { isNot: null } },
    orderBy: [{ module: { position: "asc" } }, { position: "asc" }],
    select: { id: true, code: true, title: true, contentChangedAt: true, practiceDraft: { select: { draftedAt: true } } },
  });
  return lessons.filter((lesson) => lesson.practiceDraft && lesson.contentChangedAt! > lesson.practiceDraft.draftedAt).map(({ id, code, title }) => ({ id, code, title }));
}

export async function createPracticeJob(input: {
  courseId: string;
  kind: PracticeJobKind;
  userId: string;
  model?: string;
  changedOnly?: boolean;
  /** Who carries it out: the lab's worker (the default), or a Claude Code scheduled task (lib/practice/authoring.ts). */
  runner?: PracticeJobRunner;
}): Promise<{ ok: true; job: PracticeJob; items: number } | { ok: false; error: string }> {
  const active = await prisma.practiceJob.findFirst({ where: { courseId: input.courseId, status: { in: [...ACTIVE] } }, select: { id: true } });
  if (active) return { ok: false, error: "A job is already running for this course. Stop it first, or wait for it to finish." };

  let items: Omit<Prisma.PracticeJobItemCreateManyInput, "jobId">[];
  if (input.kind === "WRITE_TASKS") {
    items = (await missingStages(input.courseId)).map(({ skillKey, stage }, position) => ({ position, skillKey, stage, label: `${skillKey} · ${stage}` }));
  } else {
    // Drafting: the lessons with no draft yet, or (changedOnly) the drafted ones whose text changed since. A lesson no
    // longer in the repository is never drafted.
    const lessons = input.changedOnly
      ? await changedLessons(input.courseId)
      : await prisma.lesson.findMany({
          where: { module: { courseId: input.courseId }, practiceDraft: null, missingSince: null },
          orderBy: [{ module: { position: "asc" } }, { position: "asc" }],
          select: { id: true, code: true, title: true },
        });
    items = lessons.map((lesson, position) => ({ position, lessonId: lesson.id, label: lesson.code ?? lesson.title.replaceAll("`", "") }));
  }
  if (!items.length) {
    return { ok: false, error: input.kind === "WRITE_TASKS" ? "Every published stage already has a proven task." : input.changedOnly ? "No lesson has changed since its skills were drafted." : "Every lesson is drafted." };
  }

  const job = await prisma.practiceJob.create({
    // Drafts one at a time either way: a lesson's draft builds on the skills of the lessons before it. Tasks: the
    // worker writes 2 at a time; a Claude Code run, 4 (its workers, .claude/skills/practice-authoring/SKILL.md).
    data: {
      courseId: input.courseId,
      kind: input.kind,
      runner: input.runner ?? "WORKER",
      model: input.model,
      concurrency: input.kind === "WRITE_TASKS" ? (input.runner === "CLAUDE_CODE" ? 4 : 2) : 1,
      createdById: input.userId,
    },
  });
  // In chunks: a course can have thousands of stages.
  for (let at = 0; at < items.length; at += 1000) {
    await prisma.practiceJobItem.createMany({ data: items.slice(at, at + 1000).map((item) => ({ ...item, jobId: job.id })) });
  }
  log("practice.job.created", { jobId: job.id, courseId: input.courseId, kind: input.kind, runner: job.runner, items: items.length, userId: input.userId });
  return { ok: true, job, items: items.length };
}

/** Stop: a queued job stops at once; a running one finishes the items in progress first (the worker sees STOPPING). */
export async function stopPracticeJob(jobId: string): Promise<boolean> {
  // A Claude Code job stops at once: an item a run holds goes back to the queue, and that run's answer is refused
  // (lib/practice/authoring.ts), so it moves on and finds nothing left.
  const claude = await prisma.practiceJob.findUnique({ where: { id: jobId }, select: { runner: true, status: true } });
  if (claude?.runner === "CLAUDE_CODE" && (ACTIVE as readonly string[]).includes(claude.status)) {
    await prisma.$transaction([
      prisma.practiceJobItem.updateMany({ where: { jobId, status: "RUNNING" }, data: { status: "PENDING", attempts: { decrement: 1 } } }),
      prisma.practiceJob.update({ where: { id: jobId }, data: { status: "STOPPED", finishedAt: new Date() } }),
    ]);
    log("practice.job.finished", { jobId, status: "STOPPED" });
    return true;
  }
  const queued = await prisma.practiceJob.updateMany({ where: { id: jobId, status: "QUEUED" }, data: { status: "STOPPED", finishedAt: new Date() } });
  if (queued.count) return true;
  const running = await prisma.practiceJob.updateMany({ where: { id: jobId, status: "RUNNING" }, data: { status: "STOPPING" } });
  return running.count > 0;
}

/** What the admin page shows of a course's latest job. */
export async function jobView(courseId: string) {
  const job = await prisma.practiceJob.findFirst({ where: { courseId }, orderBy: { createdAt: "desc" } });
  if (!job) return null;
  const [byStatus, running, problems, rejectedBySkill] = await Promise.all([
    prisma.practiceJobItem.groupBy({ by: ["status"], where: { jobId: job.id }, _count: { _all: true } }),
    prisma.practiceJobItem.findMany({ where: { jobId: job.id, status: "RUNNING" }, orderBy: { position: "asc" }, select: { label: true, attempts: true, startedAt: true } }),
    prisma.practiceJobItem.findMany({
      where: { jobId: job.id, OR: [{ status: { in: ["REJECTED", "FAILED"] } }, { status: "PENDING", attempts: { gt: 0 } }] },
      orderBy: { finishedAt: "desc" },
      take: PROBLEMS,
      select: { label: true, status: true, attempts: true, result: true },
    }),
    prisma.practiceJobItem.groupBy({ by: ["skillKey"], where: { jobId: job.id, status: "REJECTED", skillKey: { not: null } }, _count: { _all: true } }),
  ]);
  const count = (status: string) => byStatus.find((row) => row.status === status)?._count._all ?? 0;
  const total = byStatus.reduce((sum, row) => sum + row._count._all, 0);
  const finished = count("OK") + count("REJECTED") + count("FAILED");
  const active = (ACTIVE as readonly string[]).includes(job.status);
  // Since the job started, how long each finished item has taken on average, for "about … left".
  const elapsed = job.startedAt ? (Date.now() - job.startedAt.getTime()) / 1000 : 0;
  // Not for a Claude Code job: it moves only while a scheduled run is going, so its pace says nothing of the time left.
  const left = active && job.runner === "WORKER" && finished > 0 && elapsed > 0 ? Math.round((elapsed / finished) * (total - finished)) : null;
  // A Claude Code job is only worked on while a scheduled run is going: quiet between runs is normal.
  const quiet = active && job.runner === "WORKER" && (job.heartbeatAt ? Date.now() - job.heartbeatAt.getTime() > WORKER_QUIET_MS : Date.now() - job.createdAt.getTime() > 30_000);
  return {
    ...(await claudeCodeState(job, active, running)),
    id: job.id,
    kind: job.kind,
    runner: job.runner,
    status: job.status,
    active,
    error: job.error,
    total,
    counts: { ok: count("OK"), rejected: count("REJECTED"), failed: count("FAILED"), pending: count("PENDING"), running: count("RUNNING") },
    running: running.map((item) => ({ label: item.label, attempt: item.attempts, since: item.startedAt?.toISOString() ?? null })),
    problems: problems.map((item) => ({ label: item.label, status: item.status, attempts: item.attempts, why: item.result ?? "" })),
    // Skills whose tasks keep failing their proof even after repairs: candidates for "questions only" in the skill editor.
    struggling: rejectedBySkill
      .filter((row) => row._count._all >= STRUGGLING)
      .map((row) => ({ skillKey: row.skillKey!, rejected: row._count._all }))
      .sort((a, b) => b.rejected - a.rejected),
    createdAt: job.createdAt.toISOString(),
    startedAt: job.startedAt?.toISOString() ?? null,
    finishedAt: job.finishedAt?.toISOString() ?? null,
    secondsLeft: left,
    // The worker hasn't been heard from: it isn't running, or it's stuck (the page says so).
    workerQuiet: quiet,
  };
}
export type PracticeJobView = NonNullable<Awaited<ReturnType<typeof jobView>>>;

/**
 * Where a Claude Code job stands between its runs. A run does a batch (SKILL.md caps it) and ends; nothing starts the
 * next one but its schedule, "Run now" or the page's button, so the page says when the last one ended and what it did.
 *   - waitingForRun: no run is working on it now (none has started yet, or the last one ended);
 *   - lastRun: what the last run finished, and when, found by grouping finishes that came close together;
 *   - canStartRun: the API trigger is set up, so the page can start the next run itself.
 */
async function claudeCodeState(job: PracticeJob, active: boolean, running: { startedAt: Date | null }[]) {
  if (job.runner !== "CLAUDE_CODE") return { waitingForRun: false, lastRun: null, canStartRun: false };
  const now = Date.now();
  // An item a run took and abandoned (its session ended) doesn't count as work in progress.
  const live = running.some((item) => item.startedAt && now - item.startedAt.getTime() < LEASE_MS);
  const heard = job.heartbeatAt ? now - job.heartbeatAt.getTime() < RUN_QUIET_MS : false;
  // Starting a run counts as a sign of life (actions/practice-jobs.ts), so the page reads "starting" until it claims.
  const waitingForRun = active && job.status !== "STOPPING" && !live && !heard;
  const finishes = await prisma.practiceJobItem.findMany({
    where: { jobId: job.id, status: { in: ["OK", "REJECTED", "FAILED"] }, finishedAt: { not: null } },
    orderBy: { finishedAt: "desc" },
    take: 500,
    select: { finishedAt: true, status: true },
  });
  let lastRun: { ok: number; rejected: number; failed: number; endedAt: string } | null = null;
  if (finishes.length) {
    const run = [finishes[0]];
    for (let index = 1; index < finishes.length; index++) {
      if (run[run.length - 1].finishedAt!.getTime() - finishes[index].finishedAt!.getTime() > RUN_GAP_MS) break;
      run.push(finishes[index]);
    }
    lastRun = {
      ok: run.filter((item) => item.status === "OK").length,
      rejected: run.filter((item) => item.status === "REJECTED").length,
      failed: run.filter((item) => item.status === "FAILED").length,
      // Its last finish: the heartbeat isn't, as starting the next run sets it too.
      endedAt: finishes[0].finishedAt!.toISOString(),
    };
  }
  return { waitingForRun, lastRun, canStartRun: claudeCodeFireable() };
}

// --- The worker's side --------------------------------------------------------------------------------------------

/** Takes the next item that may run (one at a time, so two workers never take the same one). */
export async function claimNext(jobId: string): Promise<PracticeJobItem | null> {
  const rows = await prisma.$queryRaw<PracticeJobItem[]>`
    UPDATE practice_job_item SET status = 'RUNNING', "startedAt" = now(), attempts = attempts + 1
    WHERE id = (
      SELECT id FROM practice_job_item
      WHERE "jobId" = ${jobId} AND status = 'PENDING' AND ("notBefore" IS NULL OR "notBefore" <= now())
      ORDER BY position LIMIT 1 FOR UPDATE SKIP LOCKED
    )
    RETURNING *`;
  return rows[0] ?? null;
}

/** An outcome every later item would hit too: the job halts instead of failing item after item. */
export const HALTS = /allowance|isn't published|not published/i;

export type Outcome = { status: "OK" | "REJECTED"; result: string; model?: string } | { status: "RETRY"; result: string } | { status: "HALT"; result: string };

/** Does one item. Never throws: a throw is a passing failure, retried. */
async function doItem(job: PracticeJob, item: PracticeJobItem): Promise<Outcome> {
  try {
    if (job.kind === "WRITE_TASKS") {
      // Thorough: the sandbox's versions for the writer, and up to two repairs of a task that fails its proof.
      const result = await generateTask({ courseId: job.courseId, skillKey: item.skillKey!, stage: item.stage!, userId: job.createdById, deadline: Date.now() + ITEM_BUDGET_MS, thorough: true });
      if (result.ok) return { status: "OK", result: result.note || "written and proven", model: result.model };
      if (HALTS.test(result.error)) return { status: "HALT", result: result.error };
      // Stored as rejected: the task didn't pass its proof, a real outcome. Anything else (no model answered, the
      // grader didn't, a repeat of a task the pool has) is worth another try.
      if (result.taskId) return { status: "REJECTED", result: result.error, model: result.model };
      return { status: "RETRY", result: result.error };
    }
    const result = await draftLesson(item.lessonId!, job.createdById, job.model ?? undefined, ITEM_BUDGET_MS);
    if (result.ok) return { status: "OK", result: `${result.skills} skills, ${result.edges} prerequisites`, model: result.model };
    if (HALTS.test(result.error)) return { status: "HALT", result: result.error };
    return { status: "RETRY", result: result.error };
  } catch (error) {
    return { status: "RETRY", result: error instanceof Error ? error.message : String(error) };
  }
}

/** Records an item's outcome: done, or back in the queue for a retry after a pause, or failed after the last attempt. */
export async function finishItem(job: PracticeJob, item: PracticeJobItem, outcome: Outcome) {
  const now = new Date();
  if (outcome.status === "OK" || outcome.status === "REJECTED") {
    await prisma.practiceJobItem.update({ where: { id: item.id }, data: { status: outcome.status, result: outcome.result.slice(0, 1000), model: outcome.model, finishedAt: now } });
  } else if (outcome.status === "RETRY" && item.attempts < MAX_ATTEMPTS) {
    const wait = RETRY_AFTER_MS[Math.min(item.attempts - 1, RETRY_AFTER_MS.length - 1)];
    await prisma.practiceJobItem.update({ where: { id: item.id }, data: { status: "PENDING", notBefore: new Date(now.getTime() + wait), result: `Attempt ${item.attempts} didn't finish: ${outcome.result}`.slice(0, 1000) } });
  } else {
    await prisma.practiceJobItem.update({ where: { id: item.id }, data: { status: "FAILED", result: `After ${item.attempts} attempts: ${outcome.result}`.slice(0, 1000), finishedAt: now } });
  }
  if (outcome.status === "HALT") {
    await prisma.practiceJob.updateMany({ where: { id: job.id, status: { in: ["RUNNING", "STOPPING"] } }, data: { status: "HALTED", error: outcome.result.slice(0, 1000), finishedAt: now } });
  }
  log("practice.job.item", { jobId: job.id, item: item.label, attempt: item.attempts, outcome: outcome.status, result: outcome.result.slice(0, 300) });
}

/** The worker's state between ticks: the items in progress, by job. */
export type WorkerState = { inFlight: Map<string, Promise<void>>; stopping: boolean };

/**
 * One pass of the worker: picks the oldest active job, beats its heart, fills free slots with items, and closes the
 * job when it's done or stopped. Items run in the background (state.inFlight); the next tick sees their results.
 */
export async function runWorkerTick(state: WorkerState) {
  // Never a Claude Code job: those are written by a scheduled task, through the authoring API.
  const job = await prisma.practiceJob.findFirst({ where: { status: { in: [...ACTIVE] }, runner: "WORKER" }, orderBy: { createdAt: "asc" } });
  if (!job) return;
  const now = new Date();
  if (job.status === "QUEUED") {
    await prisma.practiceJob.update({ where: { id: job.id }, data: { status: "RUNNING", startedAt: job.startedAt ?? now, heartbeatAt: now } });
    log("practice.job.started", { jobId: job.id, kind: job.kind });
  } else {
    await prisma.practiceJob.update({ where: { id: job.id }, data: { heartbeatAt: now } });
  }

  const mine = [...state.inFlight.keys()].filter((key) => key.startsWith(`${job.id}:`)).length;
  if (job.status !== "STOPPING" && !state.stopping) {
    for (let slot = mine; slot < job.concurrency; slot++) {
      const item = await claimNext(job.id);
      if (!item) break;
      const key = `${job.id}:${item.id}`;
      const work = doItem(job, item)
        .then((outcome) => finishItem(job, item, outcome))
        .catch((error) => log("practice.job.error", { jobId: job.id, item: item.label, error: String(error) }))
        .finally(() => state.inFlight.delete(key));
      state.inFlight.set(key, work);
    }
  }

  // Close the job when nothing is left to do here.
  const stillMine = [...state.inFlight.keys()].some((key) => key.startsWith(`${job.id}:`));
  if (stillMine) return;
  if (job.status === "STOPPING") {
    await prisma.practiceJob.update({ where: { id: job.id }, data: { status: "STOPPED", finishedAt: new Date() } });
    log("practice.job.finished", { jobId: job.id, status: "STOPPED" });
    return;
  }
  const open = await prisma.practiceJobItem.count({ where: { jobId: job.id, status: { in: ["PENDING", "RUNNING"] } } });
  if (open === 0) {
    await prisma.practiceJob.updateMany({ where: { id: job.id, status: "RUNNING" }, data: { status: "DONE", finishedAt: new Date() } });
    log("practice.job.finished", { jobId: job.id, status: "DONE" });
  }
}

/**
 * On the worker's start: items left RUNNING by a worker that stopped mid-item go back in the queue (there is one
 * worker, so anything RUNNING now is orphaned). Their attempt is given back.
 */
export async function recoverOrphans() {
  const recovered = await prisma.practiceJobItem.updateMany({ where: { status: "RUNNING", job: { runner: "WORKER" } }, data: { status: "PENDING", attempts: { decrement: 1 } } });
  if (recovered.count) log("practice.job.recovered", { items: recovered.count });
}

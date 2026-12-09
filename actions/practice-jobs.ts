"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { CLAUDE_CODE_MODEL, claudeCodeAvailable, fireClaudeCode } from "@/lib/practice/claude-code";
import { createPracticeJob, jobView, stopPracticeJob, type PracticeJobView } from "@/lib/practice/jobs";

// The admin page's side of practice jobs (lib/practice/jobs.ts, docs/practice.md "Jobs"): start one, stop it, and
// read how it's going. The work itself is the practice worker's, on the lab server, or, with Claude Code chosen as the
// model, the Claude Code scheduled task's (lib/practice/authoring.ts), which this asks to start at once when its API
// trigger is set up.

type Result<T = object> = ({ success: true } & T) | { success: false; error: string };

async function requireAdmin() {
  const session = await auth.api.getSession({ headers: await headers() }).catch(() => null);
  return session?.user.role === "ADMIN" ? session : null;
}

/**
 * Starts writing every missing task, or drafting every remaining lesson, for a course; with `changedOnly`, redrafting
 * the lessons whose text changed since their skills were drafted. With Claude Code as the model, the job is the
 * scheduled task's: it's asked to run now (`claudeCode` says whether it was, and the run's page).
 */
export async function startPracticeJob(
  courseId: string,
  kind: "WRITE_TASKS" | "DRAFT_LESSONS",
  model?: string,
  changedOnly = false,
): Promise<Result<{ job: PracticeJobView; claudeCode?: { fired: boolean; sessionUrl: string | null; reason: string | null } }>> {
  const session = await requireAdmin();
  if (!session) return { success: false, error: "Only admins can start practice jobs." };
  const inClaudeCode = model === CLAUDE_CODE_MODEL;
  if (inClaudeCode && !claudeCodeAvailable()) return { success: false, error: "Claude Code isn't set up: PRACTICE_AUTHORING_TOKEN is missing on the server." };
  const created = await createPracticeJob({ courseId, kind, userId: session.user.id, model: inClaudeCode ? undefined : model, changedOnly, runner: inClaudeCode ? "CLAUDE_CODE" : "WORKER" });
  if (!created.ok) return { success: false, error: created.error };
  let claudeCode: { fired: boolean; sessionUrl: string | null; reason: string | null } | undefined;
  if (inClaudeCode) {
    const course = await prisma.course.findUnique({ where: { id: courseId }, select: { slug: true } });
    const fired = await fireClaudeCode(`course=${course?.slug ?? ""} kind=${kind === "WRITE_TASKS" ? "tasks" : "drafts"}`);
    claudeCode = fired.fired ? { fired: true, sessionUrl: fired.sessionUrl, reason: null } : { fired: false, sessionUrl: null, reason: fired.reason };
  }
  const job = await jobView(courseId);
  return job ? { success: true, job, claudeCode } : { success: false, error: "The job couldn't be read back." };
}

/** Stops a job: the worker finishes the items in progress, then stops. */
export async function stopPracticeJobAction(jobId: string): Promise<Result> {
  if (!(await requireAdmin())) return { success: false, error: "Only admins can stop practice jobs." };
  await stopPracticeJob(jobId);
  return { success: true };
}

/** The course's latest job, for the page to show (polled while one is active). */
export async function getPracticeJob(courseId: string): Promise<PracticeJobView | null> {
  if (!(await requireAdmin())) return null;
  const job = await jobView(courseId);
  // The page's counts (tasks per stage, drafted lessons) follow the job's progress.
  if (job?.active) revalidatePath("/admin/practice");
  return job;
}

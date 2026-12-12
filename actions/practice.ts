"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AUTHORING_MODELS } from "@/lib/ai/gemini";
import { claudeCodeAvailable } from "@/lib/practice/claude-code";
import { addDiscoveryToCourse, courseDiscoveries, setDiscoveryStatus, type CourseDiscovery } from "@/lib/practice/discovery";
import { draftLesson, normaliseKey } from "@/lib/practice/draft";
import { publishGraph } from "@/lib/practice/graph";
import { aiEditTask, generateTask, saveTaskEdit, type TaskContent, type TaskForm } from "@/lib/practice/tasks";
import { recheckCodeFlags, type RecheckResult } from "@/lib/practice/recheck";
import { REQUEST_BUDGET_MS } from "@/lib/request-budget";
import { publishedGraph } from "@/lib/practice/published-graph";

// The practice skill graph's admin page (/admin/practice, docs/practice.md): draft each lesson's skills with a model,
// edit and approve them, then publish a version for learners.

type Result<T = object> = ({ success: true } & T) | { success: false; error: string };

async function requireAdmin() {
  const session = await auth.api.getSession({ headers: await headers() }).catch(() => null);
  return session?.user.role === "ADMIN" ? session : null;
}

const denied = { success: false as const, error: "Only admins can edit the practice graph." };
const refresh = () => revalidatePath("/admin/practice");

/** Everything the page shows: per course, its lessons in order with their skills and prerequisites, and its versions. */
export async function getPracticeGraph() {
  if (!(await requireAdmin())) throw new Error("Only admins can see the practice graph.");
  const courses = await prisma.course.findMany({
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      title: true,
      slug: true,
      status: true,
      practiceLanguage: true,
      // Not the graph itself: it's large, and publishedGraph keeps it in memory per version.
      skillGraphs: { orderBy: { version: "desc" }, take: 1, select: { version: true, skillCount: true, edgeCount: true, publishedAt: true } },
      modules: {
        orderBy: { position: "asc" },
        select: {
          id: true,
          position: true,
          title: true,
          lessons: {
            orderBy: { position: "asc" },
            select: {
              id: true,
              code: true,
              title: true,
              objectives: true,
              contentChangedAt: true,
              missingSince: true,
              practiceDraft: { select: { status: true, model: true, draftedAt: true, approvedAt: true } },
              practiceSkills: {
                orderBy: { position: "asc" },
                select: {
                  id: true,
                  key: true,
                  labelEs: true,
                  labelEn: true,
                  descriptionEs: true,
                  descriptionEn: true,
                  knowledge: true,
                  runnable: true,
                  criteriaHint: true,
                  requires: { orderBy: { createdAt: "asc" }, select: { id: true, strength: true, reason: true, from: { select: { id: true, key: true, labelEn: true } } } },
                  _count: { select: { requiredBy: true } },
                },
              },
            },
          },
        },
      },
    },
  });
  // Practice tasks: each published skill's stages, and how many proven tasks each stage has.
  const counts = await prisma.practiceTask.groupBy({ by: ["courseId", "skillKey", "stage"], where: { status: "PROVEN" }, _count: { _all: true } });
  // Missing prerequisites learners' diagnoses proposed that wait for the admin's decision.
  const discovered = await prisma.practiceDiscoveredEdge.groupBy({ by: ["courseId"], where: { status: "PROPOSED" }, _count: { _all: true } });
  const graphs = new Map(await Promise.all(courses.filter((course) => course.skillGraphs.length).map(async (course) => [course.id, (await publishedGraph(course.id))?.published.graph ?? null] as const)));
  return {
    models: AUTHORING_MODELS.map(({ model, label }) => ({ id: model, label })),
    // Bulk work can run in the Claude Code scheduled task once the authoring API has its token (docs/practice.md).
    claudeCode: claudeCodeAvailable(),
    courses: courses.map(({ skillGraphs, ...course }) => {
      const latest = skillGraphs[0] ?? null;
      const graph = graphs.get(course.id) ?? null;
      const stages: Record<string, string[]> = Object.fromEntries((graph?.skills ?? []).map((skill) => [skill.id, ladderOrder(Object.keys(skill.forms ?? {}))]));
      const tasks: Record<string, Record<string, number>> = {};
      for (const row of counts.filter((entry) => entry.courseId === course.id)) (tasks[row.skillKey] ??= {})[row.stage] = row._count._all;
      return {
        ...course,
        latest: latest && { version: latest.version, skillCount: latest.skillCount, edgeCount: latest.edgeCount, publishedAt: latest.publishedAt },
        stages,
        tasks,
        discovered: discovered.find((row) => row.courseId === course.id)?._count._all ?? 0,
      };
    }),
  };
}
export type PracticeGraphData = Awaited<ReturnType<typeof getPracticeGraph>>;

export async function draftLessonSkills(lessonId: string, model?: string): Promise<Result<{ skills: number; edges: number; dropped: string[]; model: string }>> {
  const session = await requireAdmin();
  if (!session) return denied;
  const result = await draftLesson(lessonId, session.user.id, model);
  if (!result.ok) return { success: false, error: result.error };
  refresh();
  return { success: true, skills: result.skills, edges: result.edges, dropped: result.dropped, model: result.model };
}

export async function setLessonApproval(lessonId: string, approved: boolean): Promise<Result> {
  const session = await requireAdmin();
  if (!session) return denied;
  const skills = await prisma.practiceSkill.count({ where: { lessonId } });
  if (approved && !skills) return { success: false, error: "Draft or add at least one skill before approving." };
  await prisma.practiceLessonDraft.upsert({
    where: { lessonId },
    create: { lessonId, status: approved ? "APPROVED" : "DRAFTED", approvedAt: approved ? new Date() : null, approvedById: approved ? session.user.id : null },
    update: { status: approved ? "APPROVED" : "DRAFTED", approvedAt: approved ? new Date() : null, approvedById: approved ? session.user.id : null },
  });
  refresh();
  return { success: true };
}

/** Approves every lesson of the course that waits for review and has skills; returns how many were approved. */
export async function approveAllLessons(courseId: string): Promise<Result<{ approved: number }>> {
  const session = await requireAdmin();
  if (!session) return denied;
  const { count } = await prisma.practiceLessonDraft.updateMany({
    where: { status: "DRAFTED", lesson: { module: { courseId }, practiceSkills: { some: {} } } },
    data: { status: "APPROVED", approvedAt: new Date(), approvedById: session.user.id },
  });
  refresh();
  return { success: true, approved: count };
}

/**
 * Turns code tasks off for every skill of a course that has them on: for a course that isn't about code,
 * whose skills then get questions and spoken explanations (lib/practice/graph.ts skillForms). Approvals stay as they
 * are; it reaches learners with the next published version.
 */
export async function turnOffCodeTasks(courseId: string): Promise<Result<{ changed: number }>> {
  if (!(await requireAdmin())) return denied;
  const { count } = await prisma.practiceSkill.updateMany({ where: { courseId, runnable: true }, data: { runnable: false } });
  refresh();
  return { success: true, changed: count };
}

/**
 * Re-checks, for the next batch of a course's skills, whether code tasks in the course's language can practise them
 * (lib/practice/recheck.ts), and saves the flags that change. The page calls it batch by batch.
 */
export async function recheckCourseCodeTasks(courseId: string, offset: number): Promise<Result<Extract<RecheckResult, { ok: true }>>> {
  const session = await requireAdmin();
  if (!session) return denied;
  const result = await recheckCodeFlags({ courseId, offset: Math.max(0, Math.floor(Number(offset) || 0)), userId: session.user.id, deadline: Date.now() + REQUEST_BUDGET_MS });
  if (!result.ok) return { success: false, error: result.error };
  if (result.changed.length) refresh();
  return { success: true, ...result };
}

const SkillSchema = z.object({
  key: z.string().min(1).max(80),
  labelEs: z.string().trim().min(1).max(120),
  labelEn: z.string().trim().min(1).max(120),
  descriptionEs: z.string().trim().min(1).max(400),
  descriptionEn: z.string().trim().min(1).max(400),
  knowledge: z.enum(["DECLARATIVE", "PROCEDURAL"]),
  runnable: z.boolean(),
  criteriaHint: z.string().trim().max(400).nullable(),
});
export type SkillInput = z.infer<typeof SkillSchema>;

export async function updateSkill(id: string, input: SkillInput): Promise<Result> {
  if (!(await requireAdmin())) return denied;
  const parsed = SkillSchema.safeParse(input);
  if (!parsed.success) return { success: false, error: parsed.error.issues[0]?.message ?? "Check the fields." };
  const key = normaliseKey(parsed.data.key);
  if (!key) return { success: false, error: "The key needs letters or digits." };
  const skill = await prisma.practiceSkill.findUnique({ where: { id }, select: { courseId: true } });
  if (!skill) return { success: false, error: "That skill no longer exists." };
  const clash = await prisma.practiceSkill.findFirst({ where: { courseId: skill.courseId, key, id: { not: id } }, select: { id: true } });
  if (clash) return { success: false, error: `Another skill already uses the key ${key}.` };
  await prisma.practiceSkill.update({ where: { id }, data: { ...parsed.data, key, criteriaHint: parsed.data.criteriaHint || null } });
  refresh();
  return { success: true };
}

export async function addSkill(lessonId: string): Promise<Result> {
  if (!(await requireAdmin())) return denied;
  const lesson = await prisma.lesson.findUnique({ where: { id: lessonId }, select: { code: true, module: { select: { courseId: true } }, _count: { select: { practiceSkills: true } } } });
  if (!lesson) return { success: false, error: "Lesson not found." };
  const base = normaliseKey(`new-skill-${lesson.code ?? "lesson"}`);
  let key = base;
  for (let n = 2; await prisma.practiceSkill.findFirst({ where: { courseId: lesson.module.courseId, key }, select: { id: true } }); n += 1) key = `${base}-${n}`;
  await prisma.practiceSkill.create({
    data: {
      courseId: lesson.module.courseId,
      lessonId,
      key,
      labelEs: "Nueva habilidad",
      labelEn: "New skill",
      descriptionEs: "Describe qué puede hacer quien la domina.",
      descriptionEn: "Describe what someone who has it can do.",
      knowledge: "PROCEDURAL",
      position: lesson._count.practiceSkills,
    },
  });
  await prisma.practiceLessonDraft.upsert({ where: { lessonId }, create: { lessonId }, update: {} });
  refresh();
  return { success: true };
}

export async function deleteSkill(id: string): Promise<Result> {
  if (!(await requireAdmin())) return denied;
  await prisma.practiceSkill.delete({ where: { id } }).catch(() => null);
  refresh();
  return { success: true };
}

/** Course order of a skill's lesson, to keep prerequisites pointing back: no cycles, nothing learned later. */
async function placeOf(skillId: string) {
  const skill = await prisma.practiceSkill.findUnique({
    where: { id: skillId },
    select: { courseId: true, position: true, lessonId: true, lesson: { select: { position: true, module: { select: { position: true } } } } },
  });
  return skill && { courseId: skill.courseId, lessonId: skill.lessonId, order: [skill.lesson.module.position, skill.lesson.position, skill.position] as const };
}

/** Adds, changes (strength) or removes (null) the prerequisite `fromId` → `toId`. */
export async function setPrerequisite(toId: string, fromId: string, strength: "HARD" | "SOFT" | null): Promise<Result> {
  if (!(await requireAdmin())) return denied;
  if (strength === null) {
    await prisma.practiceSkillEdge.deleteMany({ where: { fromId, toId } });
    refresh();
    return { success: true };
  }
  const [from, to] = await Promise.all([placeOf(fromId), placeOf(toId)]);
  if (!from || !to || from.courseId !== to.courseId || fromId === toId) return { success: false, error: "Those skills can't be linked." };
  const earlier = from.order[0] < to.order[0] || (from.order[0] === to.order[0] && (from.order[1] < to.order[1] || (from.order[1] === to.order[1] && from.order[2] < to.order[2])));
  if (!earlier) return { success: false, error: "A prerequisite must come earlier in the course than the skill it unlocks." };
  await prisma.practiceSkillEdge.upsert({ where: { fromId_toId: { fromId, toId } }, create: { fromId, toId, strength }, update: { strength } });
  refresh();
  return { success: true };
}

export async function publishPracticeGraph(courseId: string): Promise<Result<{ version: number; skills: number; edges: number; warnings: string[] }>> {
  const session = await requireAdmin();
  if (!session) return denied;
  const result = await publishGraph(courseId, session.user.id);
  if (!result.ok) return { success: false, error: [result.error, ...(result.issues ?? [])].join("\n") };
  refresh();
  return { success: true, version: result.version, skills: result.skills, edges: result.edges, warnings: result.warnings };
}

// lk-practice's two default ladders, in order: a stored graph doesn't keep the order of its stage names.
const LADDER = ["recognise", "recall", "produce", "apply", "example", "complete", "write", "transfer"];
function ladderOrder(stages: string[]): string[] {
  return [...stages].sort((a, b) => (LADDER.indexOf(a) === -1 ? 99 : LADDER.indexOf(a)) - (LADDER.indexOf(b) === -1 ? 99 : LADDER.indexOf(b)));
}

// --- Practice tasks (docs/practice.md, "Tasks") ----------------------------------------------------------------------

/** A skill's tasks, newest first, rejected ones included (with why), for the admin to read. */
export async function getSkillTasks(courseId: string, skillKey: string) {
  if (!(await requireAdmin())) throw new Error("Only admins can see practice tasks.");
  const tasks = await prisma.practiceTask.findMany({
    where: { courseId, skillKey, status: { not: "RETIRED" } },
    orderBy: { createdAt: "desc" },
    take: 60,
    select: { id: true, stage: true, form: true, difficulty: true, expectedSeconds: true, content: true, status: true, rejectReason: true, model: true, item: true, createdAt: true },
  });
  return tasks.map(({ content, item, ...task }) => ({
    ...task,
    content: content as unknown as TaskContent,
    proof: (item as { proof?: { kind: string; model?: string; wrongSolutionsFailed?: number } } | null)?.proof ?? null,
  }));
}
export type SkillTask = Awaited<ReturnType<typeof getSkillTasks>>[number];

/** Writes and proves one task for a skill's stage: one model call and its proof, inside one request. */
export async function writeSkillTask(courseId: string, skillKey: string, stage: string, form?: TaskForm): Promise<Result<{ form: string; model: string; note: string }>> {
  const session = await requireAdmin();
  if (!session) return denied;
  // Amplify stops a request at 28 s (lib/request-budget.ts): the writing and the proof end within the budget.
  const result = await generateTask({ courseId, skillKey, stage, form, userId: session.user.id, deadline: Date.now() + REQUEST_BUDGET_MS });
  refresh();
  if (!result.ok) return { success: false, error: result.error };
  return { success: true, form: result.form, model: result.model, note: result.note };
}

/** A model's rewrite of one task, following the admin's instruction, for the admin to review before saving. */
export async function aiEditPracticeTask(taskId: string, instruction: string, model: string): Promise<Result<{ task: TaskContent; model: string }>> {
  const session = await requireAdmin();
  if (!session) return denied;
  if (!instruction.trim()) return { success: false, error: "Say what to change." };
  const result = await aiEditTask({ taskId, instruction: instruction.slice(0, 4000), model, userId: session.user.id, deadline: Date.now() + REQUEST_BUDGET_MS });
  return result.ok ? { success: true, task: result.task, model: result.model } : { success: false, error: result.error };
}

/**
 * Saves an edited task: proven again like a new one; when it passes it replaces the old task, which is retired.
 * `editedWith` is the model that rewrote it, or null for an edit by hand.
 */
export async function savePracticeTaskEdit(taskId: string, task: TaskContent, editedWith: string | null): Promise<Result<{ taskId: string; note: string }>> {
  const session = await requireAdmin();
  if (!session) return denied;
  // Amplify stops a request at 28 s (lib/request-budget.ts): the proof ends within the budget.
  const result = await saveTaskEdit({ taskId, task, editedWith, userId: session.user.id, deadline: Date.now() + REQUEST_BUDGET_MS });
  refresh();
  if (!result.ok) return { success: false, error: result.error };
  return { success: true, taskId: result.taskId, note: result.note };
}

/** Takes a task out of the pool (it stays in the table, marked RETIRED). */
export async function retireTask(taskId: string): Promise<Result> {
  if (!(await requireAdmin())) return denied;
  await prisma.practiceTask.update({ where: { id: taskId }, data: { status: "RETIRED" } });
  refresh();
  return { success: true };
}

/** Missing prerequisites the learners' diagnoses proposed for a course, with how their probes went. */
export async function getPracticeDiscoveries(courseId: string): Promise<Result<{ discoveries: CourseDiscovery[] }>> {
  if (!(await requireAdmin())) return denied;
  return { success: true, discoveries: await courseDiscoveries(courseId) };
}

/** Adds a proposed prerequisite to the course's graph for everyone (it applies with the next published version). */
export async function addPracticeDiscovery(edgeId: string): Promise<Result> {
  if (!(await requireAdmin())) return denied;
  const result = await addDiscoveryToCourse(edgeId);
  if (!result.ok) return { success: false, error: result.error };
  refresh();
  return { success: true };
}

/** Dismisses a proposal so diagnoses don't propose it again, or brings it back. */
export async function setPracticeDiscoveryStatus(edgeId: string, status: "PROPOSED" | "DISMISSED"): Promise<Result> {
  if (!(await requireAdmin())) return denied;
  await setDiscoveryStatus(edgeId, status);
  return { success: true };
}

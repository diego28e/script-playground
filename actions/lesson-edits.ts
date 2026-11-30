"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { AUTHORING_MODELS, isAuthoringModel } from "@/lib/ai/gemini";
import { lessonPath } from "@/lib/lab";
import { approveLessonEdit, discardLessonEdit, proposeLessonEdit, REQUEST_MAX, undoLessonEdit, type EditChange } from "@/lib/lesson-edits";

// Editing a lesson with a model, for admins (docs/lesson-edits.md, /admin/lessons/<id>): ask for a change, review the
// proposal, approve or discard it, undo an approved one.

type Result<T = object> = ({ success: true } & T) | { success: false; error: string };

async function requireAdmin() {
  const session = await auth.api.getSession({ headers: await headers() }).catch(() => null);
  return session?.user.role === "ADMIN" ? session : null;
}
const denied = { success: false as const, error: "Only admins can edit lessons." };

/** The lesson's page and this editor show the new text at once. */
async function refresh(lessonId: string) {
  const lesson = await prisma.lesson.findUnique({ where: { id: lessonId }, select: { slug: true, module: { select: { slug: true, course: { select: { slug: true } } } } } });
  if (lesson) revalidatePath(lessonPath(lesson.module.course.slug, lesson.module.slug, lesson.slug));
  revalidatePath(`/admin/lessons/${lessonId}`);
}

export type LessonEditRow = {
  id: string;
  request: string;
  summary: string | null;
  changes: EditChange[];
  model: string | null;
  status: "PROPOSED" | "APPROVED" | "DISCARDED" | "UNDONE";
  createdAt: string;
  decidedAt: string | null;
  /** A proposal made from text the lesson no longer has: it can't be approved. */
  stale: boolean;
  /** An approved edit whose text the lesson still has: it can be undone. */
  inEffect: boolean;
};

/** The lesson, as the editor shows it, with its edits newest first. Null when there's no such lesson. */
export async function getLessonForEditing(lessonId: string) {
  if (!(await requireAdmin())) throw new Error("Only admins can edit lessons.");
  const lesson = await prisma.lesson.findUnique({
    where: { id: lessonId },
    select: {
      id: true, code: true, title: true, slug: true, kind: true, body: true, sourcePath: true,
      module: { select: { slug: true, course: { select: { slug: true, title: true, sourceRepoUrl: true } } } },
      edits: { orderBy: { createdAt: "desc" }, take: 50 },
    },
  });
  if (!lesson) return null;
  const body = (lesson.body ?? "").replace(/\r/g, "");
  const edits: LessonEditRow[] = lesson.edits.map((edit) => ({
    id: edit.id,
    request: edit.request,
    summary: edit.summary,
    changes: (Array.isArray(edit.changes) ? edit.changes : []) as unknown as EditChange[],
    model: edit.model,
    status: edit.status,
    createdAt: edit.createdAt.toISOString(),
    decidedAt: edit.decidedAt?.toISOString() ?? null,
    stale: edit.status === "PROPOSED" && edit.before.replace(/\r/g, "") !== body,
    inEffect: edit.status === "APPROVED" && edit.after.replace(/\r/g, "") === body,
  }));
  return {
    lesson: {
      id: lesson.id,
      code: lesson.code,
      title: lesson.title,
      body: lesson.body,
      sourcePath: lesson.sourcePath,
      course: lesson.module.course.title,
      sourceRepoUrl: lesson.module.course.sourceRepoUrl,
      href: lessonPath(lesson.module.course.slug, lesson.module.slug, lesson.slug),
    },
    edits,
    models: AUTHORING_MODELS.map(({ model, label }) => ({ id: model, label })),
    requestMax: REQUEST_MAX,
  };
}

export async function proposeEdit(lessonId: string, request: string, model?: string): Promise<Result<{ editId: string | null; summary: string; changes: number; model: string }>> {
  const session = await requireAdmin();
  if (!session) return denied;
  const result = await proposeLessonEdit({ lessonId, request, userId: session.user.id, model: isAuthoringModel(model) ? model : undefined });
  if (!result.ok) return { success: false, error: result.error };
  await refresh(lessonId);
  return { success: true, editId: result.editId, summary: result.summary, changes: result.changes, model: result.model };
}

export async function approveEdit(editId: string): Promise<Result> {
  if (!(await requireAdmin())) return denied;
  const result = await approveLessonEdit(editId);
  if (!result.ok) return { success: false, error: result.error };
  await refresh(result.lessonId);
  return { success: true };
}

export async function discardEdit(editId: string): Promise<Result> {
  if (!(await requireAdmin())) return denied;
  const result = await discardLessonEdit(editId);
  if (!result.ok) return { success: false, error: result.error };
  await refresh(result.lessonId);
  return { success: true };
}

export async function undoEdit(editId: string): Promise<Result> {
  if (!(await requireAdmin())) return denied;
  const result = await undoLessonEdit(editId);
  if (!result.ok) return { success: false, error: result.error };
  await refresh(result.lessonId);
  return { success: true };
}

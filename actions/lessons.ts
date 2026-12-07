"use server";

import { revalidatePath } from "next/cache";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { courseVisibleTo } from "@/lib/course-access";
import { currentViewer } from "@/lib/viewer";
import { readVideoStates, VideoStateSchema, VIDEO_STATE_MAX_BYTES, type VideoState } from "@/lib/video-state";

export type LessonStatus = "IN_PROGRESS" | "COMPLETED";
export type { VideoState };

/** The signed-in learner, if enrolled in the course that holds the lesson. Progress is only kept for them. */
async function enrolledLearner(lessonId: string) {
  const viewer = await currentViewer();
  if (!viewer) return { error: "Sign in to track your progress" } as const;
  // Enrolled in the course that holds the lesson, and still allowed to see it (being taken off a private course's list
  // ends it): one query, as it runs on every lesson opened.
  const enrollment = await prisma.enrollment.findFirst({
    where: { userId: viewer.id, course: { AND: [courseVisibleTo(viewer), { modules: { some: { lessons: { some: { id: lessonId } } } } }] } },
    select: { course: { select: { slug: true } } },
  });
  if (!enrollment) return { error: "Enroll in the course to track your progress" } as const;
  return { userId: viewer.id, courseSlug: enrollment.course.slug } as const;
}

/** Opening a lesson starts it (once) and always updates when it was last viewed. A completed lesson stays completed. */
export async function recordLessonOpened(lessonId: string) {
  try {
    const learner = await enrolledLearner(lessonId);
    if ("error" in learner) return { success: false, error: learner.error };
    const status = await prisma.lessonProgress.upsert({
      where: { userId_lessonId: { userId: learner.userId, lessonId } },
      create: { userId: learner.userId, lessonId },
      update: { lastViewedAt: new Date() },
      select: { status: true },
    });
    return { success: true, status: status.status as LessonStatus };
  } catch (error) {
    console.error("Failed to record lesson opened:", error);
    return { success: false, error: "Failed to save your progress" };
  }
}

/** Marks a lesson complete, or back to in progress. */
export async function setLessonCompleted(lessonId: string, completed: boolean) {
  try {
    const learner = await enrolledLearner(lessonId);
    if ("error" in learner) return { success: false, error: learner.error };
    const data = completed
      ? { status: "COMPLETED" as const, completedAt: new Date(), lastViewedAt: new Date() }
      : { status: "IN_PROGRESS" as const, completedAt: null, lastViewedAt: new Date() };
    await prisma.lessonProgress.upsert({
      where: { userId_lessonId: { userId: learner.userId, lessonId } },
      create: { userId: learner.userId, lessonId, ...data },
      update: data,
    });
    revalidatePath("/courses");
    revalidatePath(`/courses/${learner.courseSlug}`, "layout");
    return { success: true };
  } catch (error) {
    console.error("Failed to set lesson completion:", error);
    return { success: false, error: "Failed to save your progress" };
  }
}

/**
 * Saves the learner's whole state for one of the lesson's videos (the player sends all of it, so the latest save is
 * always complete); the other videos' states are kept as they are.
 */
export async function saveVideoState(lessonId: string, videoId: string, state: VideoState) {
  try {
    const parsed = VideoStateSchema.safeParse(state);
    if (!parsed.success || JSON.stringify(parsed.data).length > VIDEO_STATE_MAX_BYTES) {
      return { success: false, error: "Invalid video state" };
    }
    const learner = await enrolledLearner(lessonId);
    if ("error" in learner) return { success: false, error: learner.error };
    const video = await prisma.lessonVideoPart.findFirst({ where: { id: videoId, lessonId }, select: { id: true } });
    if (!video) return { success: false, error: "That video isn't on this lesson" };
    const row = await prisma.lessonProgress.findUnique({ where: { userId_lessonId: { userId: learner.userId, lessonId } }, select: { videoState: true } });
    // Parsed from JSON-safe input, so it is JSON; zod's `unknown` answers just can't say so to Prisma's types.
    const videoState = { ...readVideoStates(row?.videoState), [videoId]: parsed.data } as unknown as Prisma.InputJsonObject;
    await prisma.lessonProgress.upsert({
      where: { userId_lessonId: { userId: learner.userId, lessonId } },
      create: { userId: learner.userId, lessonId, videoState },
      update: { videoState, lastViewedAt: new Date() },
    });
    return { success: true };
  } catch (error) {
    console.error("Failed to save video state:", error);
    return { success: false, error: "Failed to save your progress" };
  }
}

import { cache } from "react";
import { prisma } from "@/lib/prisma";
import { courseVisibleTo, sourceForLearners } from "@/lib/course-access";
import { currentViewer } from "@/lib/viewer";
import { storedVideoTitle } from "@/lib/lesson-video";
import { pythonInLesson } from "@/lib/compass/lesson";
import { readVideoStates, type VideoState } from "@/lib/video-state";
import type { LessonStatus } from "@/actions/lessons";

// The lesson page's data (app/(main)/courses/[slug]/[module]/[lesson]): server only, never an action a browser can
// call. Cached for the request (React's cache), so the page, its metadata and the board page share one read.

/**
 * Everything the lesson workspace shows: the course outline (every module and lesson, with the learner's
 * progress), the open lesson in full, and its neighbours in course order.
 * `data: null` means no such published course, module or lesson for this person (a private course is only there for
 * the people on its list, lib/course-access.ts). Who is asking is read from the session, never taken as an argument.
 */
export const getLessonWorkspace = cache(async (courseSlug: string, moduleSlug: string, lessonSlug: string) => {
  // Read before the try, so a catch below can't swallow Next's own per-request signal (actions/courses.ts).
  const viewer = await currentViewer();
  const userId = viewer?.id;
  try {
    const course = await prisma.course.findFirst({
      where: { slug: courseSlug, status: "PUBLISHED", ...courseVisibleTo(viewer) },
      select: {
        id: true,
        slug: true,
        title: true,
        language: true,
        visibility: true,
        sourceRepoUrl: true,
        sourceRef: true,
        foldSolutions: true,
        // The practice scratchbook beside a lesson with code (lib/lesson-scratchbook.ts).
        practiceScratchbook: true,
        practiceLanguage: true,
        modules: {
          orderBy: { position: "asc" },
          select: {
            id: true,
            slug: true,
            position: true,
            title: true,
            part: true,
            lessons: {
              orderBy: { position: "asc" },
              select: { id: true, slug: true, code: true, title: true, kind: true, estimatedTime: true, sourcePath: true },
            },
          },
        },
      },
    });
    const courseModule = course?.modules.find((item) => item.slug === moduleSlug);
    const outlineLesson = courseModule?.lessons.find((item) => item.slug === lessonSlug);
    if (!course || !courseModule || !outlineLesson) return { success: true as const, data: null };

    // Everything that needs only the outline, at once: the lesson, the learner's enrollment and progress, and the
    // Python its notebook uses (one round trip to the database instead of four in a row).
    const [lesson, enrollment, rows, python] = await Promise.all([
      prisma.lesson.findUniqueOrThrow({
        where: { id: outlineLesson.id },
        select: {
          id: true,
          slug: true,
          code: true,
          title: true,
          kind: true,
          estimatedTime: true,
          prerequisites: true,
          objectives: true,
          sourcePath: true,
          body: true,
          videos: { orderBy: { position: "asc" }, select: { id: true, skillKey: true, titleEs: true, titleEn: true, video: true, durationSeconds: true } },
          // The lesson told by a teacher (docs/lesson-audio.md), once voiced.
          audio: { select: { audioPath: true, audioSeconds: true, audioScript: true, revision: true, timings: true } },
        },
      }),
      userId ? prisma.enrollment.findUnique({ where: { userId_courseId: { userId, courseId: course.id } }, select: { userId: true } }) : null,
      userId
        ? prisma.lessonProgress.findMany({ where: { userId, lesson: { module: { courseId: course.id } } }, select: { lessonId: true, status: true, videoState: true } })
        : [],
      // The Python its notebook uses (docs/compass.md, "Python in this lesson").
      pythonInLesson(outlineLesson.sourcePath).catch(() => null),
    ]);
    // A skill video's title is its skill's label unless it has one of its own.
    const skillKeys = lesson.videos.map((video) => video.skillKey).filter((key): key is string => Boolean(key));
    const skills = skillKeys.length
      ? await prisma.practiceSkill.findMany({ where: { courseId: course.id, key: { in: skillKeys } }, select: { key: true, labelEs: true, labelEn: true } })
      : [];
    // A video with neither (one from before videos were tied to skills) uses the title it carries itself.
    const videoTitles = Object.fromEntries(
      lesson.videos.map((video) => {
        const skill = skills.find((entry) => entry.key === video.skillKey);
        const own = storedVideoTitle(video.video);
        return [video.id, { es: video.titleEs ?? skill?.labelEs ?? own, en: video.titleEn ?? skill?.labelEn ?? own }];
      }),
    );

    // Course order, across modules, for previous / next.
    const sequence = course.modules.flatMap((item) => item.lessons.map((entry) => ({ moduleSlug: item.slug, ...entry })));
    const index = sequence.findIndex((entry) => entry.id === lesson.id);
    const previous = index > 0 ? sequence[index - 1] : null;
    const next = index < sequence.length - 1 ? sequence[index + 1] : null;

    const enrolled = Boolean(enrollment);
    const progress: Record<string, LessonStatus> = {};
    // The learner's state for each of the lesson's videos, by video id.
    let videoStates: Record<string, VideoState> = {};
    for (const row of rows) {
      progress[row.lessonId] = row.status;
      if (row.lessonId === lesson.id && lesson.videos.length) videoStates = readVideoStates(row.videoState);
    }

    return {
      success: true as const,
      data: {
        // A private course's pages never link to its repository (docs/private-courses.md).
        course: { ...course, ...sourceForLearners(course) },
        module: { slug: courseModule.slug, position: courseModule.position, title: courseModule.title },
        lesson,
        position: { index: index + 1, total: sequence.length },
        previous: previous && { moduleSlug: previous.moduleSlug, slug: previous.slug, code: previous.code, title: previous.title },
        next: next && { moduleSlug: next.moduleSlug, slug: next.slug, code: next.code, title: next.title },
        enrolled,
        progress,
        videoTitles,
        videoStates,
        python,
      },
    };
  } catch (error) {
    console.error("Failed to fetch lesson:", error);
    return { success: false as const, error: "Failed to fetch lesson" };
  }
});

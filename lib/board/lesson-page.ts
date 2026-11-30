import { prisma } from "@/lib/prisma";
import { lessonSource } from "@/lib/lesson-text";
import { splitAtSolutions } from "@/lib/lesson-sections";

// The lesson as the learner reads it, for the whiteboard's lesson panel (docs/whiteboard-contract.md §5): the whole
// text, not the teacher's cut, so they can read the requirements and the code while the teacher explains. Asked by
// Didactra's server with the session's service token, like the context; an ended board's lesson too, for its replay.

/** The most of a lesson's text the panel gets: more than any lesson has (the longest reading is about 70,000). */
const PAGE_CHARS = 200_000;

export type BoardLessonPage = {
  code: string | null;
  title: string;
  course: string;
  /** The lesson's Markdown, without its own top heading (the panel shows the title), up to its solutions when folded. */
  markdown: string | null;
  /** In a course that folds solutions (Admin → Courses): the ## Solutions part, for the panel to show on request. */
  solutions: { heading: string; markdown: string } | null;
  /** What the lesson teaches, for a lesson with no text (a video). */
  objectives: string[];
};

export async function boardLessonPage(sid: string): Promise<BoardLessonPage | null> {
  const session = await prisma.boardSession.findUnique({
    where: { id: sid },
    select: {
      course: { select: { title: true, sourceRepoUrl: true, sourceRef: true, foldSolutions: true } },
      lesson: { select: { code: true, title: true, objectives: true, body: true, sourcePath: true } },
    },
  });
  if (!session) return null;
  const text = await lessonSource(session.course, session.lesson).catch(() => null);
  // The page shows the title already: the guide's own top heading goes, as on the lesson page.
  const body = text?.replace(/^\s*# [^\n]*\n/, "").slice(0, PAGE_CHARS) ?? null;
  const split = body && session.course.foldSolutions ? splitAtSolutions(body) : null;
  return {
    code: session.lesson.code,
    title: session.lesson.title,
    course: session.course.title,
    markdown: split ? split.before : body,
    solutions: split ? { heading: split.heading, markdown: split.solutions } : null,
    objectives: session.lesson.objectives,
  };
}

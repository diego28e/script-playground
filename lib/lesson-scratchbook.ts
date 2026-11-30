import { isChallengeLesson } from "@/lib/lesson-sections";
import { practiceLanguage, type PracticeLanguage } from "@/lib/practice/language";

// The practice scratchbook on a lesson's page (docs/practice.md, "Scratchbook"): the same editor, in the course's code
// language, beside a lesson that has code in that language or is an interview challenge, so the learner can try the
// lesson's code or work the challenge while they read. Only where the course has the scratchbook on (Admin → Courses)
// and for a signed-in learner, since a run needs one.

/** The fences a lesson's code blocks use for each language. */
const FENCES: Record<PracticeLanguage, RegExp> = {
  python: /^\s*(```|~~~)\s*(python|py)\b/im,
  typescript: /^\s*(```|~~~)\s*(typescript|ts|tsx)\b/im,
};

/** The scratchbook's language for this lesson, or null when the lesson doesn't get one. */
export function lessonScratchbook(
  course: { practiceScratchbook: boolean; practiceLanguage: string },
  body: string | null | undefined,
  signedIn: boolean,
): PracticeLanguage | null {
  if (!signedIn || !course.practiceScratchbook || !body) return null;
  const language = practiceLanguage(course.practiceLanguage);
  return isChallengeLesson(body) || FENCES[language].test(body) ? language : null;
}

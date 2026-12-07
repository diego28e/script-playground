// "A board just ended" (docs/whiteboard.md, "Ending a lesson"): when the learner ends a lesson on the board, Didactra
// tells the board page at once ({ source: "didactra", type: "ended" }), but the platform gets the lesson's summary by the
// events only about half a minute later (Didactra waits for the voice job to close, then writes it). The board page
// keeps a note in this tab; the lesson page reads it and waits for the summary, so the skill shows as done when it is.

const KEY = "academia.board-ended";
/** How long the lesson page waits for a summary after the learner ended the lesson. */
export const ENDED_WAIT_MS = 3 * 60_000;

export type EndedNote = { lessonId: string; skillKey: string | null; at: number };

export function noteEnded(note: EndedNote): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(note));
  } catch {
    // No storage (a private window): the lesson page shows the state as it loads, as before.
  }
}

/** The note for this lesson, while it's fresh. */
export function readEnded(lessonId: string): EndedNote | null {
  try {
    const note = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as EndedNote | null;
    return note && note.lessonId === lessonId && Date.now() - note.at < ENDED_WAIT_MS ? note : null;
  } catch {
    return null;
  }
}

export function clearEnded(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Nothing to clear.
  }
}

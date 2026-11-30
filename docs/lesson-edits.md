# Lesson edits with AI

An admin changes a lesson's wording or explanation by asking a model, reviews the change, and approves or discards
it. Nothing reaches learners until it is approved, and an approved edit can be undone.

- **Where:** on a lesson's page, an admin sees **Edit with AI** (`/admin/lessons/<lessonId>`). Only a lesson with a
  written guide (a READING lesson, its Markdown in `Lesson.body`) can be edited; a notebook or a video has no text here.
- **Code:** `lib/lesson-edits.ts` (proposing, applying, approving, undoing), `actions/lesson-edits.ts` (admin-only),
  `components/admin/lesson-editor.tsx`, the table `lesson_edit` (migration `20261130180000_lesson_edits`).

## How it works

1. **Ask.** The admin writes what to change ("say what a promise pool is before the code, in one sentence") and may
   pick the model (the authoring chain: Claude Opus first).
2. **Propose.** The model reads the whole lesson and answers with exact replacements, `{find, replace}`, never a new
   lesson. Each `find` must be in the lesson word for word, exactly once; a change that isn't, or appears twice, is
   refused rather than applied in the wrong place, and the model is asked once more with the reason when there is
   time. So nothing the admin didn't ask about can change. A request the model can't or needn't do comes back with
   its reason and no proposal.
3. **Review.** The proposal shows each change word by word: what goes struck through in red, what comes in green,
   with the model's summary. The lesson is untouched.
4. **Approve or discard.**
   - Approving writes the new text, if the lesson still reads as the proposal started from (another edit or an import
     in between makes it stale: discard it and ask again).
   - With the text, the lesson's objectives, levels, title and code are read again from it, as the import would, and
     its fingerprint changes, so practice skills drafted from the old text show as possibly outdated (docs/practice.md,
     "When a lesson changes").
   - Discarding keeps the request in the history and changes nothing.
5. **Undo.** An approved edit whose text the lesson still has can be undone: the lesson goes back to its text from
   before it. With several edits, undo the newest first.

Each edit keeps the request, the model, its summary and changes, and the whole text before and after it.

## Edits and the course's repository

A course's text comes from its repository (`pnpm course:import`). An approved edit stays until the repository changes
that lesson:

| The lesson's file in the repository | What an import does |
|---|---|
| reads as it did before the edit | keeps the edited text, and says so ("kept the edits an admin approved") |
| has the edit (someone copied it in) | nothing to do: the text is the same |
| changed otherwise | the repository's text wins, and the import says the edit was replaced |

To carry an edit into the repository, **Download the lesson file** on the editor saves the lesson's current text under
its file name (`sourcePath`); put it in place in the course's folder and commit it there.

Not changed by an edit: the lesson's recorded audio and videos (made from the old text; make them again in Admin →
Audio or Videos if the change matters to them) and the practice skills (redraft them in Admin → Practice if needed).

## Checking it

`pnpm lesson-edit:check` (`scripts/lesson-edit-check.ts`), with no database and no model: how replacements are applied
and refused, the word diff, what the lesson's row says after an edit, and the lesson scratchbook's rule.

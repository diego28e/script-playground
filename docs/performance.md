# Performance: the lesson page (2026-12-07)

**The report:** moving from one lesson to another took 3 to 4 seconds, signed in.

## What it was (Fact)

- **Measured live, signed out:** a lesson page took 1.6 to 1.75 s to its first byte, the course list 0.5 s.
- **Nearly all of it was round trips to the database, one after another.** Each costs the network's delay to Supabase, so
  their number in a row is what counts, not their size:
  - the lesson was read **twice** per visit (the page and its tab title each ran `getLessonWorkspace`);
  - every query with nested relations was **one SQL statement per level** (the course outline: 3; the lesson with its
    videos and audio: 3), measured on the local database with Prisma's query log;
  - the learner's enrollment and progress, the "Python in this lesson" chips, the recordings' stops and the whiteboard
    panel each waited for the one before; the panel's two skill queries too;
  - the signed-in session was read from the database on every page and every action (better-auth's default);
  - "lesson opened" (on every visit) made two queries where one does.
- A lesson page is dynamic, so a link to it prefetched nothing.

## What changed

| Change | Where | Saves |
|---|---|---|
| The lesson is read once per request, shared by the page, its title and the board page (React's `cache`). Moved out of `actions/` into `lib/`: it was callable from a browser as a server action, which it never needed. | `lib/lesson-workspace.ts` | half the page's queries |
| What needs only the outline runs together: the lesson, enrollment, progress, the Python chips. The page's stops, whiteboard panel and cookies run together. The panel's draft and skills run together. | `lib/lesson-workspace.ts`, the lesson `page.tsx`, `lib/board/offer.ts` | 4 to 6 round trips in a row |
| Nested relations in one statement with joins (`relationJoins`, Prisma's preview feature, all queries of the app). | `prisma/schema.prisma` | 2 round trips per nested query, everywhere |
| The session in a signed cookie for 5 minutes (`session.cookieCache`). | `lib/auth.ts` | 1 round trip per page and per action |
| "Lesson opened": the enrollment and the lesson in one query. | `actions/lessons.ts` | 1 round trip per visit |
| A lesson starts loading when the learner points at or focuses its link (outline, rail, previous / next). | `components/courses/intent-link.tsx` | most of what's left, before the click |

**The tradeoff of the session cookie:** a role an admin changes, or a session revoked elsewhere, applies within 5
minutes, not at once. A sign-out is at once (the cookie is cleared). Checked locally: with the session's row deleted, the
server and the browser still knew the admin, so the lookup was skipped.

**Joins are a preview feature:** checked on the local database that every one of its 290 lessons with videos and audio,
and a course outline, read exactly the same with joins as without (`relationLoadStrategy: "query"`), in 1 statement
instead of 3.

## Measured (Fact)

A production build on this PC against the local database behind a proxy that adds 30 ms each way (about 80 ms a round
trip, close to what the live site's numbers suggest), signed out, the median of five loads:

| Lesson | Before | After |
|---|---|---|
| Create the course environment | 545 ms | 308 ms |
| Verify your environment | 652 ms | 278 ms |
| What an AI engineer actually does | 673 ms | 291 ms |

Signed in, the page did more in a row before (the session, enrollment and progress after the lesson, the whiteboard
panel), so it gains more; not measured signed in. The before build used webpack, the after one Turbopack: the time is the
database's, not the bundler's.

## Not done, and why

- **Where the app and the database are.** Every round trip pays the distance between Amplify's region and Supabase's
  (us-west-2). The live numbers suggest 70 to 80 ms each, which is a different region. If Amplify isn't in us-west-2, moving
  one next to the other divides what's left by several. Pending verification against the Amplify console (App settings →
  General shows the region).
- **Caching course content across requests** (`unstable_cache`, or Cache Components' `"use cache"`): the outline and a
  lesson's text are the same for everyone and change only on an import or an edit. Not done yet: on Amplify the cache is
  per server instance, so an edit would need a tag revalidated on every instance, and every way a lesson changes (import,
  Edit with AI, audio, videos, stops) would have to revalidate it. Worth doing once the region is settled, with tests for
  each of those paths.
- **Didactra's half a minute before `ended`** (docs/whiteboard.md, "Ending a lesson"): the lesson page now waits for it,
  but the summary could be sent before the voice job closes. A change on Didactra's side.

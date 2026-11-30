# Marketplace roadmap

What it would take for other teachers to publish their own courses on the platform, and later to sell them: what the
platform already has that carries over, what stops a second teacher today, and an order to build it in.

**Status:** a plan. Nothing in it is built. Written 2026-11-24, against the code as it is on that date.

## Where the platform stands

Today one author writes every course, and one admin (the same person) imports, checks and publishes it.

| Part | How it works today | Where |
|---|---|---|
| Course format | A folder: `README.md` (title, tagline), `modules/NN-slug/README.md` (title, part, goals, time), lessons as Markdown readings, Jupyter notebooks, `.video.json` sidecars and `project/` notebooks | `scripts/import-course.ts` |
| Import | `pnpm course:import --repo <folder>`, run on the author's PC with the database connection in its environment. Course, modules and lessons are matched by slug and updated in place; nothing is deleted; a lesson whose text changed is marked; a lesson that left the folder is marked and kept with its progress | `scripts/import-course.ts` |
| Lesson text | A reading's whole Markdown is stored in the database. A notebook stores only its path and the commit: its text is fetched from `raw.githubusercontent.com` when the AI needs it | `lib/lesson-text.ts` |
| Rendering | React Markdown with GitHub-flavoured Markdown and Mermaid diagrams; no raw HTML | `components/courses/lesson-markdown.tsx` |
| Who sees a course | Draft or published; public, or private with an access list by email | `lib/course-access.ts`, `docs/private-courses.md` |
| Roles | `USER` and `ADMIN`. A course has no owner: every admin page and admin action checks for `ADMIN` | `prisma/schema.prisma` (`enum Role`) |
| Learning layer | Practice skills drafted by AI from the lesson text, code tasks proven and graded in a sandbox, spaced repetition, the Compass, lesson audio, the lesson tutor and the practice coach | `docs/practice.md`, `docs/compass.md`, `docs/lesson-audio.md`, `docs/lesson-tutor.md` |
| Code languages | Python and TypeScript, each with its own sandbox, grading harness, Compass detector and docs index | `lib/practice/language.ts`, `lib/compass/languages.ts`, `infra/lab/grader/` |
| Lab | One JupyterHub on the Oracle server. The student image is the LangChain course's kernel; a student's first start clones that one course repository; one server at a time (`LAB_MAX_ACTIVE_SERVERS=1`) | `infra/lab/README.md`, `infra/lab/start-lab.sh` |
| Costs | A ledger of every ElevenLabs and Deepgram call, with its course, lesson and user. Language-model calls are not in it | `docs/voice-spend.md` (`ProviderCharge`) |
| Money | Nothing: no prices, payments, payouts or refunds | |

## What carries over

- **The course format.** A course as a folder of plain files is a good "course package": it can be versioned, reviewed,
  diffed and imported again without losing anyone's progress. Teachers who use Git can keep using it; an editor in the
  app can write the same package for those who don't.
- **The data model.** Course → module → lesson, slugs, fingerprints that find changed lessons, and lessons kept when they
  disappear. None of it assumes a single author.
- **The learning layer, the platform's difference.** Skills, tasks, Compass cards and audio are made from the lesson text
  by the platform, per course. A teacher writes lessons; the structured follow-up comes with them, without the teacher
  writing it by hand.
- **Access per course.** Private courses with a list are already how an invited audience works.
- **Safe rendering.** Markdown without raw HTML is the right rule for content the platform didn't write.

## What stops a second teacher today

1. **Only the operator can upload.** Importing needs the production database's connection on a PC. A teacher needs an
   upload in the app (a zip, or a connected Git repository) that runs the same parser on the server.
2. **No teachers in the model.** There is no instructor role and no course owner, so "this teacher may edit this course
   and nothing else" can't be said. The 22 places that check for `ADMIN` would each need to ask "admin, or this course's
   owner?" for course-level work.
3. **A strict format with few errors.** The importer reads headers with regular expressions. It lists lessons without
   a time or objectives, but most mistakes fall back quietly: a lesson heading without `NN.MM · ` becomes the whole
   title, a module README without `**Goals:**` has no goals, a misnamed file isn't a lesson. The author knows the
   rules; a stranger needs errors that say what is wrong and where, before anything is saved.
4. **Notebooks depend on a public GitHub repository.** Their text is fetched from GitHub, and the lab clones the course
   repository. A teacher's course must not need a public repository.
5. **The lab serves one course.** One image with one course's dependencies, one repository cloned, one server at a time.
   Many courses need a lab (and image) per course, and other people's code running there needs the same isolation the
   grader has.
6. **Each code language is engineering.** A new language is a sandbox image, a harness, a detector and a docs index. A
   marketplace can only offer graded code practice in the languages built so far; other courses can still have practice
   without code tasks, as the SRE course does.
7. **The AI costs are the platform's.** Drafting, audio, tutors and the coach run on the platform's keys for every course.
   Without a cost per course or per teacher there is no way to price it or to stop one course from spending everything.
8. **Nothing for business.** No prices, payments, payouts, refunds, reviews, ratings, teacher analytics or terms for
   who owns what.

## Stages

Each stage is useful on its own, so the platform can stop after any of them.

### Stage 1: invited teachers can publish

The platform as a place where teachers you invite publish their courses, free or private, with your learning layer.

- **Instructor role and course owners.** A `TEACHER` role (or a per-course owner table, so one person can be both learner
  and teacher), and course-level admin work allowed to the course's owners as well as admins.
- **Upload in the app.** A teacher uploads a zip or connects a Git repository; the server runs the importer's parser and
  shows what the dry run prints today (modules, lessons, kinds, times, what changed, what left) as a preview; the teacher
  confirms. The parser in `scripts/import-course.ts` moves into `lib/` so the script and the upload share it.
- **Notebooks stored, not fetched.** Store a notebook's text at import, like a reading's, so nothing needs GitHub.
- **A validator with real errors.** Every rule the importer relies on becomes a check with a message and a line number;
  an upload that fails shows them all and saves nothing.
- **A template repository** that passes the validator, with one lesson of each kind.
- **Review before public.** A course a teacher publishes is private (their list) until an admin approves it for the
  catalog.

Done when an invited teacher, with no database access and no help, uploads a course, fixes what the validator reports,
shares it with a list of learners, and those learners get practice skills drafted from it.

### Stage 2: the learning layer for every course, with its costs

- **Cost per course.** Language-model calls join the spend ledger next to the voice providers, and each course gets a
  monthly budget that the drafting, audio and coaching jobs respect.
- **The teacher's view of the learning layer.** Admin → Practice and lesson audio, limited to their own courses: see the
  drafted skills, redraft changed lessons, approve before learners see them.
- **Teacher analytics.** Enrolments, lesson completion, where learners struggle (the practice engine already knows which
  skills fail).
- **Languages as a product choice.** The upload says which code languages get graded tasks; a course in another language
  gets practice without code tasks.

Done when a teacher's course costs a known amount per month and can't exceed its budget, and the teacher can see and
steer their course's practice.

### Stage 3: the marketplace

- **Payments and payouts.** Prices per course, checkout, and payouts to teachers through a marketplace payments provider
  (one that handles connected accounts, tax forms and refunds), never with the platform holding teachers' money by hand.
- **Catalog quality.** Reviews and ratings, search, categories, and refunds.
- **Terms.** Who owns uploaded content, what the platform may generate from it (skills, audio), takedowns.
- **Labs per course.** A lab image per course (or per stack), built from the course's own dependency list, with limits per
  student; only for courses that need notebooks.

Done when a learner can find, buy and take a teacher's course, and the teacher is paid without anyone doing it by hand.

## Decisions to make before Stage 1

| Decision | Options | Why it matters |
|---|---|---|
| Who are the first teachers? | Invited only, or open sign-up | Invited only skips moderation and payments for a long time |
| How do teachers write courses? | Git repository, zip upload, editor in the app | Git and zip reuse the importer as it is; an editor is a product of its own |
| Do teachers' courses get notebooks? | Readings and videos only at first, or notebooks too | Notebooks bring the lab: images, isolation and cost per course |
| Who pays for the AI? | The platform, the teacher, or built into the course price | Decides whether Stage 2's budgets are a limit or a bill |
| Which code languages are offered? | Python and TypeScript only, or more | Each new one is a sandbox, a harness, a detector and a docs index |
| Which content languages? | English, Spanish, both | `Course.language` exists; the interface, audio voices and tutors are per language |

## Risks

- **Other people's code.** Notebooks and graded answers run code the platform didn't write. The grader already runs
  answers under gVisor; the lab would need the same before it opens to other courses.
- **AI spend.** Every published course starts jobs that cost money. Budgets have to exist before teachers can publish
  freely.
- **Content rights and moderation.** Copied courses, unsafe content and takedown requests arrive with the first open
  upload.
- **Auto-drafted practice quality.** Skills drafted from a weak lesson are weak; teachers need to see and approve them.
- **Support.** Every format rule a teacher can break becomes a support question unless the validator explains it.

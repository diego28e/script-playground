# Product strategy: from an in-house platform to a paid product

Written 2026-11-27 against the code on `main` at `e483525`. A plan: nothing in it is built. The roadmap is in
[product-roadmap.md](product-roadmap.md).

Labels: **Fact** (read in the code, or at a source cited with the date read), **Estimate** (my arithmetic, with its
inputs), **Proposal** (what I recommend), **Decision** (yours, listed in section 10).

## 1. Summary: the verdicts

| Question | Verdict |
|---|---|
| **Is it a real product opportunity?** | **Yes, but narrower than "a platform where others upload courses".** Hosting courses, generating them with AI and answering questions about them are all commodity: at least 17 tools generate courses, and Google and Microsoft give schools a course-grounded tutor free. What nobody else was found to offer is the loop the platform already has: a course held to a written standard, a teacher that shows it, spaced practice fed by what the teacher saw, with tasks proven and code graded before a learner sees them. That is worth paying for where someone answers for an outcome (§6.3, §8.1). |
| **Which buyer first?** | **Your own courses, sold as seats, then organisations that train software people in Spanish-speaking Latin America and own their material.** Not a marketplace, not a general LMS for HR, not a university's LMS. Universities come third, through LTI (§8.1). |
| **A new Udemy?** | **No.** A marketplace needs learners before teachers and a marketing budget before either; the incumbents merged in May 2026 and are still shrinking 3 % a year; the teacher's share of subscriptions fell from 25 % to 15 % in three years (§6.1, §8.1). |
| **Can it reach US$1 million a year?** | **On paper, by two paths: about 4,200 learners at US$240 a year, or about 55 organisations of 150 learners at US$10 a learner a month.** Not inside two years, and not by one person: the limit is selling, not building. A realistic first year is US$30,000 to US$100,000 and an answer to "who pays, for what, how much" (§8.2). |
| **What does a learner cost?** | **A spoken hour costs US$1.90 (voice teacher) to US$2.70 (whiteboard); text features cost cents.** The voice, not the model, is 60 % of it. Spoken hours must be metered in every plan (§8.4). |
| **Credits?** | **About US$30,000 on services you already use, self-funded; six figures only with an investor or accelerator. Only AWS credits pay for Claude,** through Bedrock; Anthropic's own programme is closed to new applicants. No programme requires a US company (§8.3). |
| **Evolve or rebuild?** | **Evolve.** Nothing in the data model assumes one author; the two rules that must change are each in one place. Tenancy is four to six weeks of migration, not a rewrite. A rebuild would spend six to nine months arriving back at today (§9). |
| **Formats?** | **One internal course package in text, which a model can write and audit.** In first: the package itself by upload, then documents, slides, PDF and video. Then LTI 1.3 for universities. Out to corporate LMSs through a small SCORM 1.2 package and xAPI when asked. **No SCORM player and no H5P host** (§4). |
| **The quality standard?** | **Your teaching method plus alignment, accuracy, access and orientation: six groups, each item checkable.** Quality Matters is referenced by number, never copied (its terms forbid it); OSCQR's text can be embedded (CC BY). The audit reports findings with quotes and fixes; the verdict stays with a person (§5.2, §5.4). |
| **The shortest path to a paying outsider?** | **Three to four weeks: Milestone 0,** which makes it safe to charge for a course you already have. The first organisation running its own course is about eight to ten weeks out (roadmap). |

**The three things that most need fixing before anyone pays, whatever else is decided:**

1. **Learners' text goes to a free tier and the privacy page doesn't describe the product.** The page names only
   Google and code snippets; the product sends learners' speech to be transcribed, keeps the transcripts and a learner
   profile, and sends data to six providers (§3, §7).
2. **Voice has no limit, there is no budget per customer,** and model calls are not in the ledger (§2).
3. **One server carries the voice teachers, grading, the whiteboard and the lab,** and the repository has no tests, no
   CI and no restore procedure (§2, §3).

## 2. What the platform is today

Everything in this section is **Fact**, read in the code on 2026-11-27.

| Part | What is there | Where |
|---|---|---|
| Size and age | About 44,000 lines of TypeScript in the platform, first commit 2025-11-22, 149 commits (100 of them in the last 30 days), 34 migrations. Didactra is about 53,000 more lines in its own repository. | `git log`, `prisma/migrations` |
| People | One table of users with one global role, `USER` or `ADMIN`. No organisation, team, cohort, instructor or course owner. | `prisma/schema.prisma` (`enum Role`) |
| Sign-in | Google only (Better Auth). The platform is also an OpenID Connect provider, used by the lab's hub. | `lib/auth.ts` |
| Courses | Course → module → lesson, matched by slug. A lesson is a reading (Markdown stored in the database), a notebook or project (only its path and commit are stored; the text is fetched from GitHub), or a video. `Course.slug` is unique across the whole platform. | `prisma/schema.prisma`, `lib/lesson-text.ts` |
| Getting a course in | A script run on your PC with the production database's connection: `pnpm course:import --repo <path>`. It reads titles, times, goals and objectives with regular expressions and falls back quietly when a pattern doesn't match. | `scripts/import-course.ts` |
| Versions | None. An import overwrites the lesson in place and stores a fingerprint, so changed and vanished lessons are marked. There is no draft of a published course, no history and no way back except Git. | `scripts/import-course.ts` (`save`) |
| Who sees a course | Draft or published; public, or private with a list of emails. The rule is one function, used in 36 places. | `lib/course-access.ts` (`courseVisibleTo`) |
| Admin area | Courses (visibility, access list, switches), practice (skill graph, tasks, jobs), audio, stops, videos, spend, lab access, the two Compass languages, challenges. Every page and about 100 checks in 11 action files ask for `ADMIN`. | `app/admin/`, `actions/` |
| Practice | Skills drafted by a model from each lesson and approved by an admin; a versioned skill graph; tasks written by a model and **proven before a learner sees them** (the reference passes and a wrong answer fails on the grader, or a second model answers blind); FSRS scheduling; missing-prerequisite diagnosis; hints. | `lib/practice/`, `docs/practice.md` |
| Assessment library | Your own MIT packages: `lk-core` (activity schemas, scoring, rubrics, deferred and AI-assisted grading behind a calibration gate, weighted assessments, frozen exam attempts, an xAPI 1.0.3 statement builder), `lk-react` (accessible components, exam and review modes), `lk-practice` (the scheduler). The platform uses them for interactive video and practice; it has no course-level exam, gradebook or certificate. | `node_modules/@intellectif/*/README.md` |
| Voice teachers | The lesson tutor and the practice coach: Deepgram Flux listens, DeepSeek answers first with free Gemini as fallback, Deepgram or ElevenLabs speaks. Conversations, a learner profile and the learner's own preferences are kept. | `lib/lesson-tutor/`, `lib/voice/`, `docs/lesson-tutor.md` |
| Whiteboard | Didactra, its own app and LiveKit agent, framed by the platform with a signed 60-second launch token; context and events go server to server. **Admins only today.** | `lib/board/`, `docs/whiteboard.md` |
| Lab | One JupyterHub with one student image built for one course, one server at a time. | `infra/lab/README.md` |
| Grader | Learners' code runs in throwaway containers under gVisor, Python and TypeScript. | `infra/lab/grader/` |
| Media | Video upload to S3, MediaConvert, signed CloudFront URLs, captions by Deepgram, lesson audio written by a model and voiced. | `lib/media-aws.ts`, `docs/lesson-videos.md`, `docs/lesson-audio.md` |
| Languages | Interface in Spanish and English; skills, tasks and stops are generated in both. | `components/providers/language-provider.tsx` |
| Money | Nothing: no price, plan, payment, invoice or payout. | |
| Tests | No unit or integration tests and no CI. Five check scripts run by hand (`grader:check`, `board:check`, `voice:context:check`, …). | `package.json` |

### How AI spending is limited today

- **Requests are counted per model for the whole platform, not per learner, course or customer.** `ai_request` holds
  one row per call; `MODEL_LIMITS` sets a daily cap per model (DeepSeek 2,000 requests a day, Claude 400 for authoring)
  and splits it between three pools (`lib/ai/quota.ts`).
- **Learners' AI runs largely on Google's free tier.** The Gemini key is a free-tier project; the quota module exists to
  stay inside it. The free tier's limits are 20 to 500 requests a day for the whole platform.
- **Per learner:** 300 lesson-tutor questions and 400 coach turns a day, 40 hints, 10 requests a day in the other
  features. Voice is recorded and never capped, by your rule (`lib/voice/allowance.ts`).
- **The voice ledger is good.** `ProviderCharge` records every ElevenLabs and Deepgram call with its course, lesson and
  user and reconciles it against the providers' own reports (`docs/voice-spend.md`). Language-model calls are not in it.
- **The whiteboard reports its own minutes and model cost per session** (`BoardSession.minutes`, `costUsd`).

### What depends on the one Oracle server

Amplify serves pages, readings, videos and question-type practice. Everything else runs on the single ARM server
(4 cores, 24 GB) in Bogotá: the learning service (both voice teachers, because Amplify cannot stream and stops a
request at 28 s, `lib/request-budget.ts`), the practice worker (drafting, task writing, lesson audio), the code grader,
JupyterHub, the self-hosted voice, and Didactra's page and agent worker. If that server is down, the voice teachers,
code grading, the whiteboard and the lab are all down.

## 3. Critique against the new use case

**Strong, and worth keeping:**

1. **The learning loop is closed and real.** Lesson → skills → proven tasks → spaced practice → what the tutors saw goes
   back into practice (`PracticeRequest` from the lab tutor and from the whiteboard). I found no competitor that feeds
   tutor observations into scheduled, graded practice (section 6).
2. **Tasks are proven, not just generated.** Running the reference and a wrong answer on the grader before a learner
   sees a task is the answer to the main complaint about AI-generated course content.
3. **The teaching method is written down with its evidence** (`docs/teaching-method.md`), and it is already shaped as a
   checklist an audit can apply.
4. **Cost is observed per call**, with reconciliation against the providers. Most products this size cannot say what a
   learner costs.
5. **`lk-core` already holds the hard parts of assessment** (rubrics, deferred grading, calibrated AI grading, frozen
   attempts, xAPI). Graded exams and standards export are closer than the platform's own pages suggest.
6. **The access rule is in one place**, and the data model never assumed one author.
7. **Spanish and English throughout**, including the voices.

**Where it falls short for an outside organisation:**

| Area | Today (Fact) | What an outside customer needs | When |
|---|---|---|---|
| Tenancy | No organisation. Slugs, settings, quotas and the admin role are global. | An organisation that owns courses, members, settings, a budget and its data; one customer never sees another's. | Before the first organisation |
| Roles | `USER`, `ADMIN`. | Per organisation: owner, author, reviewer, instructor, learner; per course: who may edit, who teaches which cohort. | Before the first organisation |
| Authoring without Git | A script, a terminal and the production database. | Upload in the browser, a preview of what was understood, errors that say what and where, an editor for small fixes. | First paid version |
| Versioning | Overwrite in place. | Draft and published versions of a course, a diff between them, publish and roll back, learners' progress kept across versions. | First paid version |
| Import | One strict folder layout, quiet fallbacks, notebooks fetched from GitHub. | Documents, slides, PDF, video with transcript; later the LMS formats (section 4). | First paid version |
| Assessment | Practice only. No exam, no gradebook, no due dates, no attempt rules. | A graded assessment per module or course with attempts, a rubric for open work, a gradebook an instructor can read and export. | Second version; needed for universities |
| Certificates | None. | A completion certificate with a verification link; Open Badges later. | Second version; corporate buyers ask early |
| Analytics | The admin sees practice and spend. An instructor or manager sees nothing. | Per cohort: enrolment, progress, time, where learners struggle, who is behind; export. The practice engine already knows which skills fail. | With the first organisation |
| Billing | None. | Plans, seats or active learners, metered voice hours, invoices, taxes. Payouts only if there is a marketplace. | First paid version (manual invoices can come first) |
| AI cost and who pays | Global daily caps, a free tier, no cap on voice, model calls outside the ledger. | A budget per organisation and an allowance per learner that the features respect; model calls in the ledger; paid keys. | Before the first organisation |
| Privacy | The privacy page names only Google GenAI and code snippets. It does not mention voice, transcripts, learner profiles, Deepgram, ElevenLabs, DeepSeek, Anthropic or LiveKit. Free-tier Gemini and DeepSeek receive learner text. No account deletion or data export. | See section 7. A correct policy, consent for voice, a processing agreement, a list of sub-processors, deletion and export, and providers whose terms exclude training on the data. | Before any paying customer |
| Accessibility | 530 `aria-` attributes in the components and accessible activity components in `lk-react`. The voice teachers already take typed questions and show every reply as text (`docs/lesson-tutor.md`), which is what the standards ask of a voice interface. No audit, no statement, no conformance report. The whiteboard is a canvas, with a transcript. | WCAG 2.1 AA evidence, and a judgement on how a learner who cannot see the board follows a whiteboard lesson. | Before a university or a public body |
| Security review | No tests and no CI. I found no backup, restore or incident procedure in the repository (what Supabase's plan backs up is pending verification against your Supabase project). No penetration test. Secrets are shared between Amplify and files on one server. | A security overview, a completed questionnaire, a pen test; SOC 2 only when a deal requires it. | Before a university or an enterprise |
| Single sign-on | Google only. | Microsoft and email sign-in at once; OIDC and SAML per organisation; LTI launch for universities. | Microsoft and email first; SSO with the first buyer that asks |
| Support and operations | You. No status page, no monitoring described, no on-call. | A support address with response times, a status page, monitoring with alerts, a restore that has been tried. | Before any paying customer |
| One self-run server | Everything live except pages and videos (above). | A second place to run the stateless services, backups off the server, and the lab as an optional add-on rather than a dependency. | Before a contract with an uptime promise |
| Whiteboard availability | Admins only; LiveKit's free plan allows 5 concurrent sessions. | Open to learners with an allowance; a paid LiveKit plan. | First paid version |
| Code languages | Python and TypeScript. | Enough for the beachhead (section 8). Each new language is a sandbox, a harness and a detector. | Not now |

## 4. Course formats

Sources in this section were read on 2026-11-27. Effort is an **Estimate** for one developer.

### 4.1 Each format: who uses it, what it costs, whether it is in the first paid version

| Format | Who uses it (Fact) | Bring in | Take out | First paid version? |
|---|---|---|---|---|
| **The platform's own package** (Markdown, notebooks, in a folder or zip) | You, and authors who like Git | Exists as a script; 4–6 weeks to make it an upload with a validator | The same package, downloadable | **Yes. It is the base of everything** |
| **Documents and slides** (DOCX, PPTX, PDF) | Everyone: most courses that exist are in these | Days for DOCX; 1–2 weeks for PPTX and PDF with a conversion service and a model to structure the result. Tools with permissive licences exist: mammoth (BSD), Docling and MarkItDown (MIT) | Not needed | **Yes. It is what makes "upload your course" true** |
| **Video with transcripts** | Everyone | About a week: the upload, encoding and captions pipeline already exists for admins. WebVTT is the caption format browsers use ([W3C](https://www.w3.org/TR/webvtt1/)) | Not needed | **Yes** |
| **LTI 1.3 with Advantage** (deep linking, grades, roster) | University LMSs. Blackboard stops supporting LTI 1.1 on 1 January 2027 ([Blackboard](https://docs.blackboard.com/docs/blackboard/lti/1.3/register-an-application)) | Not a content format: it is how a Moodle or Canvas course opens yours, signs the student in, and gets the grade back | As a tool inside their LMS: 4–8 weeks across four LMSs. `ltijs` (Apache-2.0) covers launch, deep linking, grades, roster and dynamic registration | **Second. First for the first university** |
| **SCORM 1.2, as a way out** | Corporate training; every corporate LMS. Rustici calls 1.2 "still the industry workhorse" ([scorm.com](https://scorm.com/scorm-explained/business-of-scorm/comparing-scorm-1-2-and-scorm-2004/)) | See the next row | Days: a small package the customer loads into their LMS, which opens the platform's course and reports completion and score. This is how Rustici's Dispatch works ([rusticisoftware.com](https://rusticisoftware.com/products/rustici-dispatch/)) | **Third, when a corporate customer's LMS requires it** |
| **SCORM 1.2 and 2004, as a way in** (a player) | The same buyers, for content they already own | 2–4 weeks for 1.2 with `scorm-again` (MIT), more weeks for 2004's sequencing. SCORM content cannot be played from another domain without workarounds | | **No.** See 4.2 |
| **xAPI** | Analytics beside an LMS. Rustici marks it "Widely Used: Not Yet" ([scorm.com](https://scorm.com/scorm-explained/business-of-scorm/scorm-versions/)) | Not needed | Days: `lk-core` already builds xAPI 1.0.3 statements; send them to the customer's record store | **Third, on request** |
| **cmi5** | Emerging; built on xAPI | 2–3 weeks plus a record store | About a week | **Later, on request** |
| **Question banks: GIFT, Aiken, Moodle XML, CSV** | Teachers on Moodle. Moodle exports these and does not export QTI ([Moodle docs](https://docs.moodle.org/en/Export_questions)) | Days, into `lk-core`'s activity types | Days | **Third.** Cheap, and where Latin American universities' questions are |
| **QTI** | Assessment vendors; inside Common Cartridge; Canvas exports quizzes in it | 1–2 weeks for QTI 1.2 and the common question types; months for all of 2.1 or 3.0 | 1–2 weeks | **Later: 1.2 with Common Cartridge; the rest only if a buyer asks** |
| **Common Cartridge and Canvas's .imscc** | Universities, schools, publishers. The only structured course package all four LMSs import ([1EdTech](https://www.1edtech.org/standards/cc)) | 2–3 weeks. What an LMS puts in it varies: Moodle's export covers only forums, labels, pages, links, LTI links and part of quizzes ([Moodle docs](https://docs.moodle.org/en/IMS_Common_Cartridge_import_and_export)) | 1–2 weeks | **Later, for a university bringing courses over** |
| **Moodle backup (.mbz)** | Moodle sites: 74 % of the region's institutions | 1–2 weeks more than Common Cartridge, and richer than Moodle's cartridge export | No | **Later, with the first Moodle university that wants to move a course** |
| **H5P** | Universities and schools, for interactive exercises | 2–4 weeks to host, and the Node library is GPL-3.0 ([Lumi](https://github.com/Lumieducation/H5P-Nodejs-library)), which needs a licence review before it goes in a closed product. H5P Group's trademark terms forbid uses that compete with its own service ([h5p.org](https://h5p.org/trademark)) | | **No.** `lk-react` is your own alternative to it; a customer can embed H5P content hosted elsewhere |

**Fees.** The specifications are free. 1EdTech's membership dues are not published, and certification comes with
membership and is renewed yearly ([1EdTech](https://www.1edtech.org/certification/get-certified)). None of the four
LMSs' registration documents makes certification a condition for installing an LTI tool, so it is something a
purchasing office may ask for, not something the technology needs. The dues are pending verification against a quote
from 1EdTech.

**How an LTI tool gets installed (Fact):**

- **Moodle and Canvas:** the institution's administrator registers the tool; no approval from the vendor
  ([Moodle](https://docs.moodle.org/en/LTI_External_tools),
  [Canvas](https://developerdocs.instructure.com/services/canvas/external-tools/lti/file.registration)).
- **Brightspace:** the same, by an administrator.
- **Blackboard:** the tool's maker registers once on Blackboard's developer portal; the default group allows six
  sites, raised "according to your contract or partnership level". Its partner programme starts at US$3,000 a year.
  Whether the six-site limit applies to an LTI-only tool is pending verification against Blackboard.
- **The microphone works inside the frame on Canvas and Moodle:** both set it in the frame's permissions in their own
  source code ([Canvas](https://raw.githubusercontent.com/instructure/canvas-lms/master/app/models/lti/launch.rb),
  [Moodle](https://raw.githubusercontent.com/moodle/moodle/main/public/mod/lti/view.php)). On Brightspace and
  Blackboard it is pending verification against their documentation, so the voice teachers and the whiteboard need a
  "open in a new window" path regardless.

### 4.2 The order, and why

**Proposal:**

1. **Own package, by upload.** Everything else converts to it.
2. **Documents, slides, PDF, video.** This is where courses are. A buyer's first question is "can I bring what I
   have", and what they have is a folder of Word and PowerPoint files and some recordings.
3. **LTI 1.3.** The way into a university without replacing its LMS, and the reason the platform never has to be one.
4. **Out to a corporate LMS:** the small SCORM package and xAPI statements. Days of work each; build when asked.
5. **Question banks and LMS exports in:** GIFT, Moodle XML, then Common Cartridge and Moodle backups.
6. **Not built:** a SCORM player and an H5P host.

**Why no SCORM player, when every corporate LMS has one.** Three reasons:

- **A SCORM package is a compiled web page.** The platform could play it and record a score, but the teacher could
  not read the lesson, practice could not be drafted from it, and the audit could not open it. It would be on the
  platform with none of what the platform is for.
- **Playing SCORM is the commodity.** It is what a US$7-a-month LMS does.
- **The same customer need has a better answer.** A company whose courses are SCORM packages usually still has what
  they were built from; those are documents and slides, which is format 2. And a company that must keep its LMS gets the
  platform's course inside it through format 4.

If a paying customer needs their old SCORM courses beside the new ones, a hosted player can be rented (SCORM Cloud is
US$99 a month for 75 registrations, [Rustici](https://rusticisoftware.com/products/scorm-cloud/pricing/)) before one
is built.

**A precedent for the choice.** LiaScript keeps a course as one Markdown file and exports it to SCORM 1.2, SCORM
2004, IMS packages, xAPI and more ([LiaScript](https://github.com/LiaScript/LiaScript-Exporter)); Open edX keeps
courses as a tree of text files, OLX. Text as the source and the standards as outputs is an established design.

### 4.3 One internal format: the course package

**Proposal.** Every way in converts to one thing, and every way out is written from it. It is today's course folder,
made explicit: what the importer now guesses from headings with regular expressions becomes a manifest that says it.

```
course.yaml              identity, title, language, licence, outcomes, modules and lessons in order
lessons/<id>.md          a lesson: Markdown, with marked blocks for predict, exercise, solution, check
lessons/<id>.ipynb       or a notebook, stored whole
media/<id>.video.json    a video with its captions and timeline quizzes (lk-core's format, as today)
activities/<id>.json     questions and graded tasks (lk-core's activity schemas)
assessments/<id>.json    a graded assessment: which activities, weights, attempts, rubric
skills.yaml              the skill graph: skills, which lesson teaches each, prerequisites
audit/<version>.json     the last audit's findings and what the author did with each
```

What the manifest adds to what exists:

- **A stable identity for every lesson and objective.** Today a lesson is its file name, so renaming a file makes a
  new lesson and orphans the old one's progress. An id in the manifest survives renames and reordering.
- **Outcomes and objectives as data, with links.** Each lesson's objectives name the course outcome they serve; each
  activity names the objective it practises or assesses. This is what the alignment map (5.2) and the standards'
  alignment items read. Nothing else in the audit can be exact without it.
- **Lesson structure as marked blocks, not conventions.** A "predict" block, an "exercise" with its "solution", a
  "check" question. The page can fold solutions, pause at a predict, and the audit can count them, without guessing
  from headings in two languages.
- **A schema.** The manifest and every JSON file have a published schema. The validator's errors come from it, an
  upload is rejected or accepted by it, and a model that generates a course is given it and held to it.
  `lk-core` already exports JSON Schema for its activity types.

Why this and not an existing format:

- **It is text.** A model can write it, a person can read a diff of it, and it can live in Git for the authors who
  want that. A SCORM package is a compiled web page: a model cannot audit what it cannot read.
- **It carries what the others don't:** the skill graph, the practice ladder, the proof of each task, the audit.
- **It is yours already.** The courses on the platform are in a looser version of it, and the importer's
  matching by identity, its fingerprints and its "kept when gone" rule carry over unchanged.

Stored as **versions**: an upload or an edit makes a draft; publishing freezes a version that learners see; the
previous one is kept. Learners' progress and practice follow lesson and skill identities across versions, as the
practice log already follows skill keys across graph versions.

## 5. The three workflows, as a user meets them

All of this section is **Proposal**. No Git, no terminal, no database. Each workflow ends in the same thing: a draft
version of a course package (section 4) that a person publishes.

### 5.1 Bring an existing course in

1. **Upload.** The author drags in what they have: a zip of the platform's format, Word documents, slide decks, PDFs,
   videos, or an export from their LMS. Several files at once is one course.
2. **The platform reads it and says what it understood.** A page with the proposed structure on the left (modules,
   lessons, each lesson's kind, time and objectives) and the source on the right. Nothing is saved as a course yet.
   - A document becomes lessons at its headings; a deck becomes one lesson per section with the speaker notes as
     text; a video becomes a video lesson with a transcript.
   - What a model inferred (objectives that the source never stated, a split into lessons) is marked "proposed", so
     the author can tell it from what was in their file.
3. **Problems are listed with their place and a fix.** "Lesson 3 has no objectives: add 2 to 5, or accept these three
   proposed from its text." "Slide 14's image has no description." "This PDF is scanned images: the text was read by
   OCR; check pages 4 to 9." An upload that cannot be read at all says which file and why.
4. **The author corrects in place.** Rename, merge, split and reorder lessons; edit a lesson's text in an editor that
   writes Markdown; accept or reject each proposal.
5. **Save as a private draft.** The course exists for its organisation only. The author previews it as a learner.
6. **The learning layer is offered, with its price.** "Draft practice for 24 lessons: about US$2.40. Voice the lessons:
   about US$38." The author chooses; the practice skills go to review as they do today.
7. **Publish** to a list of learners or to the organisation's catalogue.
8. **Bringing a new version in later** shows a diff against the published version (lessons added, changed, removed),
   keeps learners' progress on lessons whose identity is unchanged, and marks the practice skills of changed lessons
   for review, which is what the importer's fingerprints already do.

### 5.2 Audit a course with AI against a quality standard

**The standard.** One checklist with six groups, each item checkable and each with its source. It is the platform's
own text: it follows the structure that the established frameworks share, and does not copy theirs (section 5.4).

| Group | What it asks | Comes from |
|---|---|---|
| A. Outcomes and alignment | The course states what a learner will be able to do, in measurable terms. Every lesson has 2 to 5 objectives that serve a course outcome. Every objective is practised and assessed. Every assessment and activity serves an objective. Nothing is assessed that wasn't taught. | Backward design; constructive alignment; the alignment standards of Quality Matters |
| B. Lesson design | The ten items of `docs/teaching-method.md` section 8: orient before syntax, steps that name their purpose, predict before the output, an investigate question, break it, exercises in order, recall questions with answers, taught before used, stops, real and exact. | `docs/teaching-method.md` and its sources |
| C. Practice and assessment | Each objective has retrieval items that make the learner produce, not only recognise. Feedback says what was wrong and what to do next. Open work has a rubric. The graded evidence is unassisted. | Dunlosky et al. 2013; Hattie and Timperley 2007; Bastani et al. 2025 |
| D. Accuracy and currency | Code runs and prints what the lesson says it prints. Versions are stated. Commands exist. Claims that can date have a date or a source. Links work. | The platform's "real and exact" rule |
| E. Access | Images have descriptions. Video has captions and audio has a transcript. Headings are in order. Meaning never depends on colour alone. Links say where they go. The language is marked. Tables have headers. | WCAG 2.1 AA |
| F. Orientation and support | A learner can find what the course is for, what it needs before starting, how long it takes, how it is graded, where the AI is used and what it keeps, and whom to ask. | The course-overview and learner-support standards of Quality Matters and OSCQR |

An organisation can turn items off, add its own, and set which ones block publishing. A course in a subject with no
code skips the code items of B and D rather than failing them.

**How each item is checked.** Three kinds, shown beside every finding so the author knows how far to trust it:

- **Measured** (no model): a section is missing, an image has no description, a link is dead, a video has no
  captions, a code block's output differs from a real run in the sandbox, a construct is used before the lesson that
  teaches it (where a detector exists for the language).
- **Judged** (a model, with a quote): an objective isn't measurable, a step shows output without asking for a
  prediction, an exercise needs something the lesson never showed, feedback is praise without information. Each
  judgement quotes the lines it rests on. The judge is held to the rule already in `docs/teaching-method.md`: it must
  agree with a person on 90 % of items of a hand-judged sample before its findings can block anything.
- **For a person**: what a model shouldn't decide. Is this the right outcome for this audience; is this fact correct
  in a specialist field. The audit lists these as questions for the reviewer.

**The report an author can act on.**

1. **The author picks the course version and the standard, sees the price, and starts it.** It runs in the
   background; a 100-lesson course is a few minutes of measured checks and a model call per lesson.
2. **The first screen is the state of the course:** for each group, what is met, what has findings and what waits
   for a person; how many findings block publishing; and the five that matter most. No single score: a model's
   score is the least reliable thing it produces (5.4).
3. **Every finding has the same six parts:** the item it fails (with its reason and source), how it was checked,
   where (lesson, heading, the quoted lines), how serious (blocks, should fix, consider), a proposed fix as a diff of
   the lesson's text, and the effort (a line, a paragraph, a rewrite).
4. **The author answers each one:** accept the fix (it goes into the draft), edit it, or dismiss it with a reason.
   Dismissals are kept, so the next audit doesn't raise the same finding and a reviewer can see what was waived.
5. **An alignment map** for group A: outcomes down the side, lessons and assessments across, a mark where they meet.
   An empty row is an outcome nobody assesses; an empty column is content that serves no outcome.
6. **Audit again** shows what was fixed, what is new and what remains. The report exports as a PDF for a quality
   committee, with the standard's version, the model, the date and the cost.

### 5.3 Generate a course from scratch, a person approving each stage

The order is backward design's: outcomes, then the evidence for them, then the teaching. Nothing moves to the next
stage until a person approves the current one, and every stage can be edited by hand or sent back with a note.

| Stage | The author gives or approves | The platform produces | It checks itself by |
|---|---|---|---|
| 0. Brief | Who the learners are and what they already know, what they must be able to do at the end, the hours available, the language, and their own material to build from (documents, a syllabus, a competency framework) | A restated brief with what it assumed | Questions back to the author where the brief is ambiguous |
| 1. Outcomes | Approves, edits or removes each | 4 to 8 course outcomes, each measurable | Group A's outcome items |
| 2. Evidence | Approves the assessment plan | For each outcome, how a learner will show it: a project, graded tasks, the kinds of question | Every outcome has evidence |
| 3. Outline | Approves the structure | Modules and lessons with objectives, times and prerequisites; the skill graph; the alignment map | No objective without a lesson, nothing used before it is taught, the hours add up |
| 4. One lesson | Approves the voice and depth on one full lesson | A complete lesson to the standard | Groups B to E on that lesson; its code run in the sandbox and its real output pasted in |
| 5. The lessons | Approves each lesson, a module at a time | Drafts in the approved style, drawing on the author's material | The same checks per lesson; every claim not in the author's material is marked for a person |
| 6. Practice and assessments | Approves skills, tasks and the graded assessments | Skills and proven tasks (as today), and the assessments planned in stage 2 | The proofs practice already runs |
| 7. Media, optional | Approves scripts, then recordings | Audio scripts and voices, video briefs, stops | Stops' commands appear in the lesson word for word, as today |
| 8. Audit | Reads the report | A full audit (5.2) of the draft | |
| 9. Publish | Publishes | Version 1 | |

Three rules hold throughout:

- **The author's material outranks the model's memory.** A lesson is written from the uploaded sources first. What the
  model adds from its own knowledge is marked, and anything it could not ground reads "pending verification" until a
  person clears it.
- **Every stage shows its cost before it runs**, and the course keeps a running total.
- **What the model wrote and what a person wrote stay distinguishable** in the version's history, so an organisation
  can say which parts of a course a person reviewed.

### 5.4 The standard and the frameworks it rests on

All sources in this subsection were read on 2026-11-27.

| Framework | What it is (Fact) | How the platform's standard uses it (Proposal) |
|---|---|---|
| **Backward design** (Wiggins and McTighe) | Three stages: identify the desired results, determine acceptable evidence, plan the learning experiences ([ascd.org](https://ascd.org/el/articles/the-fundamentals-of-backward-planning)) | The order of the generation workflow (5.3) and the logic of group A |
| **Constructive alignment** (Biggs) | Outcomes state what students can do; assessment verifies them; teaching activities are designed to reach them ([qmul.ac.uk](https://www.qmul.ac.uk/queenmaryacademy/educators/resources/curriculum-design/constructive-alignment/index.html)) | The alignment map |
| **Bloom's revised taxonomy** (Anderson and Krathwohl, 2001) | Six cognitive processes from remember to create; an objective names an observable, measurable action ([teaching.uic.edu](https://teaching.uic.edu/blooms-taxonomy-of-educational-objectives/)) | The test for "measurable" in group A |
| **Quality Matters, Higher Education Rubric** | Seventh Edition: 8 General Standards (course overview; learning objectives; assessment; instructional materials; learning activities and interaction; course technology; learner support; accessibility and usability) and 44 specific standards. Certification needs every 3-point standard met and 85 % of the points. Alignment across standards 2 to 6 is its core idea ([qualitymatters.org](https://www.qualitymatters.org/qa-resources/rubric-standards/higher-ed-rubric)). A Continuing and Professional Education rubric (Third Edition, 1 September 2026) covers non-credit and skills courses ([qualitymatters.org](https://www.qualitymatters.org/qa-resources/rubric-standards/cpe-rubric)) | **Referenced by standard number only.** The six groups cover the same ground, and a finding can say "relates to QM 2.1" so a university's own reviewers recognise it |
| **OSCQR** (SUNY) | 50 standards in 6 categories, version 4.0, with a Spanish edition, under CC BY 4.0: "openly licensed for anyone to use and adapt" ([oscqr.suny.edu](https://oscqr.suny.edu/)) | **The framework whose text can be embedded,** with attribution and without SUNY's marks. Offered as a ready-made profile for higher education |
| **Colombia's registro calificado** | Decreto 1330 de 2019 makes learning outcomes ("resultados de aprendizaje") central and recognises the virtual modality ([Decreto 1330](https://jurinfo.jep.gov.co/Normograma/Compilacion/docs/decreto_1330_2019.htm)) | The vocabulary of the Spanish report. These rules bind institutions, not a vendor's course |

**Three facts that shape the product:**

1. **Quality Matters cannot be embedded.** Its rubric is copyrighted, the annotated version is for subscribers, and its
   terms say the rubrics "cannot be copied, published, or made publicly available"
   ([qualitymatters.org](https://www.qualitymatters.org/qa-resources/resource-center/articles-resources/reference-use-qm-in-research)).
   A product that reproduced it would need a written licence. Whether QM licenses its rubric to software vendors is
   pending verification against Quality Matters, in writing.
2. **Quality Matters is building its own AI review,** and is cautious about it. A "QM AI Review Assistant" is in beta
   for subscribers on Canvas; QM says it cannot judge alignment or decide whether a standard is met, that findings
   "may also be incomplete or inaccurate", and that no AI tool may be used in an official review until QM validates it
   ([qualitymatters.org](https://www.qualitymatters.org/reviews-certifications/QM-AI-Tools)). So an AI audit is a
   preparation tool for authors, never a certification, and the product must say so.
3. **A model's score is weak evidence; its quoted evidence is useful.** No study was found that measures a model's
   agreement with certified reviewers on QM or OSCQR. One 2026 preprint on another rubric found experts agreed with
   three models' scores 87 %, 84 % and 37 % of the time, and the two experts agreed with each other only moderately
   ([arxiv.org/html/2602.13243](https://arxiv.org/html/2602.13243)); another found model reviewers' scores clustered
   between 2.9 and 3.1 while people used the whole scale
   ([arxiv.org/html/2508.19611v3](https://arxiv.org/html/2508.19611v3)). Both are preprints. This is why the audit
   reports findings with quotes and leaves the verdict to a person, and why the 90 % agreement gate stays.

## 6. The market

Prices are list prices in US dollars, read on the vendors' own pages on 2026-11-27 unless marked. It was Black Friday
week, so promotions were on many pages; the list price is the one given. "Third party" marks an estimate that did not
come from the vendor.

### 6.1 Who sells what, and for how much

**Course marketplaces**

| Vendor | Who can publish | What the teacher keeps, or what the buyer pays | Scale |
|---|---|---|---|
| Udemy (part of Coursera since 11 May 2026) | Anyone | **37 %** of net on sales Udemy brings, **97 %** on the teacher's own link; **15 %** of subscription revenue goes to a pool shared by minutes watched, with an exclusivity clause ([Instructor Terms](https://www.udemy.com/terms/instructor/), [Promotions Policy](https://www.udemy.com/terms/promotions/)) | Udemy Business Team: US$360 a user a year ([business.udemy.com/plans](https://business.udemy.com/plans/)) |
| Coursera | Partner universities and companies only | Coursera for Teams about US$399 a user a year (pending verification against Coursera's US pricing page) | Q3 2026 revenue US$376.7M; normalised revenue shrinking 3 % a year, consumer down 9 % (Coursera's Q3 2026 shareholder letter, filed with the SEC on Form 8-K) |
| Hotmart (Latin America) | Anyone | Hotmart keeps **9.9 % + US$1.00** a sale (help.hotmart.com, article 208298448) | |
| Domestika, Skillshare, LinkedIn Learning | By selection or commission | Subscription catalogues; Skillshare now requires 50 followers before a teacher is paid | |

**Creator platforms** (the teacher brings the audience and keeps the revenue)

| Vendor | Monthly price | Fee on sales | AI and standards |
|---|---|---|---|
| [Teachable](https://teachable.com/pricing) | US$39 to US$189 | 7.5 % on the lowest plan, then 0 % | AI course creation on every plan; no SCORM |
| [Thinkific](https://www.thinkific.com/pricing/) | US$109 to US$499 | Card fees only | SCORM and the AI teaching assistant only on the top plan |
| [Kajabi](https://kajabi.com/pricing) | US$179 to US$499 | Card fees only | AI on every plan, metered by credits |
| [LearnWorlds](https://www.learnworlds.com/pricing/) | US$49 to US$299 | US$5 an enrolment on the lowest plan | AI course generation on every plan, by credits; SCORM from the second plan |
| [Skool](https://www.skool.com/pricing) | US$9 or US$99 | 10 % or 2.9 % | |

**Corporate learning platforms**

| Vendor | Price | Notes |
|---|---|---|
| [Docebo](https://www.docebo.com/pricing/) | Unpublished. Average contract US$77,900 a year; ARR US$261.5M (Q3 2026 release) | AI authoring and an AI assistant included; heavier use draws on paid credits |
| [TalentLMS](https://www.talentlms.com/prices) | US$119 to US$449 a month by user tier | SCORM, xAPI, cmi5 and SSO on paid plans; AI authoring by credits; an AI coach |
| [iSpring Learn](https://www.ispring.com/pricing) | US$6.91 a user a month at 100 users | Pays only for users active that month |
| 360Learning | About US$8 a user a month under 100 users (pending verification against 360Learning's pricing page) | |
| Sana (Workday since 4 Nov 2025) | Plans start at 300 users; price on request | AI authoring and an AI tutor included |

**Technical training catalogues** (the nearest thing to what the platform's own courses are)

| Vendor | Team price per seat |
|---|---|
| [O'Reilly](https://www.oreilly.com/online-learning/pricing.html) | US$499 a year |
| Pluralsight | US$399 (the unit, a year, is pending verification against Pluralsight's checkout) |
| [Codecademy](https://www.codecademy.com/business) | US$25 a month, billed yearly (US$300) |
| [DataCamp](https://www.datacamp.com/pricing) | US$11 a month as served in this region |

**University LMS**

| Vendor | Price | Share |
|---|---|---|
| Moodle | Free software; [MoodleCloud](https://moodlecloud.com/app/en/pricing) about US$2.70 to US$3.20 a user a year | **74 % of institutions and 72 % of students in Spain and Latin America** (ListEdTech, 2 Sep 2026) |
| Canvas | Unpublished; one public record at US$24.13 per full-time student a year for a small US campus (search extract, pending verification against the purchase record) | About half of North American enrolment; 5 % of institutions in Spain and Latin America |
| Blackboard | Unpublished. Anthology filed for Chapter 11 on 29 Sep 2025 and emerged on 2 Mar 2026 as Blackboard ([blackboard.com/news](https://www.blackboard.com/news)) | 5 % of institutions, 16 % of students in Spain and Latin America |
| D2L Brightspace | Unpublished | About 20 % of North American enrolment |

**Three price anchors come out of this (Fact):**

1. **A university pays US$3 to US$25 per student per year for its whole LMS.**
2. **A company pays US$7 to US$8 per user per month for an LMS,** and **US$300 to US$500 per user per year for a
   catalogue of courses** with labs and an AI assistant.
3. **A marketplace keeps 63 % of a sale it brings,** and pays teachers from a shrinking subscription pool (Udemy's
   went from 25 % to 15 % in three years).

**Use vendor revenue, not analyst market sizes.** Analysts put the LMS market at US$24 to US$31 billion; the visible
vendors are far smaller (Docebo about US$277M guided for the year, D2L about US$230M, Coursera and Udemy together
US$1.23 billion). Corporate training spend is real, about US$395 billion worldwide in 2025
(Training Industry, Inc., on trainingindustry.com; an estimate), but most of it is people's time and instructors,
not software.

### 6.2 What is already commodity

Read on the vendors' pages, 2026-11-27:

- **Hosting a course:** video, quizzes, certificates, progress, a mobile app. Every vendor above.
- **Generating a course with AI.** At least 17 tools write outlines, lessons and quizzes and export SCORM, for US$39 to
  US$125 an author a month (Mindsmith, Easygenerator) up to US$1,449 a seat a year (Articulate 360). It is bundled on
  the entry plans of Teachable, Kajabi, LearnWorlds and TalentLMS. **None of them states a quality standard it holds
  the result to.**
- **An AI tutor that answers about the course,** in text: Coursera Coach, D2L's Lumi Tutor, Blackboard's AVA, Sana,
  Canvas's study tools, Codecademy, Udemy. Google gives a tutor anchored to a class's materials to every school on its
  free education edition ([Google Workspace Updates, 2026-11-04](https://workspaceupdates.googleblog.com/)), and
  Microsoft's study agent costs nothing extra with its education licences.
- **Quizzes and flashcards from course material:** free from Google, Microsoft and Canvas's top tier.
- **A coding lab in the browser:** DataCamp, Codecademy, Udemy, Coursera, Educative.
- **In Latin America too.** Platzi ships an in-course assistant, real-time English simulators and a product that turns
  a company's documents into classes; UBITS ships a conversational tutor, AI-generated courses and role-play; Crehana
  has become a full HR suite. All three sell to HR ([platzi.com](https://platzi.com/empresas/),
  [ubits.com](https://www.ubits.com/), [crehana.com](https://www.crehana.com/)).

### 6.3 The platform's four assets, tested

| Asset | Who else has it | Verdict |
|---|---|---|
| **The voice teacher** on the lesson | Text tutors on the course are everywhere; ChatGPT, Gemini and Claude all have voice and take uploads; Coursera and Udemy have voice in role-play | **Commodity within a year.** Not a reason to buy on its own |
| **The whiteboard teacher** that speaks and draws | No large vendor's page describes one. One start-up, Penseum, claims 1.6 million learners for a voice tutor that draws on a canvas from uploaded notes ([penseum.com](https://penseum.com/)); several more launched in 2026, and public hackathon builds are common. The large players have the parts separately: ChatGPT's interactive visuals (March 2026), Khanmigo's generated diagrams (August 2026), Gemini Live's on-screen highlights | **Rare today, copyable.** *Estimate:* 6 to 18 months before a large player ships voice with live visuals. What is not found anywhere: a board that **runs and traces the learner's code**, or an interviewer that draws. That part is narrow and yours for longer |
| **Spaced practice** drafted from the lesson, fed by what the tutors saw, with code graded in a sandbox | Scheduling exists at Codecademy and Execute Program; generated quizzes are free from Google. **No page read offers the loop** from a tutor's observation to scheduled, graded practice. Google's study notebooks (a diagnostic quiz, then adaptive lessons from class material) are nearest | **The one real difference,** as a combination. Each part is copyable; the proof of each task before a learner sees it, and the grading of code, are the parts a generalist is least likely to build |
| **The coding lab** | Everyone in technical training | **Commodity.** Needed for your own courses, not a selling point |
| **The AI audit** against a standard (planned) | Two products, both in higher education: Quality Matters' assistant (a Canvas-only beta that will not judge alignment or pass and fail, full release 2027) and LearnWise (structural checks against an institution's own checklist, [learnwise.ai](https://www.learnwise.ai/use-cases/course-qa-audit)). **None of the 17 authoring tools read audits an existing course** | **Open for about 12 to 24 months** (*Estimate*). The risk is that an audit alone is hard to charge for: both existing ones are bundled with something else |
| **AI generation with approvals** (planned) | Commodity (6.2) | **Only differs if it is tied to the audit's standard** |

**The honest reading.** Taken one at a time, three of the four assets are features that incumbents have or will have,
and the fourth is a lab. The defensible thing is the **loop**: a course held to a written standard, a teacher that
shows it, practice that makes the learner retrieve it unaided, and a record of what each learner can now do alone.
The evidence says that loop is the scarce part:

- In a two-year trial in 18 schools, students with an AI tutor available messaged it in only **17 % of the sessions
  where they had made a mistake**, and gained about as much as from practice without AI
  ([NBER w35620](https://www.nber.org/papers/w35620), August 2026). A tutor that waits to be asked is not enough.
- A second study of more than 6,000 students found AI helped only when it was embedded in a mastery workflow
  ([NBER w35621](https://www.nber.org/papers/w35621), August 2026).

**What people pay for a tutor on its own is low and falling.** Khanmigo is US$4 a month
([khanmigo.ai/pricing](https://www.khanmigo.ai/pricing)). Universities reportedly pay about US$23 a user a year for
ChatGPT Edu at system scale (my arithmetic on press figures for one US system; pending verification against that
system's own announcement), and get Google's and Microsoft's tutors with licences they already hold. **A price holds
where there is an outcome:** a course the buyer owns, an exam, a job. That is why the plan sells courses with their
learning layer, not an "AI tutor".

## 7. Privacy, security, payments and the company

Background for a plan, not legal or tax advice. Sources were read on 2026-11-27. Where a point needs a professional
before you act on it, it says **lawyer** or **accountant**.

### 7.1 Data protection, with Colombia first

**Colombia (Ley 1581 de 2012 and Decreto 1377 de 2013), Fact:**

- **Who is who.** When an organisation is the customer, it is the "responsable" of its learners' data and the
  platform is its "encargado"; the AI and hosting providers are the platform's sub-processors. For learners who sign
  up with you directly, you are the responsable. This reading comes from the law's definitions
  ([Ley 1581, art. 3](https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=49981)); a lawyer should
  confirm it in each contract.
- **The contract a customer needs** is a "contrato de transmisión": the scope of the processing and the encargado's
  obligations. With it, sending the data on to processors, inside or outside Colombia, needs no further consent from
  the learner ([Decreto 1377, arts. 24–25](https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=53646)).
- **The United States is on the SIC's list of countries with adequate protection**
  ([Circular Externa 005 de 2017](https://normograma.dian.gov.co/dian/compilacion/docs/circular_superindustria_0005_2017.htm);
  still there in the 2022 Título V, the newest version read). China is not on that list, which matters for DeepSeek
  and for DolphinGo: what sending learner data to them requires is a question for a lawyer.
- **Consent** must be prior, informed and provable; silence never counts.
- **Voice.** Biometric data is sensitive by law: it needs explicit consent, the person must be told they need not
  give it, and a service may not be made conditional on it. Whether a voice that is transcribed and never used to
  identify anyone counts as biometric is pending verification against the SIC's own concepts. The safe design is the
  one the platform nearly has: ask separately before the first voice session, keep the typed path, and never build a
  voiceprint. **Lawyer.**
- **Minors:** processing is prohibited except in the minor's interest with a guardian's authorisation (art. 7).
  First-year university students can be 16 or 17.
- **Breaches** are reported to the SIC within 15 business days, by encargados too.
- **The database registry (RNBD)** binds only companies with assets above 100,000 UVT, COP 5,237,400,000 in 2026
  ([Decreto 090 de 2018](https://www.funcionpublica.gov.co/eva/gestornormativo/norma_pdf.php?i=85039)). You are below
  it; a university customer is above it and must list you as its encargado.
- **The SIC's circular on AI** (Circular Externa 002 de 2024) asks for a documented privacy impact study before design
  where risk is high, privacy by design, and security measures that can be audited
  ([text](https://cancilleria.gov.co/normograma/compilacion/docs/circular_superindustria_0002_2024.htm)).
- **A reform bill** filed in 2025 would raise fines to 5 % of income and lower the age of consent to 14. Its status is
  pending verification against the Gaceta del Congreso.

**Elsewhere, when a buyer raises it:**

| Regime | What matters (Fact) |
|---|---|
| **EU AI Act** | AI that evaluates learning outcomes in an educational institution, "including when used to steer the learning process", is **high-risk** under Annex III ([Annex III](https://ai-act-service-desk.ec.europa.eu/en/ai-act/annex-3)). Those rules now apply from 2 December 2027. Inferring emotion in education is already prohibited: never read a learner's mood from their voice. **Lawyer before any EU customer** |
| **GDPR** | Colombia is not on the EU's adequacy list, so an EU customer needs standard contractual clauses to send you data |
| **FERPA** (US universities) | A vendor is a "school official" if it does what staff would otherwise do, is under the institution's direct control over the records, and doesn't re-disclose them ([34 CFR 99.31](https://www.govinfo.gov/content/pkg/CFR-2024-title34-vol1/xml/CFR-2024-title34-vol1-sec99-31.xml)). Universities write this into the contract |
| **US accessibility** | Public universities must meet WCAG 2.1 AA, including in what vendors provide, by 26 April 2027 (large) or 2028 (small) ([ada.gov](https://www.ada.gov/resources/2024-03-08-web-rule/)). They ask vendors for a conformance report on the VPAT template, version 2.5 |
| **Colombia accessibility** | Resolución 1519 de 2020 requires WCAG 2.1 AA of public bodies and of private parties performing public services. Universities are the likely obligated parties and will pass it on by contract |
| **EU accessibility** | The Accessibility Act covers selling to consumers online, and exempts service businesses with fewer than 10 people |

**The providers' terms (Fact):**

| Provider | Trains on your data? | Keeps it | Reports a buyer can be shown |
|---|---|---|---|
| Anthropic (API) | No: "may not train models on Customer Content" ([terms](https://www.anthropic.com/legal/commercial-terms)) | 30 days by default | SOC 2 Type II, ISO 27001 |
| AWS Bedrock | No; not shared with model providers | | AWS's SOC and ISO reports |
| Deepgram | Yes, unless every request carries `mip_opt_out=true` ([Deepgram](https://developers.deepgram.com/docs/the-deepgram-model-improvement-partnership-program)) | Only while processing, when opted out | SOC 2 Type II |
| ElevenLabs | Pending verification against ElevenLabs' terms | Zero retention is for Enterprise customers only | Pending verification |
| LiveKit Cloud | | Recordings go to your own storage | SOC 2 Type II; reports from the Scale plan |
| Supabase | | In the AWS region you chose | SOC 2 report only on the Team plan and above |
| Google Gemini, free tier | The platform's own privacy page says Google's use "is governed by their own privacy policy"; the free tier's terms are pending verification against Google's Gemini API terms | | |
| DeepSeek | Pending verification against DeepSeek's terms | | None found |

**What follows for the product (Proposal):**

1. **Before anyone pays:** a privacy policy and notice that describe the product; separate consent for voice;
   `mip_opt_out` on every Deepgram call (its effect on price is pending verification against Deepgram's pricing);
   no free-tier model for learner data; a decision on DeepSeek (decision 8).
2. **Before the first organisation:** the transmission contract as a template, with the list of sub-processors and
   countries; an incident plan with the 15-day report; the impact study the SIC's circular asks for.
3. **The whiteboard's and the tutors' "observations" stay about knowledge, never about emotion.** The learner
   profile records what a learner knows and how they asked to be taught. Keep it that way in writing.
4. **Adults only, at first.**

### 7.2 What security reviews ask for

- **Universities in the US and Canada send the HECVAT,** EDUCAUSE's questionnaire, now version 4.1.6 and free to fill
  in. It covers security, privacy, accessibility and AI
  ([educause.edu](https://www.educause.edu/higher-education-community-vendor-assessment-toolkit)).
- **Companies ask for SOC 2 or ISO 27001.** *Third-party estimates:* a first SOC 2 year costs about US$15,000 to
  US$40,000 between a compliance tool and an auditor; a penetration test about US$5,000 to US$15,000.
- **What a small vendor shows before it can afford SOC 2** (common practice, not a rule): a completed HECVAT, a
  security overview, the sub-processor list, the processing agreement, the incident plan, one external penetration
  test, and its providers' own reports.
- **The weak answer in every questionnaire will be the self-run server.** The cloud providers' reports cover Amplify,
  Bedrock, Supabase, Deepgram and LiveKit. Nothing covers a server you administer alone.
- **In Colombia,** whether buyers ask for ISO 27001 or only the transmission contract is something no official source
  answers. Ask the first three prospects.

**Proposal:** no SOC 2 until a signed deal depends on it. Do the cheap parts with Milestones 0 and 2, and the rest as
Milestone 8.

### 7.3 Single sign-on

- **It costs nothing per customer to keep it in Better Auth,** whose SSO plugin handles OIDC and SAML per organisation
  and whose SCIM plugin handles provisioning. Hosted alternatives charge US$75 to US$125 per customer connection per
  month ([WorkOS](https://workos.com/pricing), [Clerk](https://clerk.com/pricing)).
- **Colombia's university federation, COLFIRE, is a full participant in eduGAIN**
  ([edugain.org](https://technical.edugain.org/status)). How a vendor joins it is pending verification against RENATA.
- **Vendors usually charge extra for SSO.** Including it is a small advantage with organisations.

### 7.4 Getting paid

| Route | Fact | Use |
|---|---|---|
| **Stripe** | **Colombia is not on Stripe's country list;** Brazil and Mexico are the only Latin American entries ([stripe.com/global](https://stripe.com/global)). Paying out to teachers across borders through Connect works only among the US, UK, EEA, Canada and Switzerland | Only with a US company |
| **A merchant of record** (it is the seller, and handles tax in each country) | Paddle: 5 % + US$0.50, and Colombia is not on its unsupported list ([paddle.com](https://www.paddle.com/pricing)). Polar and Creem pay out to Colombia. Lemon Squeezy takes no new accounts and closes on 31 March 2027 | **Selling your own courses to individuals anywhere,** from a Colombian company |
| **Colombian processors** | Wompi and ePayco (now DaviPay) charge about 2.65 % + COP 700 + IVA. Mercado Pago has split payments for marketplaces in Colombia | Colombian customers paying in pesos |
| **An invoice and a bank transfer** | | **Organisations.** It is how they pay anyway |

**None of the merchants of record was confirmed to pay third-party teachers, and Polar forbids it.** A marketplace
with payouts would need Mercado Pago's split payments or a US company with Stripe Connect: one more reason it is not
on the path.

**Tax, all for an accountant:**

- **IVA is 19 %.** The exclusion for education covers only establishments recognised as such by the government
  (Estatuto Tributario, art. 476 num. 5), which a software company is not. The same article excludes "computación en
  la nube"; whether the DIAN treats a learning platform sold as a service that way is pending verification against the
  DIAN's concepts. It decides whether a Colombian customer pays 19 % on top of your price.
- **Services exported to customers abroad are exempt** (art. 481 c), with documents to prove it.
- **Electronic invoicing** is how Colombian organisations, and every public body, expect to be billed.
- **Consumers have five business days to withdraw** from a distance sale, except for a service "cuya prestación haya
  comenzado con el acuerdo del consumidor" ([Ley 1480, art. 47](https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=44306)).
  A course the buyer has agreed to start fits the exception; record that agreement at checkout.

### 7.5 The company

- **No credit programme and no buyer found requires a US company** (§8.3). A Colombian S.A.S. can invoice Colombian
  organisations, apply for the credits, and sell abroad through a merchant of record. Its cost and time to register
  are pending verification against the Cámara de Comercio.
- **A US company buys three things:** Stripe, Stripe Atlas's perks (US$5,000 of AWS credits and others), and an
  easier contract with US universities. Atlas costs US$500 and then US$100 a year for the agent; Delaware's yearly tax
  is at least US$225 for a corporation or US$400 for an LLC
  ([stripe.com/atlas](https://stripe.com/atlas), [corp.delaware.gov](https://corp.delaware.gov/frtax/)).
- **And it brings two risks an accountant must weigh first.** A company whose day-to-day decisions are taken in
  Colombia is Colombian for tax whatever its papers say (Estatuto Tributario, art. 12-1), and a foreign company you
  control falls under Colombia's controlled-foreign-entity rules (art. 882). A single-owner US LLC with a foreign
  owner must also file Form 5472 every year, with a US$25,000 penalty for missing it
  ([irs.gov](https://www.irs.gov/instructions/i5472)).

**Proposal:** start with the S.A.S. alone. Add a US company when a US customer or Stripe is the thing in the way, and
only after an accountant has answered the two questions above.

## 8. The business questions

### 8.1 Is this a real opportunity, and for which buyer first?

**It is a real but narrow opportunity, and not the one first described.** A platform where universities and
professionals upload courses is, on its own, what dozens of funded companies already sell for US$7 a user a month, and
"AI helps you create the course" is bundled free in most of them (6.2). What is real is narrower: **courses for
technical skills, held to a written standard, with a teacher and practice that make the learner able to do the thing
alone.** That is worth paying for where someone is accountable for an outcome.

**The four shapes, and a fifth:**

| Shape | Buyer | Sales cycle | What they pay today | Competition | What must be built first |
|---|---|---|---|---|---|
| **A new Udemy** (open marketplace) | The learner, one sale at a time; teachers join if learners are there | None per sale, but learners have to be bought with marketing | The marketplace keeps 63 % of what it brings (Udemy) or 9.9 % + US$1 as a checkout (Hotmart) | Coursera and Udemy merged and still shrinking 3 % a year; Platzi and Hotmart in the region | Everything in the roadmap, plus payments, payouts, tax on others' sales, reviews, search, moderation, takedowns, and a marketing budget |
| **Corporate training** (a general LMS for HR) | HR or L&D | Weeks to a quarter for small companies; longer with procurement | US$7 to US$8 a user a month; UBITS about US$99 a user a year with a catalogue (press, undated) | Docebo, TalentLMS, UBITS, Crehana, Platzi Business, Udemy Business. All have AI tutors and authoring | Tenancy, SCORM in, SSO, reporting, a catalogue you don't have |
| **University** (replace or sit beside the LMS) | A vice-rectorate, an IT office, a purchasing committee | No sourced figure found; several terms in practice | US$3 to US$25 a student a year for the whole LMS. In Colombia's public purchasing data: Moodle hosting US$27,000 to US$153,000 a year, Canvas US$315,000 to US$551,000 at one institution ([datos.gov.co, SECOP II](https://www.datos.gov.co/resource/jbjy-vk9h.json)) | Moodle on 74 % of the region's institutions; tutors free from Google and Microsoft | Tenancy, LTI, gradebook, accessibility and security evidence |
| **An AI tutor layer through LTI** | A faculty or a programme, then the institution | The same committee, a smaller decision | No public price for an AI tutor in Colombia's purchasing data: a search of contracts since 2025 found none | OpenAI, Google, Anthropic and Microsoft are all inside Canvas or behind LTI already, some at no charge | Tenancy and LTI before anything is sold, and a reason to prefer it over a free one |
| **Your own academy, then the same thing for others** (technical courses with the learning layer) | First a learner or a team lead; then whoever runs technical training at a company, a bootcamp or a programme | Days for a learner, weeks for a team, a quarter for an organisation | US$200 to US$500 a seat a year for technical catalogues (Platzi Expert about US$206 to US$275, Codecademy US$300, Udemy Business US$360, O'Reilly US$499) | The same catalogues, which are broad and shallow where yours are few and deep | Milestone 0 for the first sale; tenancy for the first organisation |

**Proposal: the beachhead is the fifth shape.**

- **First buyer:** people and teams learning the technical skills your courses already teach, bought as seats in your
  own courses. No new product is needed, only Milestone 0. It proves or disproves, with money, that the loop is worth
  paying for, and it produces the evidence the next buyer will ask for: completion, retention, what learners could do
  unaided.
- **Second buyer, the product:** organisations in Spanish-speaking Latin America that train software people and own
  their material: technical training companies and bootcamps, the units that deliver technical programmes for
  universities and for government, and engineering teams at software companies. They bring a course; the platform
  holds it to the standard and gives it the teacher, the practice and the evidence.
- **Why there:** it is the one place where every asset counts at once. Code that is run and graded, a board that
  traces code, Spanish and English, an outcome somebody is measured on. Colombia alone reports 406,000 people working
  in software and IT and a shortfall of 83,000 (Fedesoft with MinTIC, reported by Forbes Colombia), and virtual
  enrolment in higher education grew 23 % in 2025 to 716,880 students
  ([SNIES](https://snies.mineducacion.gov.co/1778/articles-430063_recurso_7.pdf)).
- **Universities come third, through LTI,** once the first two have produced evidence. A pilot below a public
  entity's "mínima cuantía" (about US$13,500 for smaller entities in 2026) needs no supplier registry, and state
  universities contract under their own rules (Ley 30 de 1992, art. 93), so a first university pilot can be small.

**Two things I looked for and did not find, which you should know:**

- **No evidence that nearshore staffing firms pay for interview-readiness training** for their candidates. It is a
  plausible buyer for your interview courses and whiteboard interview mode, and it is unproven. It is worth five
  conversations before any building.
- **No published price for an AI tutor sold to a Latin American university or company.** The price has to be found by
  asking for it.

**What I would not build:**

1. **The open marketplace.** It needs learners before teachers and money before either. The incumbents are merging
   and shrinking, and their teachers' share is falling. If teachers ask to sell on the platform later, a checkout that
   takes a percentage can be added then; it is the last milestone, not the first.
2. **A general LMS for HR.** It is the commodity, and it would mean a SCORM player and a catalogue.
3. **An "AI tutor" as the thing sold.** Its price is heading to zero (6.3).
4. **A lab per customer course, more code languages, a LiveKit server of your own, mobile apps.**

### 8.2 Can it reach one million dollars a year?

**Yes on paper, by two paths that reinforce each other; not quickly, and not alone.** All of this is **Estimate**: the
prices are proposals set against the anchors in 6.1, the costs come from 8.4, and the volumes are what the
arithmetic requires, not a forecast.

**Path 1: your own academy.** US$240 a year for a learner, US$300 a seat for teams.

| | |
|---|---|
| For US$1M a year | About 4,200 paying learners at once, or 3,300 team seats |
| Cost of AI and voice | 2 spoken hours a month included (one with the voice teacher, one on the whiteboard) ≈ US$4.60 a learner a month at today's settings, about US$1.90 with the self-hosted voice: a gross margin of 77 % or 90 % at US$20 a month |
| What must be true | A way to reach learners (decision 3). A catalogue wide enough to keep a subscriber a year: a handful of courses is thin beside Platzi's 2,000. Enough of them stay |
| Realistic for one person | 100 to 300 learners in the first year: US$24,000 to US$72,000 |

**Path 2: organisations with their own courses.** US$10 an active learner a month, a US$250 monthly minimum, 1 spoken
hour a learner included and pooled across the organisation, more at US$4 an hour.

| | |
|---|---|
| For US$1M a year | About 8,300 active learners: 55 organisations of 150, or 28 of 300 |
| Cost of AI and voice | US$1.90 to US$2.70 a learner a month if every included hour is used: a gross margin of 73 to 81 % |
| What must be true | Organisations pay more than a plain LMS (US$7 to US$8) because completion or results improve, and you can show it. One person can win about one organisation a month once there is a reference customer. Organisations renew |
| Realistic for one person | 3 to 5 pilots in the first year at US$3,000 to US$6,000 each, becoming US$40,000 to US$90,000 a year; about 20 organisations by the end of the second year (about US$350,000); about 50 in the third or fourth |

**Path 3: universities through LTI.** A programme or faculty licence of US$15,000 to US$50,000 a year, set against
what they pay for the LMS itself.

| | |
|---|---|
| For US$1M a year | 20 to 65 institutions, out of 305 in Colombia |
| What must be true | LTI, a gradebook, accessibility and security evidence are built. A paid tutor wins against free ones from Google and Microsoft because it is tied to the course, the practice and the grade. Purchasing cycles are survived |
| Realistic for one person | Nothing in the first year; one or two paid pilots in the second |

**What the three have in common:**

- **None reaches US$1M inside two years on these numbers.** The honest range is the third to the fifth year, and only
  if one path finds a buyer that repeats.
- **The constraint is selling, not building.** Fifty organisations or 4,000 learners is a sales and marketing job that
  one developer cannot do beside the roadmap. Somewhere between US$150,000 and US$300,000 a year the business needs a
  second person who sells or supports, paid from revenue or from investment.
- **One large contract would change the timeline** (a programme operator, a large employer). It cannot be planned on.
- **The first year's purpose is the answer to one question:** who pays, for what, at what price. US$30,000 to
  US$100,000 of revenue from real buyers is a good first year and is worth more than the number.

**A services line can pay for the first year.** An audit of a course, or a course brought in and brought up to the
standard by you with the platform's tools, sells for a fee per course before any self-serve product exists. It doesn't
scale and it shouldn't be the business, but it funds the build, and every job is a look at what authors really have.

### 8.3 Cloud and AI credit programmes

Every programme page below was read on 2026-11-27. Amounts are in US dollars.

**The short answer:** a self-funded founder with a registered company, a website and a working product can get about
**US$30,000 of credits on services the platform already uses**, and about US$48,000 counting clouds it doesn't use.
The six-figure tiers all need an institutional investor or an accelerator. **Only AWS credits pay for Claude.** No
programme requires a US company.

| Programme | Self-funded | With an investor or accelerator | Colombian company | Pays for Claude | What you need |
|---|---|---|---|---|---|
| [AWS Activate](https://aws.amazon.com/startups/credits) | Founders: US$1,000, up to US$5,000 for some | Portfolio: up to US$200,000 with a provider's Org ID; more for AI startups by invitation | Yes; only AWS China is excluded | **Yes, on Bedrock** ([Activate terms](https://aws.amazon.com/activate/terms/) §1.2) | Website, a paid-plan AWS account, a professional email, an identity check. Founded within 10 years, before Series B |
| [Google for Startups Cloud](https://cloud.google.com/startup/benefits) | Start: up to US$2,000, one year | Scale: US$200,000 over two years; US$350,000 if Gemini is the product's foundation. Only institutional equity counts | Pending verification against Google's application form | **No**: "Third-party models are billed directly and are not covered" | Founded within 24 months, domain email, live website, a working product |
| [Microsoft for Startups](https://learn.microsoft.com/en-us/startups/standard-benefits/unlock-more-benefits) | US$200 on sign-up; US$5,000 after business verification; US$25,000 to US$150,000 unlocked by sustained Azure use | From US$100,000 with an investor's code | Pending verification against Microsoft's sign-up form | **No**: models "billed by third-party providers (including Anthropic)" are not eligible ([Microsoft](https://learn.microsoft.com/en-us/startups/build/getting-started/foundry-model-sponsorship-coverage)) | A registered legal entity, a new Azure account, a card |
| [Anthropic, Claude Startups](https://claude.com/programs/startups) | **Closed:** "Our current cohort is now full". When open, US$1,000 of API credit and a year of Claude Team | Up to US$100,000, "claimed through your VC" | Pending verification against Anthropic's credit terms | First-party API only | Wait for the next cohort |
| [Deepgram](https://deepgram.com/startup-program) | US$1,000 to start, plus the US$200 every account gets | Up to US$100,000 through partner investors | No restriction stated | n/a | In production or launching within 6 months |
| [ElevenLabs](https://elevenlabs.io/startup-grants) | 12 months of the Scale plan, 33 million characters | Fast track | "anywhere in the world" | n/a | Fewer than 25 staff, a business email. **Excludes "projects for children aged 18 or under"** |
| [LiveKit](https://livekit.com/startups) | US$23,000: a year of Scale, US$10,000 of cloud credits, US$7,000 of inference credits | | No restriction stated | No | "Incorporated, or actively incorporating", founders named on the website, under US$5M raised |
| [Cloudflare](https://www.cloudflare.com/forstartups/) | US$10,000 | US$100,000 or US$350,000 | No restriction stated | No | One application per company, ever |
| Supabase, GitHub, OpenAI | Nothing | Through a partner investor | | | |
| DeepSeek | No programme found | | | | |

**What the credits do and don't solve:**

- **Claude is the gap.** The whiteboard's model is the one cost that credits barely reach: AWS Founders is US$1,000,
  Anthropic's own programme is closed, and Google's and Microsoft's credits exclude it. Moving the whiteboard's Claude
  calls to Bedrock makes them payable with AWS credits; that is a code change in Didactra to test, not a given.
- **Voice is covered for a year.** LiveKit, Deepgram and ElevenLabs together cover the voice cost of a pilot.
  ElevenLabs' exclusion of products for people aged 18 or under matters if a school is ever a customer.
- **AWS pays only the difference on a later, larger award,** so taking Founders now loses nothing with AWS.
- **Stripe Atlas** (US$500, forms a US company) lists US$5,000 of AWS credits "for new users only"
  ([stripe.com/atlas/perks](https://stripe.com/atlas/perks)). Whether taking AWS Founders first forfeits it is
  pending verification against Stripe and AWS.
- **Google's Start tier has a clock:** the company must be under 24 months old.
- **An equity-free accelerator that is an AWS Activate Provider** would unlock the US$200,000 tier without giving up
  shares. None was confirmed open for a Colombian company today. AWS's Education Accelerator page offers "up to
  $100,000" and no equity, but still shows 2023–2024 dates; whether a cohort is open is pending verification against
  [startups.aws.com/programs/education-accelerator](https://startups.aws.com/programs/education-accelerator).

**Order to apply (Proposal):** decide on Stripe Atlas first; then AWS Founders; LiveKit while the whiteboard is still a
new project; Deepgram; Google Start if the company is under 24 months old and you would use it; ElevenLabs when voice
volume is about to grow, since its 12 months start on approval; Microsoft only if something will run on Azure;
Cloudflare last, because it is one application for the life of the company.

**One thing to check on your own bill.** Oracle's Always Free allowance for Ampere A1 is now "the first 1,500 OCPU
hours and 9,000 GB hours per month… equivalent to 2 OCPUs and 12 GB of memory"
([docs.oracle.com](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm), read
2026-11-27). The platform's documents describe the server as 4 cores and 24 GB. Whether the second half is billed or
kept under older terms is pending verification against your Oracle Cloud invoice.

### 8.4 What a learner costs in AI and voice

**Where the numbers come from.** The platform's own measurements, as recorded in its code and documents, priced at the
providers' list prices read on 2026-11-27. I did not query the production ledger (this task touches no database), and
with one real learner it could not give a typical month anyway. Before a price is quoted to a customer, export
Admin → Spend for your own heaviest month and check these against it.

**Provider prices (Fact, read 2026-11-27):**

| Provider | Price | Source |
|---|---|---|
| Claude Sonnet 5.5 | US$2 in, US$10 out, US$0.10 cached read, per million tokens | [platform.claude.com/docs/en/about-claude/pricing](https://platform.claude.com/docs/en/about-claude/pricing) |
| Claude Haiku 5.5 | US$0.10 in, US$0.50 out | same |
| Claude Opus 5.5 | US$4 in, US$20 out | same |
| Deepgram Flux speech-to-text, multilingual | US$0.0078 a minute (US$0.47 an hour) | [deepgram.com/pricing](https://deepgram.com/pricing) |
| Deepgram Flux text-to-speech | US$0.045 per 1,000 characters | same |
| Deepgram Aura-2 text-to-speech | US$0.030 per 1,000 characters | same |
| Deepgram Nova-3 multilingual | US$0.0058 a minute, a promotional price (was US$0.0092, the figure still in `lib/spend/charges.ts`) | same |
| LiveKit Cloud, Build | US$0: 5,000 WebRTC minutes, 5 concurrent sessions | [livekit.io/pricing](https://livekit.io/pricing) |
| LiveKit Cloud, Ship | US$50 a month: 150,000 WebRTC minutes, then US$0.0005 a minute; for a self-hosted agent, turn detection US$0.50 and adaptive interruption US$1.20 per 1,000 requests | same |

**What the platform has measured (Fact, from its own records):**

| Use | Measured cost | Where recorded |
|---|---|---|
| One hour on the whiteboard | About US$2.50: Claude Sonnet US$0.66, the voice about US$1.55, speech-to-text US$0.29 | Didactra `docs/m3-findings.md` §6 |
| One voice-teacher turn, the model only | About US$0.0025 (about 7,000 tokens in, 400 out, DeepSeek) | `lib/ai/quota.ts` |
| One lab-tutor turn | About US$0.005 at paid rates | `docs/ai-tutor.md` |
| One practice hint | About US$0.0006 | `lib/ai/quota.ts` |
| Drafting a lesson's skills | US$0.004 (DeepSeek) to US$0.10 (Opus) | `docs/practice.md` |
| Voicing a lesson | US$0.43 for 16 minutes with Deepgram; about US$6.50 for a 30,000-character lesson with ElevenLabs v4 | `docs/lesson-audio.md` |
| Captions | About US$0.07 for 15 minutes | `docs/lesson-audio.md` |

**Per hour of use (Estimate):**

| Use | Arithmetic | Per hour |
|---|---|---|
| Whiteboard, as configured | Measured US$2.50, plus LiveKit on the Ship plan: 120 participant minutes × US$0.0005 = US$0.06, and about 100 turns of turn detection and interruption ≈ US$0.17 | **about US$2.70** |
| Whiteboard with Aura-2 as the voice | Voice share × 0.030 ÷ 0.045 = US$1.03 | about US$2.20 |
| Whiteboard with the self-hosted voice | No voice share | about US$1.20 |
| Voice teacher in conversation | The teacher speaks about half the time: 4,500 words ≈ 27,000 characters × US$0.045 = US$1.22; an hour of listening with key terms US$0.55; 50 turns × US$0.0025 = US$0.13 | **about US$1.90** |
| Text only: hints, typed questions, practice | A few hundred calls a month | under US$0.50 a month |

Two things follow. **The voice, not the model, is the largest cost** of every spoken feature: text-to-speech is 60 to
65 % of an hour. And **a spoken hour costs US$1 to US$3**, which is far more than a learner costs any incumbent LMS.

**Per active learner per month (Estimate):**

| Learner | Use in a month | AI and voice cost |
|---|---|---|
| Reads and practises | Text features only | under US$0.50 |
| Light | 1 hour with the voice teacher | about US$2.50 |
| Typical, if the tutors are what they came for | 2 hours with the voice teacher, 2 on the whiteboard | about US$9 |
| Heavy | 10 hours on the whiteboard | about US$27 |

**What that means for pricing:**

- **Voice hours must be metered and included in a stated amount,** with more sold by the hour or capped. An
  "unlimited AI tutor" at a price a university pays per student would lose money on every engaged learner. Your rule of
  never capping Deepgram per day can stay for your own account; a customer's plan needs a monthly allowance per
  learner and a budget per organisation.
- **A price of US$20 to US$30 per active learner per month carries the typical learner** at a gross margin of 55 to
  70 %. Below about US$10 only the text features and a small voice allowance fit.
- **The cheapest lever is the voice.** The self-hosted voice already on the server takes the whiteboard to about
  US$1.20 an hour. Whether it sounds good enough for a paying learner is a listening test, not a calculation.
- **Authoring costs are per course, once,** and small beside a customer's fee: a 100-lesson course is US$0.40 to US$10
  to draft, and about US$90 to US$160 to voice with Deepgram (about US$650 with ElevenLabs v4).

## 9. Evolve or rebuild

**Proposal: evolve. Do not rebuild.**

**Why, from the code:**

- **Nothing in the data model assumes one author.** Course, module and lesson, the skill graph with its versions, tasks
  that follow a skill's key, a practice log that replays onto a new graph: none of it has to change shape for a second
  organisation. Tenancy is added beside it, not under it.
- **The two rules that must change are each in one place.** Who sees a course is `courseVisibleTo` in
  `lib/course-access.ts`, spread into 36 queries. Who may administer is about 100 `ADMIN` checks, but they sit in 11
  action files and one layout; replacing them with one function, `can(viewer, action, course)`, is mechanical work.
- **The parts that would take longest to rebuild are the ones that already work:** the practice engine and its proofs,
  the grader under gVisor, voice with interruption, context and memory, the spend ledger with reconciliation, the
  whiteboard contract. A rebuild spends most of a year arriving back here.
- **The usual reason to rebuild doesn't apply.** Platforms are rebuilt for tenancy when every table and query assumes a
  single owner and the data is already large. Here the data is small (your own courses and yourself), so adding an
  organisation column and back-filling it is a migration, not a rewrite.

**What carries over unchanged:** the course, lesson and practice models; `lk-core`, `lk-react`, `lk-practice`; the
grader; the voice teachers and their context; the spend ledger; the media pipeline; Didactra and its contract; the
interface in two languages.

**What must be redesigned:**

| Piece | Why | Size (Estimate, one developer) |
|---|---|---|
| Tenancy and roles | `Organization`, `Membership` with a role, `Course.organizationId`, slugs unique per organisation, settings and budgets per organisation, the `can()` function, the admin area scoped to an organisation | 4 to 6 weeks |
| The import path | The parser moves from `scripts/` into `lib/`; a validator with messages and locations; upload in the browser; notebooks stored instead of fetched; a manifest instead of regular expressions (section 4) | 4 to 6 weeks for the platform's own format, more per added format |
| Course versions | A published version is a snapshot; edits go to a draft; publishing is an act with a diff | 3 to 4 weeks |
| The AI model layer | Paid keys only for learner data, no free tier; model calls in the spend ledger; budgets per organisation and allowances per learner in place of global daily caps | 2 to 3 weeks |
| Where the services run | The learning service, the worker and Didactra's page and agent are stateless and can run as containers anywhere; the grader needs a host that allows gVisor; the lab stays on a server of its own and becomes an add-on | 2 to 4 weeks, when a contract needs it |
| Sign-in | Email and Microsoft beside Google. Better Auth, already in use, has an SSO plugin that connects each organisation to its own OIDC or SAML 2.0 identity provider, with domain verification and organisation membership ([better-auth.com/docs/plugins/sso](https://www.better-auth.com/docs/plugins/sso), read 2026-11-27), so SSO is configuration and testing rather than a new subsystem | 1 to 2 weeks; SSO with the first buyer that asks |
| Tests and CI | There are none. Before other people's courses and money depend on it: tests for access, roles, import and billing, run on every push | 2 to 3 weeks to start, then continuous |

**What a rebuild would cost against what it would buy.** *Estimate:* six to nine months for one developer to reach
today's features on a new multi-tenant base, with no customer able to see a difference at the end. It would buy a
cleaner schema and a chance to leave Amplify's 28-second limit. Both can be had by evolving: the schema by migration,
the limit by moving the app's host later (the voice teachers already avoid it by running on the learning service).
The redesign list above is about four to six months of work in total, and each piece ships something a customer uses.

**The one thing I would separate, not rebuild:** the lab. It is the only part built for one course, it is the most
expensive to isolate safely for strangers' code, and most customers' courses will not need notebooks. Keep it for your
own courses and offer it as an add-on, per course, once a customer pays for it.

## 10. Decisions that are yours

In the order they block work.

| # | Decision | Options | My proposal | Blocks |
|---|---|---|---|---|
| 1 | **The beachhead** | (a) Your own courses first, then organisations that train software people; (b) universities first, through LTI; (c) a marketplace; (d) a general LMS for companies | (a) | Everything |
| 2 | **Will you sell your own courses, and which first?** | Interview readiness, TypeScript and NestJS, SRE, LangChain; to individuals, to teams, or both | Yes: the interview courses to individuals and one technical course to a team, as the first test of price | Milestone 0's offer |
| 3 | **Who can you reach in the next month?** | People who run training at software companies, bootcamps, university programmes; staffing firms | Ten conversations before building past Milestone 0. I need your list to plan them | The pilot |
| 4 | **Your time and money** | Full time or beside other work; how many months without revenue; open to an accelerator or investor, or not | It changes the roadmap's dates and whether the six-figure credit tiers are reachable | The timeline; §8.3 |
| 5 | **Services in the first year** | Sell audits and course conversions done by you, or product only | Yes, with a limit on hours, because it pays and teaches | Milestone 1's offer |
| 6 | **Who pays for the AI** | Included without limit; included up to an allowance with more sold by the hour; billed at cost | An allowance in every plan, more by the hour. Your "never cap Deepgram" rule stays for your own account only | Milestone 0 |
| 7 | **The voice for paying learners** | Deepgram Flux (US$1.22 of each spoken hour); Aura-2; the self-hosted voice (no fee) | A listening test with three outsiders decides. It is the largest cost lever | Pricing |
| 8 | **Free-tier Gemini and DeepSeek for customers' data** | Keep both; drop the free tier; drop both for organisations | Drop the free tier for all learner data. Offer organisations a choice that excludes DeepSeek | Milestone 0; §7 |
| 9 | **Claude through Bedrock for the whiteboard** | Stay on Anthropic's API; move to Bedrock so AWS credits pay for it | Test Bedrock in Didactra: same model, latency and caching measured, before deciding | Credits |
| 10 | **The standard** | Adopt the six groups of §5.2; a lesson below the bar is flagged or blocked (already open in `docs/teaching-method.md` §11) | Adopt; flag by default, and let each organisation choose what blocks | Milestone 1 |
| 11 | **Audit first or organisations first** | Milestone 1 then 2, or 2 then 1 | The audit first unless a pilot customer is waiting | The next month |
| 12 | **Notebooks and the lab for customers** | Readings, video and practice only at first; or notebooks too | Not at first | Milestone 3 |
| 13 | **Learners under 18** | Adults only; or schools too | Adults only, stated in the terms. It simplifies consent, and ElevenLabs' grant excludes products for under-18s | Milestone 0 |
| 14 | **One brand or two** | Academia del Código for both your academy and the platform sold to organisations; or a separate name for the platform | Decide before the first organisation's pilot; it affects domains, LTI registration and the contract | Milestone 2 |
| 15 | **The company** | A Colombian S.A.S. only; or also a US company through Stripe Atlas | The S.A.S. now. A US company later, after an accountant has answered on tax residence and the controlled-foreign-entity rules (§7.5) | Invoicing; credits; Stripe |
| 16 | **How individuals pay** | A merchant of record (Paddle, Polar, Creem) from the Colombian company; a Colombian processor; Stripe through a US company | A merchant of record for individuals, invoices for organisations | Milestone 0 |
| 17 | **A lawyer and an accountant, before the first contract** | | A few hours of each on: the transmission contract, voice as sensitive data, minors, IVA on the platform's fee, withholding | The pilot agreement |

## 11. Facts pending verification

Each is used somewhere above and could change a number or a step. None changes a verdict.

**About the platform**

- What a real learner costs in a month: pending verification against an export of Admin → Spend. The figures in §8.4
  are the platform's recorded measurements, not a population.
- What is backed up and for how long: pending verification against your Supabase project's plan.
- Whether the Oracle server's second 2 cores and 12 GB are billed: pending verification against your Oracle Cloud
  invoice.
- Whether Claude through Bedrock behaves the same in Didactra (latency, caching): pending verification against a
  test run.

**Prices and market**

- Coursera for Teams' US list price: pending verification against Coursera's US pricing page (the page served a
  price for another region).
- Udemy's subscription pool falling 25 % → 20 % → 17.5 % → 15 %: the 15 % is in Udemy's Promotions Policy; the
  earlier steps are pending verification against Udemy's 2023 notice to instructors.
- Canvas at US$24.13 per student: pending verification against the purchase record it was quoted from.
- 360Learning's and Pluralsight's team prices: pending verification against each vendor's pricing page.
- UBITS at about US$99 a user a year: pending verification against UBITS; it is an undated press figure.
- Platzi's US dollar list price and its price per seat for groups: pending verification against platzi.com.
- The reported US$13 million a year for ChatGPT Edu at one US university system: pending verification against that
  system's own announcement.
- Colombia's 406,000 software and IT workers and 83,000 shortfall: pending verification against Fedesoft's own report
  (read in Forbes Colombia).
- Penseum's 1.6 million learners is the company's own claim.
- How long a university takes to buy: no sourced figure was found.

**Formats**

- 1EdTech's membership dues: pending verification against a quote from 1EdTech.
- Whether Blackboard's six-site default applies to a tool that only uses LTI, and whether Blackboard and Brightspace
  allow the microphone inside the launch frame: pending verification against Blackboard's and D2L's documentation.
- The Moodle documentation pages were read through a summarising reader, because docs.moodle.org refused the direct
  one: their wording is pending verification against docs.moodle.org.
- ADL's own statement of SCORM's status: pending verification against adlnet.gov.
- Whether `ltijs` version 7 runs on Postgres: pending verification against the ltijs documentation.

**The standard and accessibility**

- Whether Quality Matters licenses its rubric to software vendors: pending verification against Quality Matters, in
  writing.
- That Quality Matters' Seventh Edition totals 101 points with 22 three-point standards: a count made from its public
  sheet; pending verification against Quality Matters.
- Whether Colombia's Resolución 1519 de 2020 reaches a private vendor through its university customers: pending
  verification against a MinTIC or Función Pública concept.

**Credits**

- Whether Colombia is on Google's and Microsoft's sign-up country lists: pending verification against each
  application form.
- Whether AWS Founders credits forfeit Stripe Atlas's "new users only" AWS offer: pending verification against Stripe
  and AWS.
- Whether AWS's Education Accelerator has an open cohort: pending verification against its programme page.
- The expiry, country and incorporation rules of Anthropic's credits: pending verification against Anthropic's
  credit terms.

**Law, tax and providers**

- Whether a voice that is transcribed and not used to identify anyone is biometric data in Colombia: pending
  verification against the SIC's concepts.
- Whether the SIC's list of adequate countries changed after the 2022 Título V: pending verification against the SIC.
- The status of the bill reforming Ley 1581 and of the AI bills: pending verification against the Gaceta del Congreso.
- Whether the DIAN treats a learning platform sold as a service as "computación en la nube", excluded from IVA:
  pending verification against the DIAN's concepts.
- The withholding rates on your invoices and on your payments to foreign providers: pending verification against the
  DIAN.
- The cost and time to register an S.A.S.: pending verification against the Cámara de Comercio de Bogotá.
- The EU AI Act's exception for narrow tasks (art. 6(3)) and a provider's duties, and the GDPR articles on scope and
  processors: pending verification against EUR-Lex, which refused automated reading.
- ElevenLabs' use of customer data for training, and DeepSeek's and the free Gemini tier's terms: pending
  verification against each provider's terms.
- What opting out of Deepgram's improvement programme does to its price: pending verification against Deepgram's
  pricing page.
- Fees at Wompi, Mercado Pago, PayU and Polar, and whether Paddle allows selling other people's courses: pending
  verification against each provider's pricing and acceptable-use pages.
- SOC 2 and penetration-test prices are third-party estimates: pending verification against quotes.
- How a vendor joins COLFIRE: pending verification against RENATA.

## Sources

The code and documents of this repository and of `16-didactra`, as cited inline. Web sources are linked where they
are used, each read on 2026-11-27. The seven research files behind sections 4 to 8 are in [research/](research/),
each with every source it read and a list of what it could not verify:

| File | Behind |
|---|---|
| [formats](research/2026-11-27-formats.md) | §4 |
| [quality and accessibility](research/2026-11-27-quality-accessibility.md) | §5.4, §7.1 |
| [market and pricing](research/2026-11-27-market-pricing.md) | §6.1 |
| [AI competitors](research/2026-11-27-ai-competitors.md) | §6.2, §6.3 |
| [Latin America and Colombia](research/2026-11-27-latam-market.md) | §6, §8.1 |
| [credit programmes](research/2026-11-27-credits.md) | §8.3 |
| [law, security and payments](research/2026-11-27-legal-security-payments.md) | §7 |

They were written by research agents and are longer and rougher than this document. Where one of them and this
document differ, the research file's own "not verified" list says how far to trust the point.

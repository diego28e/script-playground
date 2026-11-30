# Product roadmap: the order to build and sell in

Written 2026-11-27. A plan: nothing in it is built. It extends `docs/marketplace-roadmap.md` (2026-11-24) and follows
the conclusions of [product-strategy.md](product-strategy.md). Section numbers such as "strategy §4" point there.

## Summary

- **The first outside payment needs no new product, only Milestone 0:** a team or a cohort buys seats in a course you
  already have, on an invoice. Private courses with an access list exist today. What is missing is what makes it safe
  to charge: paid model keys, an allowance per learner, a correct privacy policy, the whiteboard open to learners, and
  backups. **About 3 to 4 weeks.**
- **The first organisation paying to run its own course needs Milestones 0 and 2,** with you importing their course
  for them the first time. **About 8 to 10 weeks from the start.**
- **Self-serve upload, billing and the audit follow,** in that order of need. LTI, course generation and the standards
  come after there are customers to ask for them.
- **What changed from the earlier roadmap:** its Stage 3, the marketplace with payments and payouts, is no longer on the
  path (strategy §8.1). Its Stage 1 and Stage 2 are here as Milestones 2 to 5, with tenancy first because every later
  piece depends on it, and the audit added because it is what you asked for and what a buyer can see in a first meeting.
- **All durations are Estimates** for one developer who is also selling. They are elapsed weeks, and they assume the
  pace of the last month holds.

| # | Milestone | A user can | Needs | Unlocks | Estimate |
|---|---|---|---|---|---|
| 0 | Ready to charge | Take one of your courses as a paying outsider, with the tutors and the whiteboard, inside an allowance | | **★ The first outside payment:** seats in your own courses | 3–4 weeks |
| 1 | The audit, on your own courses | Run the quality audit on a course and act on its findings | 0 | A paid or free audit of an outsider's course, done by you | 3–4 weeks |
| 2 | Organisations and roles | Run an organisation: invite authors, instructors and learners, and see only its own courses, people and spend | 0 | **★ The first organisation on a paid pilot,** with you importing its course | 4–6 weeks |
| 3 | Bring a course in | Upload a course, read what was understood, fix it, publish a version | 2 | Authors who never touch a terminal; a second and third organisation without your hands | 8–12 weeks, in two parts |
| 4 | Usage, budgets and billing | See and cap what the organisation spends; pay by card or invoice | 2 | More than a handful of organisations; a published price | 3–4 weeks |
| 5 | The instructor's view | Follow a cohort, read a gradebook, issue certificates | 2 | Corporate training buyers; renewals | 4–6 weeks |
| 6 | Inside the customer's LMS | Launch a course and its tutors from Moodle or Canvas; sign in with the organisation's own accounts | 2, 5 | Universities; companies with single sign-on | 6–8 weeks |
| 7 | Generate a course | Build a course from a brief, approving each stage | 1, 3 | Organisations with expertise and no course | 6–8 weeks |
| 8 | Evidence for buyers | Hand procurement a security and accessibility file | all | US universities; enterprises | 4–6 weeks, plus outside costs |
| 9 | Standards in and out | Report completion to a corporate LMS; bring in question banks and LMS exports | 3 | Whoever asks for it | 4–8 weeks, on demand |

Milestones 1 and 2 can be swapped. Do the audit first if the next month is for your own courses; do organisations
first if a pilot customer is already waiting.

## Milestone 0: ready to charge ★

**When it ships:** someone outside buys seats in a course you already have. Their learners sign in, read, practise,
talk to the voice teacher and take a whiteboard lesson. Nobody can spend more than their allowance, and you can show
what each learner cost.

**Build:**

- **Paid model keys for everything a learner's text or voice reaches.** No free-tier Gemini for learner data
  (`lib/ai/quota.ts` exists to stay inside a free tier). Decide whether DeepSeek stays for paying customers
  (strategy §7).
- **Model calls in the spend ledger,** beside the voice providers, with the course and the learner
  (`ProviderCharge`, `docs/voice-spend.md`).
- **An allowance per learner per month** for spoken hours and whiteboard hours, checked before a session starts and
  shown to the learner. A message when it runs out that says when it renews.
- **The whiteboard for enrolled learners,** behind a switch per course (`boardAllowed` in `lib/board/offer.ts` is
  admins only), on a paid LiveKit plan.
- **Sign-in with email or Microsoft** beside Google.
- **A privacy policy and terms that describe the product as it is:** voice, transcripts, the learner profile, every
  provider that receives data. Consent before the first voice session. A way to ask for deletion and for a copy.
- **Backups off the server, monitoring with alerts, and one restore that has been tried.**

**Business steps beside it:**

- Decide the company form and register it (strategy §7 and §10).
- Apply for credits in the order of strategy §8.3.
- Write the one-page offer: which course, how many seats, how long, what it costs, what the learner gets.
- Find the first buyer: ten conversations with people who train engineers.

**Verified by:**

- A learner who is not an admin completes a lesson, a voice conversation and a whiteboard session in production.
- A learner at their limit is stopped with the right message, and the next month starts them again.
- Admin → Spend shows that learner's month: voice, model and whiteboard, each traced to a provider record.
- The database is restored from a backup onto a clean machine and the platform starts on it.
- An invoice is issued and paid.

**Unlocks:** a team lead, a bootcamp or an individual buying your courses. No tenancy is needed: a private course and
its list are enough for one buyer at a time.

## Milestone 1: the audit, on your own courses

**When it ships:** you choose a course and a standard, see the price, run the audit, and get the report of strategy
§5.2: the state of the course, findings with quotes and proposed fixes, and the alignment map. You audit your own courses first.

**Build:**

- The standard as data: the six groups, each item with its kind (measured, judged, for a person), its source and its
  default severity.
- The measured checks, starting with the ones the importer already half-knows (objectives, times, sections) and the
  ones the grader makes possible (a code block's output against a real run).
- The judged checks: one model call per lesson against the checklist, quotes required.
- The report page in Admin, and a PDF.
- Until Milestone 3 gives courses versions, an accepted fix is exported as a patch for the course's own repository.

**Needs:** Milestone 0's ledger, so an audit shows its cost.

**Verified by:** the rule already written in `docs/teaching-method.md` §9A. On the TypeScript modules you have judged
by hand, the audit agrees with you on at least 90 % of items, on a held-out set frozen before the run. Results are
recorded with the date, the model and the cost.

**Business step beside it:** offer an audit of one module to five organisations, free, done by you from files they
send. It is the pricing test for the audit as a product, and the easiest first meeting.

**Unlocks:** an audit sold as a service before any outsider can log in. It also gives the strategy's central claim,
that the platform holds courses to a standard, something a buyer can read.

## Milestone 2: organisations and roles ★

**When it ships:** an organisation exists on the platform. Its owner invites people as author, reviewer, instructor or
learner. Each sees what their role allows, within their organisation only. The first organisation's course is imported
by you, into their organisation, with the existing script.

**Build:**

- `Organization`, `Membership` with a role, `Course.organizationId`, course slugs unique within an organisation.
- One function that answers "may this person do this to this course", replacing the `ADMIN` checks in the 11 action
  files; `courseVisibleTo` gains the organisation.
- The admin area scoped to an organisation: its courses, practice, audio, videos and spend.
- Settings per organisation (voices, switches) where `PlatformSetting` is global today.
- Your own academy becomes the first organisation, so you use what customers use.
- **The first automated tests and a CI run:** for every action, that a member of organisation A cannot read or change
  anything of organisation B.

**Needs:** Milestone 0.

**Verified by:** the isolation tests, green on every push. Two organisations in production with different courses,
members and spend, and a person who belongs to both.

**Business steps beside it:**

- A pilot agreement: three months, a fixed fee, a named course, a number of learners, what counts as success.
- A data-processing agreement and a list of sub-processors, ready to sign (strategy §7).

**Unlocks:** the first organisation paying to run its own course. Their authors cannot upload yet, so this works for
one or two customers, with you as the import service.

## Milestone 3: bring a course in

**When it ships:** an author uploads a course in the browser and reaches a published version without you.

**Part A, the package and its versions (4–6 weeks):**

- The course package of strategy §4: a manifest, stable identities for lessons, the validator with messages and
  locations. The parser moves from `scripts/import-course.ts` into `lib/`, so the script and the upload share it.
- Upload of a zip. The preview of strategy §5.1. Nothing is saved until the author confirms.
- Notebooks stored at import, not fetched from GitHub.
- Versions: a draft beside the published course, a diff, publish and roll back.
- An editor for a lesson's text, enough to fix what the validator finds.
- A template package that passes the validator, with one lesson of each kind.

**Part B, documents, slides, PDF and video (4–6 weeks):**

- Conversion to the package, with what the model inferred marked as proposed.
- Video with captions made on upload, which the media pipeline already does for admins.

**Needs:** Milestone 2.

**Verified by:** a person who has never seen the platform uploads a real course from Word and PowerPoint files, fixes
what is reported, publishes it to five learners, and those learners get practice drafted from it, with no message to
you. The existing courses import through the new path with the same result as the script.

**Unlocks:** training companies and departments whose courses live in documents and slides, which is most of them.

## Milestone 4: usage, budgets and billing

**When it ships:** an organisation's owner sees this month's active learners, spoken hours and cost against the plan,
sets a cap, and pays by card or invoice.

**Build:**

- A budget per organisation that the drafting, audio, tutor and whiteboard features respect; the allowance of
  Milestone 0 becomes the plan's.
- The usage page for the owner.
- Plans and invoices through the payment provider chosen in strategy §7.

**Needs:** Milestone 2 and the ledger.

**Verified by:** a test organisation reaches its cap and every feature stops with a clear message while reading and
practice go on. An invoice matches the ledger to the cent.

**Business step beside it:** the pricing test. Two prices offered to comparable prospects, and what each said.

**Unlocks:** a public price page and customers you never spoke to.

## Milestone 5: the instructor's view

**When it ships:** an instructor opens a cohort and sees who started, who is behind, which skills the cohort fails,
and each learner's grades; a learner who finishes gets a certificate with a link that verifies it.

**Build:** cohorts with dates; the progress and struggle views (the practice engine already knows which skills fail);
a graded assessment per module using `lk-core`'s attempts and rubrics; a gradebook with export; certificates.

**Needs:** Milestone 2.

**Verified by:** an instructor with 20 real learners answers "who needs help this week, and with what" from the page
alone.

**Unlocks:** the corporate training buyer, who buys on completion and evidence, and the renewal conversation.

## Milestone 6: inside the customer's LMS

**When it ships:** a teacher adds one of the platform's lessons to a Moodle or Canvas course; a student clicks it and
is in, with no second account; the grade goes back to the LMS gradebook. An organisation signs in with its own
identity provider.

**Build:** LTI 1.3 as a tool (launch, deep linking, grades, roster) and single sign-on per organisation (strategy §4
and §9).

**Needs:** Milestones 2 and 5.

**Verified by:** the launch, the grade and the roster working against a Moodle and a Canvas test site, and the
whiteboard's microphone working from inside each.

**Unlocks:** universities, without asking them to leave their LMS.

## Milestone 7: generate a course

**When it ships:** the workflow of strategy §5.3, each stage approved by a person.

**Needs:** Milestones 1 and 3.

**Verified by:** a subject expert who is not a course designer produces a module that passes the audit, and says which
stages saved them time and which they rewrote.

**Unlocks:** organisations with knowledge and no course.

## Milestone 8: evidence for buyers

**When it ships:** a procurement officer receives one file: the security overview, the completed questionnaire, the
penetration test summary, the accessibility conformance report, the processing agreement, the sub-processors, the
uptime history.

**Build and buy:** the services off the single server; an accessibility audit and its fixes; a penetration test;
the documents.

**Needs:** everything before it to be stable. Its cheap parts are in Milestones 0 and 2 already.

**Unlocks:** US universities and enterprises. Do it when one of them is in a real conversation, not before.

## Milestone 9: standards in and out

Built one piece at a time, each when a customer needs it: a small SCORM package that launches a course from a
corporate LMS and reports completion; xAPI statements to a customer's record store; question banks in from QTI and
Moodle formats; a course in from a Moodle backup or a Common Cartridge (strategy §4).

## Not on the roadmap

- **An open marketplace with payouts.** Strategy §8.1.
- **A SCORM player.** It would make the platform a general LMS, which is the commodity (strategy §4).
- **A lab per course.** The lab stays yours until a customer pays for one.
- **More code languages.** Python and TypeScript cover the beachhead.
- **A LiveKit server of your own, and mobile apps.**

## The first twelve weeks

| Weeks | Build | Sell |
|---|---|---|
| 1–4 | Milestone 0 | Company registered; credits applied for; ten conversations; the one-page offer |
| 5–8 | Milestone 1, or Milestone 2 if a pilot is waiting | The first seats sold; five free module audits offered |
| 9–12 | The other of 1 and 2 | The pilot agreement signed with one organisation |

By week 12 the questions that decide everything after it have answers from real buyers: who pays, for what, and how
much. Milestones 3 onward should be re-ordered by those answers.

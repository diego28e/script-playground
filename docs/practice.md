# Practice engine (milestone 10)

Spaced, adaptive practice of the course's skills, a few minutes a day, on the platform. The planning is
`@intellectif/lk-practice` (0.4.0): per skill and learner it keeps a memory (FSRS-7), an ability per stage and a stage
on a ladder, over a prerequisite graph, as pure functions of a replayable log. It never calls a model or a clock: the
platform supplies the graph, the tasks, the grades and the time, and stores the log.

## Decisions (interview, 2026-11-06)

| Question | Decision |
|---|---|
| Where learners practise | A **Today's practice** page on academiadelcodigo.com: tasks in the page, code in an editor there, graded on the server. Any device, no lab needed. |
| The skill graph | **Drafted by a model from each lesson's objectives; an admin reviews and approves it** before learners see it. |
| Task kinds | **Code tasks with tests**, **recall questions** (multiple choice, fill in the blank, predict the output) and **debug a broken snippet**. "Explain in your words" waited for speech-to-text: it's built now, dictated or typed (below). |
| Session | **A short daily set**, about 10 to 15 minutes: what is due first, then a few new skills, then "done for today". |
| Where code runs | **A grader service on the lab server**: each answer in a throwaway container with no network and capped CPU, memory, processes and time. The platform calls it over HTTPS with a shared secret. |
| When a skill enters practice | **When its lesson is completed** (Mark as complete), and when the tutor's "practise this in a few days" names it. |
| When tasks are written | **A pool per skill, written and proven ahead of time, topped up** in the background when it runs low. |
| What brings learners back | **A due badge** in the header, **a streak** (days with the daily set done) and **a progress map** (each skill's stage and next review). |

## The skill graph

- **Drafting.** For each lesson, a model reads the objectives, the lesson's text (an interview-challenge lesson as its
  problem, reference solution and model answers, without the setup, up to 35,000 characters) and the course outline. It proposes
  skills: an id, a label and description in Spanish and English, `knowledge` (declarative or procedural), the task
  forms that fit, and a criteria hint for graders. It also proposes prerequisite edges to skills of earlier lessons,
  `hard` or `soft`. Skills are small and checkable ("read an environment variable with a default", not "configuration").
- **Review.** An admin page lists each lesson's proposed skills and edges. The admin edits, merges, deletes, adds and
  approves. Approving publishes a new graph version (`<course>@<n>`), checked with `validateGraph`.
- **Changes.** A new version keeps learners' history: their state is rebuilt from the log against it (`replay`).
- **Missing prerequisites.** When a learner fails a skill twice in a row, lk-practice can test a model's guess at a
  prerequisite the graph lacks with short probes. Only a confirmed one becomes a soft edge, and the admin decides
  whether to keep it (`prerequisiteReport`). This comes last in the milestone.

## Tasks

All tasks are in the learner's platform language (generated in Spanish and English together). Code runs as plain
Python with the course's packages and no network: no real model calls, and LangChain tasks use its fake chat models.

| Kind | What the learner does | How it's graded | Proof before a learner sees it |
|---|---|---|---|
| Recall: multiple choice, fill in the blank | Picks or types an answer | Instantly, against the key | A second model answers it blind and must match the key |
| Recall: predict the output | Says what a snippet prints | Instantly, against the key | The grader runs the snippet and must print the key |
| Code | Writes a small function or block | Tests, in the grader | The reference solution passes, a wrong solution fails |
| Debug | Fixes a broken snippet | Tests, in the grader | The broken snippet fails, the reference passes |
| Explain | Explains an idea, dictated or typed | A model, against the task's rubric | An expert's blind answer passes, a weak one fails |

- **The pool.** Each skill keeps a pool of proven tasks per stage and difficulty (lk-practice's `generationRequest`,
  `checkCandidates`, `admitCandidate`). When a skill's pool runs low, a background job writes more. Generation uses
  the free Gemini models within their quota, at quiet hours first; learners never wait for a model.
- **Feedback.** Each task carries a short explanation and, for code, the tests' names. After a wrong answer the
  learner sees what failed and the explanation, and can open the lesson. No live model call.

## A session

- **The plan.** lk-practice's `plan` picks the targets: due reviews first, then stage-ups, then new skills in
  prerequisite order. The budget is about 8 targets a day, with at most 3 new skills; a large backlog holds new skills
  back. Each target gets a proven task from the pool at the learner's difficulty, about 85% expected success.
- **Recording.** Each answer becomes evidence (`record`). The new state and the appended log entries are saved in
  one transaction. The answer time matters: fast is easy, slow is hard.
- **Done for today.** When the set is done, the page says so and offers "a few more". Extra tasks move ability, not
  the schedule: one sitting is one review.
- **Entry.** Completing a lesson adds its skills to the learner's focus set; they appear as new skills in the next
  session. A tutor practice request names a skill in words: the platform matches it to a graph skill and adds it.

## Habit

- **The due badge** in the header: practice due today, from the stored state (no model call).
- **The streak:** days in a row with the daily set done, in the learner's own time zone.
- **The progress map:** every skill by module, with its status (locked, ready, learning, reviewing, mastered), stage
  and next review, from lk-practice's `status`.

## Where it runs

| Part | Where |
|---|---|
| Graph, pool, log, learner state | The platform's database (new tables) |
| Planning and recording (lk-practice) | The platform's server code. lk-practice needs Node.js 24: checked first; if Amplify's runtime is older, these run in the learning service on the lab server (Node 24), which the platform calls |
| Task generation and its proofs | A background job: the generation through the platform's AI chain, the proofs through the grader |
| Grading code | The grader service on the lab server, behind nginx at `lab.academiadelcodigo.com`, with a shared secret |

## Build order

1. Tables, graph drafting and the admin review page; the Node.js 24 check.
2. The grader service (local, then the server), its sandbox limits and its tests.
3. Task generation with the proof gate, and the pool top-up job.
4. The practice page: plan, tasks (editor for code, inputs for recall), grading, feedback, done for today.
5. Entry from lesson completion and the tutor's requests; the due badge, streak and progress map.
6. Missing-prerequisite discovery.

Deploying: a migration, the platform, and on the server the grader service and an nginx route, step by step at the
end of the phases that need them.

## Built so far

| Part | Where | Status |
|---|---|---|
| Graph tables: skills, prerequisites, lesson review, published versions | migration `add_practice_graph` (`practice_skill`, `practice_skill_edge`, `practice_lesson_draft`, `skill_graph_version`) | Built, local |
| An authoring share of the AI quota, so admins' drafting never takes learners' requests | `lib/ai/quota.ts` (`AUTHORING`: 100 a day on each Flash-Lite model, 300 on DeepSeek, none on the two Flash models) | Built, local |
| Drafting a lesson's skills | `lib/practice/draft.ts` | Built and tried (below) |
| Publishing a version, checked by lk-practice | `lib/practice/graph.ts` | Built and tried (below) |
| Admin page: draft, edit, prerequisites, approve, publish | `/admin/practice` (`actions/practice.ts`, `components/admin/practice-graph.tsx`) | Deployed (Amplify job 58) |
| The grader on the lab server, and the platform's client for it | `infra/lab/grader` (`server.mjs`, `harness.py`), `lib/practice/grader.ts`, `pnpm grader:check` | Built and tried locally (below) |
| Practice tasks: writing, the proof gate, the pool, and the admin view | `lib/practice/tasks.ts`, `lib/practice/config.ts`, migration `add_practice_tasks` (`practice_task`), the skill cards' Tasks panel and "Write N missing tasks" on `/admin/practice` | Deployed (Amplify job 62) |
| Today's practice for learners: state and log, the daily set, grading, retries on code, a few more | `lib/practice/learner.ts`, `actions/practice-learner.ts`, `/practice/<course>` (`components/practice/practice-today.tsx`), migrations `add_practice_learners` and `rescale_task_difficulty`; a "Practise today" button on the course page | Deployed (Amplify job 63) |
| Entry from the tutor's requests; the due badge, streak and progress map; a `/practice` index | `lib/practice/learner.ts` (`focusSkills`, `practiceDue`, `practiceStreak`, `progressMap`), `components/practice/practice-nav-link.tsx`, `/practice`, `/practice/<course>/map` | Deployed (Amplify job 64) |
| Missing prerequisites: diagnosis, probes, the learner's own graph, the admin's Discovered view | `lib/practice/discovery.ts`, `lib/practice/learner.ts` (`loadLearner`, `composeLearnerGraph`), migration `add_practice_discovery` (`practice_diagnosis`, `practice_found_skill`, `practice_discovered_edge`, `practice_learner.extensions`), `components/admin/practice-discoveries.tsx` | Deployed (Amplify job 65) |
| TypeScript practice: the course's language, the TypeScript sandbox and harness, tasks and scratchbook in TypeScript; the widgets one at a time | `lib/practice/language.ts`, `infra/lab/grader/` (`harness-ts.mjs`, `ts-sandbox/`, `server.mjs`), `lib/practice/tasks.ts`, `components/practice/` (`scratchbook.tsx`, `widgets.ts`, `practice-coach.tsx`), migration `course_practice_language` ("Languages") | Built and tried locally |
| Going back to earlier tasks; hints by DeepSeek; editing a task by hand or with a model | `components/practice/practice-today.tsx`, `lib/practice/hints.ts`, `lib/practice/tasks.ts` (`aiEditTask`, `saveTaskEdit`), `components/admin/practice-task-editor.tsx`, migration `add_practice_hints` (`practice_hint`, `practice_task.editedFromId`) | Built and tried locally (below) |
| Bulk work written by a Claude Code scheduled task: the authoring API, its token, the job runner, the admin's choice | `lib/practice/authoring.ts`, `app/api/authoring/next` and `/submit`, `lib/practice/claude-code.ts`, `.claude/skills/practice-authoring/SKILL.md`, migration `practice_job_runner` ("Claude Code") | Built and tried locally |

**The review page.** Master-detail, so it fits one screen: the course's lessons on the left (filters for to draft,
to review and done, and a search over lessons and skills), the chosen lesson on the right; each scrolls on its own.
Skills read as text in one language at a time (Español / English); the pencil opens one for editing, with fields
that grow to show all their text (Ctrl+Enter saves, Esc cancels). Prerequisites are coloured chips (hard, soft;
click to switch, × to remove) and "Add" searches the skills before this one. "Approve and next" (key A) approves the
lesson and opens the next one waiting for review; "Approve all" (in the header, after a confirmation) approves
every lesson waiting for review that has skills. The chosen lesson is kept in the address (`?lesson=`). On a phone
the list sits above the lesson and picking one scrolls to it.

**Drafting.** The model gets the course outline, the lesson's objectives and prerequisites, the notebook itself
(fetched from GitHub at the imported commit: Markdown whole, code shortened, outputs left out), and every skill of
the earlier lessons. It answers with the lesson's skills as JSON. Keys are normalised and unique in the course; a key
an earlier lesson has is dropped as a repeat; a prerequisite must point back. Redrafting keeps skills whose key
stays, with the prerequisites later lessons drew to them.

**Which model.** Tried on 2026-11-06 with lessons 00.04 and 00.05. Gemini 3.1 Flash-Lite (4 to 8 s) gave 3 and 4
skills, missed objectives (which value wins with `override`) and called "list Groq's live models" runnable
offline. DeepSeek V4.1 Flash (about 7 s) covered every objective, judged runnable correctly (live-service skills get
questions only) and gave sensible prerequisites. The page therefore defaults to DeepSeek, at about US$0.004 a
lesson (about US$0.60 for the whole course); its list can choose the free models instead.

**Two models by choice only (2026-11-18).** The authoring lists (drafting a lesson, writing and editing a task, the
Python guide's cards) also offer **DeepSeek V4.1 Flash (DolphinGo)** and **Qwen4-Max (DolphinGo)**
(`AUTHORING_PICK_ONLY` in `lib/ai/gemini.ts`). They are served by DolphinGo, a reseller with one OpenAI-style
endpoint and one key (`DOLPHINGO_API_KEY`), through the same client as DeepSeek (`lib/ai/deepseek.ts`). They are in
no chain: nothing falls back to them, and the tutor, hints and diagnoses never use them, so no learner's text
reaches that provider. When an admin picks one, it is tried first, and if it fails the usual authoring chain follows
from Opus 5.5 (`authoringChain`). A task written by one of them is still proved by Claude Sonnet 5.5, a model from
another provider. Thinking is switched off for both, as for DeepSeek: with it on, Qwen4-Max took 15 s for one task,
too close to what an Amplify request allows. Their price isn't in `lib/ai/quota.ts` yet, so the ledger counts their
requests and shows a cost of 0. The practice worker needs the key in its own `.env` to use them in bulk jobs.

**Claude (2026-11-06).** Drafting now starts with Claude Opus 5.5, on the platform's Anthropic credit, and the page's
list can start it at Claude Sonnet 5.5, DeepSeek or a free model instead (kept per browser). The authoring chain
(`lib/ai/gemini.ts` `AUTHORING_CHAIN`) is Opus 5.5, Sonnet 5.5, DeepSeek, then the free models; a model that fails
passes the lesson to the next, and a refused or missing key skips that provider's other models. Claude is called
through the official SDK (`lib/ai/claude.ts`) with structured outputs (the draft's schema as JSON Schema, every
object closed), streamed, at low effort (Opus 5.5 and Sonnet 5.5 always think; effort sets how much). Each Claude
attempt stops at 25 s, because an Amplify request is reported to run about 30 s at most; a slower answer falls back to
DeepSeek. The key is `ANTHROPIC_API_KEY`; Claude's whole quota is authoring's (400 requests a day on each model, our
own cap), so the tutor and learners never use it.

Tried on 2026-11-06 with lessons 00.04, 00.05 and 01.03. Opus 5.5: 18 to 21 s a lesson, 6 or 7 skills, the most
precise (it told `dotenv_values` from `load_dotenv`, and marked live-service skills as questions only), about US$0.10
a lesson (about 14,000 tokens in, 2,100 out; about US$13 for the course). Sonnet 5.5: 12 to 13 s, nearly the same
skills, about US$0.05 a lesson (about US$6.50 for the course). DeepSeek: about 7 s, US$0.004. Because Opus's time
is close to the limit, a whole draft has a 27 s deadline (`generateWithFallback`'s `deadline`): each attempt gets at
most the time left, and a fallback with less than 6 s left is skipped rather than started.

**Tried on 2026-11-06** with modules 00 and 01 (18 lessons) on DeepSeek: about 7.6 s a lesson, 5 to 7 skills each.
Module 00 approved and published as `langchain-langgraph-mastery@1`: 52 skills, 72 prerequisites, accepted by
`validateGraph` with no warnings; lk-practice planned a first session on it (28 skills ready, 24 locked behind
prerequisites).

**The grader.** A small Node service beside the hub (`infra/lab/README.md`, "The practice grader"), reached at
`https://lab.academiadelcodigo.com/grader/` with a signed request. Each answer runs in a fresh container from the
lab's student image, so tasks have exactly the course's packages: no network, read-only but `/tmp`, no capabilities,
256 MB, one CPU, 64 processes, 15 s by default, and gVisor on the server (decided 2026-11-06: the server also runs
other work, and gVisor puts a sandbox kernel between hostile code and the server's). The harness runs the answer, then
the task's `test_*` functions, and returns each test's result and message.

Tried on 2026-11-06 on Docker Desktop (runc, as gVisor runs on Linux only): a right answer passed in 0.5 s; a wrong one
failed with the assert's message; a syntax error, network access and a write outside `/tmp` came back as errors; an
infinite loop timed out; a memory bomb was stopped at 256 MB; a fork bomb hit the process limit; a printed fake
result didn't pass; the hidden tests aren't in the answer's environment; an unsigned request got 401; no container was
left behind. A LangChain answer with a fake chat model took 6.7 s on half a CPU and 1.9 s on one, so runs get one CPU.

On the server (gVisor, 2026-11-06), `pnpm grader:check` passed: most answers in 0.3 s, the LangChain one in 2.6 s,
the infinite loop stopped at 6 s, the memory bomb reported as out of memory. One difference from Docker's default
runtime: a fork bomb isn't refused fork by fork; gVisor ends the whole answer once about 20 processes are alive at
once (exit code 2), and the next answer runs normally. The grader reports it as `crashed`, saying the answer probably
started too many processes. Short-lived forks, 80 zombies and 200 threads all ran.

**Practice tasks.** For one published skill and one stage of its ladder, a model writes one task in a form the stage
accepts (choice, fill, predict, code, debug; the form the pool has least of, unless one is asked for), in Spanish and
English, with its key and a short explanation for after the answer. It sees the skill, the stage's meaning, the
lesson's objectives and the pool's latest tasks (so it doesn't repeat them). Then the proof:

- **predict:** the grader runs the snippet; it must print exactly the key, and the "likely wrong" answer must differ.
- **code:** on the grader, the reference solution passes the hidden tests (at least two), and the starter and a
  plausible wrong solution both fail.
- **debug:** the buggy code fails the tests and the fixed one passes.
- **choice and fill:** a model from another provider (DeepSeek when Claude wrote it, Claude Sonnet otherwise) answers
  blind and must give the key. Choice options are shuffled first: models favour putting the answer first.

lk-practice's `admitCandidate` turns the proven candidate into an item (`executable` or `model-checked` proof; the
platform's one configuration, `lib/practice/config.ts`, accepts `model-checked`), `validateItems` checks it against the
published graph, and it's stored as PROVEN. A candidate that fails is stored as REJECTED with the reason, for tuning.
Claude Sonnet 5.5 writes by default (fast, good Python); each task is one call plus its proof, ending by 27 s, so it
fits an Amplify request; the page's "Write N missing tasks" loops over every published stage without a task.

Tried on 2026-11-06 with the module-00 graph: all five forms written and proven, choice and fill in 6 to 8 s (DeepSeek
agreed in under a second), predict, code and debug in 9 to 12 s (on the server's grader); one more from the page in
11 s. The first call with a new response schema took longer (Anthropic compiles a schema once and caches it for a day),
so two first attempts ran out of time; a retry passed.

**Difficulty.** lk-practice reads an item's difficulty in logits against the learner's ability (a newcomer's is 0)
and aims tasks at 85% expected success, which is -1.73 for a newcomer, within 0.5. The writing model rates a task from
-1 (easy for its stage) to 1 (hard), 0 typical; `toItemDifficulty` maps that to -1.73 ± 0.8, about 93% to 72% expected
success. The admin page shows "expected success" rather than logits. (The first tasks, written with the rating as the
difficulty, are rescaled once by the migration `rescale_task_difficulty`.)

**Today's practice.** `/practice/<course>`, for enrolled learners (and admins), linked from the course page:

- **The state.** `practice_learner` holds lk-practice's state for the learner and course, a cache of the log in
  `practice_log_entry` (append-only). When a new graph version has been published, the state is rebuilt from the log
  with `replay`.
- **The daily set.** Planned once per day, in the learner's time zone: `plan` with the learner's state, the skills of
  the lessons they've completed as `focusSkills`, the proven tasks as the pool, a budget of 8 tasks and 15 minutes, and
  at most 3 new skills. While a pool is thin, a target with no task within lk-practice's tolerance gets the closest
  proven task for the same skill and stage. A target with no task at all waits for the pool.
- **Answering.** Choice, fill and predict are graded against the key; code and debug run on the grader. A code task can
  be run as often as the learner likes: each run shows which tests fail, and the answer is recorded when every test
  passes (with the number of runs as `attempts`, so a fix after a failed run counts as harder) or when they give up.
  Each answer becomes lk-practice evidence (`auto`, with the score, the time taken and the attempts); the new state and
  the appended log entries are saved with the answer in one transaction. The learner then sees whether it was right,
  the key or the tests, and the explanation.
- **Done for today**, with how many were right, and "a few more": up to 4 tasks on the skills already started, at their
  current stage, never new skills (the daily cap holds); lk-practice counts one sitting as one review, so these move
  ability, not the schedule.
- Learners only ever receive a task's question side: never its key, tests or solutions.

Tried on 2026-11-06 locally (production build, Spanish, dark, desktop and phone): with lesson 00.01 completed, the plan
gave 3 new skills (the daily cap), each with a task; a right and a wrong answer were recorded as evidence (3 log
entries, 3 skills in the state); reloading gave the same set; "done for today" with the score; "a few more" gave a set
on the started skills; a debug task failed 2 of 4 tests on its buggy code, then passed all 4 after the fix, recorded with
2 attempts; no sideways scroll at 375 px. The first version planned nothing: the tasks sat at difficulty 0, outside
lk-practice's tolerance of its -1.73 target, which led to the difficulty mapping and the closest-task fallback above.

**Entry and habit (phase 5).**

- **Focus skills** are the skills of the lessons the learner has completed, plus those the tutor offered to practise.
  A tutor request names a skill in words and the lesson it came from; it's matched to that lesson's skill with the
  most words in common (key and both labels, lowercase, no accents, words of 3 letters or more). A request that matches
  nothing is left out.
- **The due badge.** "Práctica" in the header (and in the account menu, which is how phones get there) shows how many
  tasks wait today: what's left of today's set, or, before it's planned, the reviews due plus the new skills waiting
  that have a task (at most the daily cap). No planning and no model call; it's asked again on every page change and
  after each answer.
- **The streak:** days in a row with the daily set finished (with at least one answer), in the learner's time zone,
  ending today, or yesterday while today's set isn't done. It shows under the course title on the practice page.
- **The progress map** (`/practice/<course>/map`): every skill by module and lesson, coloured by lk-practice's status
  (mastered, credited, reviewing, learning, ready, locked, suspended), with "comes with its lesson" for a skill
  lk-practice would start but the learner hasn't reached; for a started skill, its rung on the ladder, when it comes
  back and its recall.
- **`/practice`** goes straight to the course when the learner has one with practice, and lists them otherwise.
- **An empty daily set isn't kept:** one planned before the learner reached any skill (or before its tasks were
  written) is planned again on the next visit, so a lesson completed later in the day counts the same day.

Tried on 2026-11-06 locally (production build, Spanish, desktop and phone): with lessons 00.01 and 00.02 completed,
the badge said 3 before planning, 2 once the set was planned (the planner's choice within 15 minutes), 1 after the
first answer and none after the second; the streak went from "start your streak today" to "1 day in a row"; the map
showed 2 learning (one rung, back tomorrow, 99% recall), 5 ready, 21 coming with their lesson and 24 locked. The
first try found the empty-set problem above: the page had planned an empty set before the lessons were completed,
and kept it for the day.

## Missing prerequisites

Built on lk-practice 0.4's discovery (its guide, "Missing prerequisites"). A model only ever proposes; short probes on
the prerequisite alone decide.

1. **Notice.** When an answer makes lk-practice emit `skill.diagnosis-suggested` (the skill failed twice in a row at its
   stage), the answer's reply carries a diagnosis id (`practice_diagnosis`, at most 3 a learner in 24 hours, one at a
   time per skill). The answer is recorded either way.
2. **Ask.** The page runs it in the background (`runPracticeDiagnosis`, under 25 s). Claude Sonnet 5.5 (then the
   authoring chain) gets lk-practice's facts (`prerequisiteRequest`: the blocked skill and stage, its prerequisites, the
   skills near it, what's already been tested for this learner), the last two attempts (the task, the key or the tests,
   what the learner gave), and the course's skills except those that build on the blocked one. It names at most two
   gaps: a course skill by id, or a new skill the course doesn't teach (key, labels and description in both languages,
   declarative or procedural, runnable or not), each with a one-sentence reason, or nothing when it looks like a slip.
3. **Check and open.** A new skill becomes `found.<key>`, shared by the course (`practice_found_skill`): a second learner
   with the same gap probes the same skill and its tasks. Proposals the admin dismissed for that skill are dropped.
   `checkPrerequisiteHypothesis` checks the rest (cycles, duplicates, what's open or refuted); each accepted one is opened
   in the learner's log (`open-hypothesis`) and counted on the course's proposal (`practice_discovered_edge`).
4. **Probe.** `preparePracticeDiscovery` adds to today's set two probes per open hypothesis (distinct tasks at the
   candidate's top stage), writing and proving a task when there's none (one per call; the page calls up to four times).
   A probe is answered like any task, recorded with `probe` and context `diagnostic`: it changes no skill. Two failed
   probes confirm; a pass share of 0.75 or more refutes (two of two); a split asks for more on later days, where
   lk-practice plans probes first.
5. **Confirm.** A confirmed hypothesis's `discoveryExtension` is stored on the learner (`practice_learner.extensions`).
   Their graph is now the published one composed with their extensions (`composeLearnerGraph`), plus the new skills of
   their hypotheses without edges (so probes on them record and replay); `loadLearner` replays the log whenever that
   graph's version differs from the state's. A groundwork task on the prerequisite joins today's set, and lk-practice
   plans it first (`remediation`, reason `discovered`) and re-probes it until it's ready, while the blocked skill waits.
6. **The admin decides.** `/admin/practice` → "Discovered (N)" lists each proposal (found skills marked), the model's
   reason, how many learners probed, confirmed and refuted it, and lk-practice's advice across them
   (`prerequisiteReport`: practising it, harden, revoke, keep). "Add to the course" makes a found skill a skill of the
   lesson it was found in, keeping its key so learners' history follows it, and adds a soft prerequisite; it applies
   with the next published version. A learner's own extension then gives way to the course's edge (it no longer
   composes and is dropped), and their log replays with every verdict kept. "Dismiss" stops the proposal being made
   again; it can be undone.

The learner sees: a notice while the diagnosis runs ("we're looking at whether something underneath is missing"), then
how many check questions joined the end of the set; probe cards marked "Check" with a line saying they don't count
towards progress; after a verdict, "found something underneath: X, you'll practise it before Y" or "you know X: that
wasn't it"; groundwork cards marked "Groundwork"; and on the map, a confirmed prerequisite under the lesson it was found
in, with its own mark.

Tried on 2026-11-06 locally, with real calls (production build, Spanish). Two wrong answers on "Create, edit and
render a Markdown cell" asked for a diagnosis; Sonnet answered in 4.5 s with two new skills ("Recognise basic Markdown
syntax", "Tell Markdown cells from code cells") and reasons that quoted the wrong option picked twice. Four probes and a
groundwork task were written and proven (Sonnet, checked by DeepSeek). Two failed probes confirmed the first: the
learner's graph became `…@1+e48e…` (54 skills, 73 prerequisites) and lk-practice's next plan was the other probe, then the
confirmed skill (`discovered`), then new skills. On the page, failing a second skill twice showed the notice and added
two probes about ten seconds later; answering both probes of the Markdown-cells hypothesis right refuted it, with the
notice; the groundwork card, the map tile and the admin dialog showed as described, and "Add to the course" added the
skill and edge. Replaying that learner's log on a graph with the skill added kept all three verdicts and every entry.
The first diagnosis named a course skill that builds on the blocked one, which `checkPrerequisiteHypothesis` refused
as a cycle; since then the model isn't shown those skills.

## Going back, hints and edits

**Going back.** A row of numbered steps sits above the task: green for right, amber for wrong, outlined for the task
still open (a probe shows a magnifier). The learner can open any task they've answered, with its answer, feedback and
hints, and the first one still open; tasks after it stay locked until they get there. Each task also has "Previous".

**Hints.** Before answering, "Hint" asks DeepSeek V4.1 Flash (then the free Gemini models, in the tutor's pool) for
one or two sentences written for the learner's attempt so far: the option they lean towards, what they typed, or their
code. Up to three a task, each more specific (hint 1 names the idea, 2 where to look, 3 nearly there), and 40 a learner
in 24 hours. The model sees the key, to steer by, and is told never to give it or echo its wording. A hint that gives
it away anyway is refused and asked for once more: for choice, fill and predict tasks by lk-core's `hintRevealsAnswer`
(the check the OCW quizzes' AI hints use; a predict task's output counts as the answer), for code by any code block or
line of the solution. Hints are kept (`practice_hint`), shown again when the learner goes back, and counted on the
server into the answer's evidence (`hintsUsed`), so a hinted right answer counts for less; the page says so after
answering. DeepSeek's daily cap went from 500 to 1,000 for this (300 still authoring's), at about US$0.0006 a hint;
it is 2,000 since 2026-11-21, for the voice teachers' longer days (`docs/voice-context.md`, "Daily limits").

**Editing a task.** On `/admin/practice`, each task (proven or rejected) has "Edit": every field of its form (prompts,
options and the right one, accepted answers, code, expected output, tests, solutions, explanations, difficulty and
time). "Edit with AI" takes an instruction and a model from the authoring list (Claude Sonnet by default) and fills
the fields with its rewrite; nothing is saved until the admin saves. Saving proves the task again like a new one: code
on the grader, a question answered blind by a model other than the one that edited it (DeepSeek for a Claude edit,
Sonnet for an edit by hand). When it passes it joins the pool as a new task (`editedFromId` points back) and the old
one is retired, so past answers keep pointing at what learners saw; when it fails, the reason shows and nothing
changes.

Tried on 2026-11-06 locally (production build, Spanish): two DeepSeek hints on a choice task, each more specific; the
answer's evidence recorded `hintsUsed: 2` and the page said so; "Previous" and the steps went back to it with its
answer, feedback and hints, while the third task stayed locked. The first hints echoed the right option's wording, so
the prompt now forbids that and keeps hint 1 general; after that, hint 1 on another task named the idea without the
key's words. On the admin page, "make the options about the same length" with Sonnet came back in about 10 s, and saving
it was proven by DeepSeek and retired the original; moving the right-option mark to a wrong option by hand was refused
("claude-sonnet-5-5 answered 3, not the key") with nothing saved.

**Node.js.** lk-practice declares Node.js 24 or later. It ran the same on Node 22 (graph check, plan, status), but the
Amplify build is pinned to Node 24 so the site runs on 24: Amplify picks the runtime by the major version it built
with (nodejs20.x, 22.x or 24.x).

## Jobs

Built 2026-11-11. Bulk work, writing every missing task or drafting every remaining lesson, runs as a **job** that the
**practice worker** on the lab server carries out, not in the admin's browser. Before, the page called the server once
per task and the run lived in the open tab: closing it, a sleeping computer or a deployment stopped it, and a request
that ran past Amplify's 28 s (lib/request-budget.ts) was killed. On 2026-11-10 a run stopped silently at task 15 of
2514 that way.

- **Starting** (Admin → Practice → "Write N missing tasks" or "Draft N remaining", `actions/practice-jobs.ts`,
  `lib/practice/jobs.ts`): the job lists its items when it starts (every published stage with no proven task, or every
  lesson not drafted), one active job per course.
- **The worker** (`services/practice-worker`, a container in the lab, `infra/lab/practice-worker`): polls for the
  oldest active job every 4 s and keeps its items in progress (two at a time for tasks, one for drafts), each with
  150 s and no request limit. A task that fails its proof is **rejected**, a real outcome, kept under its skill. One
  that fails for a passing reason (no model answered, the grader didn't, a repeat) is **retried** after 30 s, then
  2 min, and counts as **failed** after 3 attempts. A spent allowance or an unpublished graph **halts** the job: every
  later item would hit it too. On a restart, items left in progress go back in the queue.
- **Repairs** (`lib/practice/tasks.ts`, `generateTask` with `thorough`, added 2026-11-11): in a job, a task that fails
  its proof because of the task itself (a reference that doesn't pass, a key that isn't what the snippet prints, tests
  a wrong version passes, a question an expert model answers differently) goes back to its writer with what the sandbox
  or the checker said in full, and comes back fixed; it's proven again, up to two repairs, before it counts as
  rejected. The writer is also told the sandbox's real versions (Python, langchain, langchain-core, langgraph,
  langsmith, pydantic; read from the grader once per process), and that tests use the code's names directly. Proofs get
  the grader's longest run, 30 s (learners' runs keep 15 s). A rejection's reason is never blank: the first failing test,
  else the error's type and last line, else the status. Tried on 8 code and predict tasks: all proven, 2 after a repair.
- **Skills that keep failing**: three rejected tasks or more for one skill in a job, repairs and all, are listed above
  the problems. Their tasks likely need a live service (LangSmith, an API): mark them "questions only" in the skill
  editor.
- **Stop**: a queued job stops at once; a running one finishes the items in progress (at most about 2.5 minutes), then
  reads "Stopped". Starting again carries on: only what's still missing is listed.
- **The page** (`components/admin/practice-job-panel.tsx`) polls every 3 s while a job runs: how many are done of the
  total, written, rejected and failed, about how long is left, what's in progress, and the problems (each rejected,
  failed or retrying item and why). It can be closed: opening it again shows where the job is. When the worker hasn't
  been heard from for a minute, it says so and how to check it. When a job ends, a summary stays until closed.

## Claude Code

Built 2026-12-09. Bulk work (drafting the remaining lessons, redrafting changed ones, writing the missing tasks) can be
written by a **Claude Code scheduled task** instead of the worker's model calls, so it comes out of the admin's Claude
plan rather than the platform's API credit. The admin picks **Claude Code (scheduled task)** in Admin → Practice's model
list (shown once the server has `PRACTICE_AUTHORING_TOKEN`) and starts the job as usual. Nothing else changes: the same
items, the same checks, the same panel, and drafts still wait for the admin's approval.

- **The job** is marked `runner: CLAUDE_CODE` (migration `practice_job_runner`). The worker never takes one
  (`runWorkerTick` and `recoverOrphans` look at `WORKER` jobs only), so the worker must run this version before the
  first Claude Code job is started. Stop takes effect at once: an item a run holds goes back in the queue.
- **Starting a run.** When the job starts, the platform asks the scheduled task to run now through its API trigger
  (`CLAUDE_AUTHORING_FIRE_URL`, `CLAUDE_AUTHORING_FIRE_TOKEN`; beta header `experimental-cc-routine-2026-04-01`), with
  the text `course=<slug> kind=<drafts|tasks>`. Without them, or when the call fails, the job waits for the task's next
  scheduled run; the page says which.
- **The authoring API** (`lib/practice/authoring.ts`), Bearer `PRACTICE_AUTHORING_TOKEN`, compared in constant time:
  - `POST /api/authoring/next` (`{course?, kind?}`) claims the next item of the oldest active Claude Code job, with its
    brief: word for word the instructions and context the platform's own writer gets (`draftBrief`, `taskBrief`: for a
    task the form, the sandbox's versions and the latest tasks), and the response schema. Drafts come one at a time per
    job (a draft builds on the skills of the lessons before it); tasks four at a time. An item not answered within
    20 minutes goes back in the queue (`LEASE_MS`), and fails after three claims.
  - `POST /api/authoring/submit` (`{item, result | skip, tries, model}`): a draft is checked and saved for review
    (`submitDraft`, the same key and prerequisite rules); a task is proven and stored (`submitTask`, `proveAndStore`),
    its questions checked blind by DeepSeek since the writer is Claude. A failed proof that fixing can help comes back
    as `fix` with the sandbox's or the checker's words in full, and nothing is stored; the third try's failure is
    stored as rejected, like the worker's after its repairs. A passing failure (the grader or the checker didn't
    answer) puts the item back for later. `skip` fails the item with the run's reason, shown among the job's problems.
- **The run's instructions** are in the repository (`.claude/skills/practice-authoring/SKILL.md`): the two calls,
  fixing from the proof's words, and never editing the repository or calling another host. The scheduled task's own
  prompt only points to it. A run has no item limit: it starts workers (subagents) that each take up to 25 items and
  report, four at once for tasks and one for drafts, and replaces each until the queue is empty. The workers keep the
  run's own conversation small. (It was 20 items a run, one at a time, until 2026-12-09: too slow for thousands of
  tasks.) The real limit is the Claude plan's usage; the docs give no maximum run length.
- **Between runs.** A run ends when the queue is empty, the plan's usage runs out, or it's stopped; only the task's schedule, "Run now" or the page starts the next.
  With nothing in progress and no word from a run for 3 minutes (`RUN_QUIET_MS`; a run beats on every claim and
  answer), the panel reads "Claude Code's run ended", with what the last run finished, when, and how many are left,
  and a toast says so on a page that saw the run going. "Start the next run" (`startClaudeCodeRun`, only with the API
  trigger set up, refused while a run is working) fires the trigger again; without the trigger the panel says to use
  "Run now". A run just started reads "A Claude Code run is starting" until it claims an item.
- **On claude.ai** (code.claude.com/docs/en/routines and /cloud-environments, read 2026-12-09): a cloud environment with
  the platform's repository, Limited network access, and the token as a **network secret** for the platform's host
  (Bearer, `Authorization`), so Anthropic's proxy adds it to the requests and the session never sees it;
  `AUTHORING_BASE_URL` as its one environment variable; no connectors. The task has a Schedule trigger and an API
  trigger, and runs on the admin's plan usage.

Tried on 2026-12-09 locally, acting as the scheduled task with curl: no token and a wrong token got 401; a code task
whose reference failed came back as `fix` with the failing tests, and its fixed version was proven on the grader (3
tests, 2 wrong versions failed); a choice task was proven by DeepSeek's blind answer; a fill task with a wrong key, sent
as the third try, was stored as rejected; a TypeScript-course lesson's draft was saved for review with a made-up
prerequisite dropped, and the next lesson's brief listed its skills; while that draft was out, a second claim on the job
got nothing; a malformed draft came back as `fix` with the schema's complaints; an item whose lease ran out was offered
again; Stop on the admin page stopped the job at once, and starting "Write 162 missing tasks" with Claude Code queued
the job and said no API trigger was set up.

## When a lesson changes

A course is improved after its skills are drafted (an audit rewrites lessons, a lesson is split or dropped). Skills
drafted from the old text may no longer match the lesson, so the platform keeps track (built 2026-11-23):

- **The import fingerprints each lesson** (`lib/lesson-content.ts`): its title, its objectives, and its text (a guide's
  Markdown, or every cell of a notebook), line endings ignored. When an import finds a lesson's fingerprint different
  from the stored one, it sets `lesson.contentChangedAt` and lists the lesson in its output ("changed since the last
  import"). A lesson imported before fingerprints existed has none: a guide's is worked out from the text already
  stored, so the first import after this change already finds changed guides; a notebook's can't be, so notebooks are
  tracked from that import on.
- **A lesson the repository no longer has** gets `lesson.missingSince`. It stays, with learners' progress, as before.
- **Admin → Practice shows both.** A lesson is "changed" when its text changed after its skills were drafted
  (`contentChangedAt` later than the draft's `draftedAt`): it says "Lesson changed" in the list, and a note at the top of
  the lesson gives both dates. A lesson no longer in the course says so too, and that its skills stay in practice until
  deleted and a version is published. A "Changed" tab, shown only when there are any, lists both kinds.
- **"Redraft N changed"** runs the drafting job (`lib/practice/jobs.ts`, `changedOnly`) on just the changed lessons, with
  the model chosen beside it, so another model can be used when one runs out. A redraft keeps every skill whose key the
  model keeps, with learners' history and later lessons' prerequisite links, and sends the lesson back to review.
  Redrafting a lesson clears its mark, since its draft is then newer than the change. Editing the skills by hand and
  approving again doesn't clear it; redraft, or leave it if the skills still fit.
- Drafting the remaining lessons ("Draft N remaining") never drafts a lesson that's no longer in the course.

## Finding and fixing a task

Built 2026-11-09. A task found wrong or unclear is one search away, and fixed with the task editor (above: an edit is
proven again and replaces the task, which is retired; answers already given keep pointing at the old version).

- **Admin → Practice → Tasks** (`/admin/practice/tasks`, `actions/practice-tasks.ts`,
  `components/admin/practice-task-finder.tsx`): every task of a course. Search its words in either language (the whole
  content: prompt, options, answers, explanations, code); narrow by lesson, skill (found and tutor skills under the lesson
  they were found for), form, stage and status (in use, rejected, retired, all); sort by newest, most missed or most
  answered. Each task shows its lesson and skill (click to filter by them) and how learners did ("12 answers · 25%
  right", in amber when most of at least three answers are wrong: check the wording and the key). The filters are in
  the address, so a search can be shared; `?task=<id>` opens that task in the editor.
- **From your own practice:** an admin sees **Edit** on every task card of the practice page
  (`components/admin/practice-task-edit-button.tsx`), which opens the editor right there, and **All tasks**, which opens
  the finder on that task. Learners never see either: the page passes the editor's models only to an admin. The
  session in progress keeps the task it had; the next sessions get the new version.

## Scratchbook

Built 2026-11-10. Python beside every task, so learners calculate, try a line or prove an idea in Python instead of a
calculator or an IDE: the habit the course is about. Decided with the admin: it is open on **every** task, "what does it
print?" ones included (honesty is the learner's; a tips icon says how to use it well), its AI is free and teaches the
task too (since 2026-12-01, below), and the code runs on the grader.

- **Where** (`components/practice/scratchbook.tsx`): a "Python" button (or "TypeScript", "Languages") floats at the bottom right of the practice page.
  On a computer the scratchbook docks on the right (drag its edge to resize; 340 to 720 px) and the practice moves
  left, so the task stays in view; on a phone it's a sheet over the lower part of the page. Whether it's open, its width
  and each course's code are kept in the browser.
- **On a lesson's page too** (2026-11-30, `lib/lesson-scratchbook.ts`): the same scratchbook, in the course's language,
  beside a lesson that has a code block in that language or is an interview challenge, for a signed-in learner in a
  course with the scratchbook on. It keeps the same code as on the practice page (per course, in the browser), and its
  AI has no task to keep quiet about. The lesson moves left on a computer as the practice does.
- **Running** (`actions/practice-scratch.ts`, `runScratch`): the code runs on the grader's sandbox (the same Python and
  packages as code tasks), 10 s at most, about 30 runs a minute per learner. A small runner around it shows the value
  of a last line that is an expression, like a Python prompt (`6000 // 400` → `15`), and reports an error with the
  line it happened on, which is highlighted in the editor. Ctrl/Cmd + Enter runs.
- **The console:** each run shows what it printed, the value (`→ 15`) or the error, and its time; the AI's answers
  join the same timeline.
- **The AI** (`askScratch`): "Explain my code", "Why did it fail?" (after an error) or the learner's own question. It
  sees their code, the last run's output and what they see of the task (prompt, options, a code task's starter: never
  the key). It doesn't count as a hint. Models: the Flash-Lite models first (about 2 s), then DeepSeek, then the bigger
  free ones.
- **It teaches freely** (the admin, 2026-12-01): it was told never to solve the task, confirm a guess or say whether
  code met it, and answered plain questions with refusals ("I cannot comment on whether your code meets the challenge
  requirements"). It is now a teacher beside the task, with nothing off limits: what the wording means, whether the
  code meets it (yes or no first, then each part and the edge cases), the right option and why, a full solution when
  asked, and an optimized version with its Big-O compared to theirs. It gives the reasoning, not only the answer, and
  when the learner hasn't asked for a solution it points to the gap first and offers the full version. Answers run to
  about 200 words, longer for a solution or a review (2,400 tokens at most).

## Practice from the tutor

Decided with the admin on 2026-11-07: practice the tutor asks for starts right away for that learner, with no approval;
its tasks are code first; code tasks carry a recipe, open at a skill's first stages and earned at later ones.

**In the lab.** The tutor's panel offers "Practise «skill» in a few days" when a detour closes, and when the learner
asks for more practice or challenges on something (the tutor's `offer_practice` action, docs/ai-tutor.md). One click
stores a practice request: the skill in the tutor's words, the lesson, how it came (`PASSED` or `SKIPPED` a detour,
`REQUESTED` more practice) and the last six messages, which hold the detour's explanation and the challenge.

**On the whiteboard** (docs/whiteboard.md, "Into spaced practice"), the board sends the same requests: what it picked
at the end with its challenge, what the learner unticked on its checklist, and what they asked for during the lesson.
The resolver reads the board's account and challenge instead of the lab's messages.

**Resolved on the next practice visit** (`lib/practice/tutor-requests.ts`), one request per call of the page's
background step, once. Before, a request was matched by shared words to a skill of its lesson: "finding binding
capacity constraints with min" went to `compute-free-tier-capacity`, the lesson's arithmetic, not the `min()` syntax the
learner wanted, and a request with no words in common was dropped. Now Claude Sonnet reads the request and the
conversation with the course's skills and the found ones, and answers:

- a course skill or found skill, when it is that same narrow skill (not a broader one that uses it): practised as is;
- otherwise a new narrow skill ("use `min()` to find the binding limit among several capacities"; in a TypeScript
  course, its instructions speak of TypeScript), with labels and a
  description in both languages, its kind, whether plain Python practises it, what a right answer shows, the lesson
  skill it is part of (the anchor), and a few sentences on what the tutor's challenge looked like.

A new skill is stored as a found skill of the course (origin `TUTOR`, with that context), so a second learner who asks
for the same thing gets the same skill and its tasks. It joins the learner's graph as lk-practice's goal extension: the
lesson skill *encompasses* it (an edge into the new skill, so nothing waits on it, and practising the lesson skill
counts a little for it), checked by `checkDecomposition` and admitted by the learner (`admitExtension`, `by: learner`),
then composed into their graph with a replay of their log, like a confirmed prerequisite. It also appears among the
course's discoveries ("From the tutor: …"), where the admin can add it to the course for everyone. A request no model
can resolve in three tries is set aside (`none`).

**Code first.** A tutor's skill gets code-first forms (`tutorSkillForms`): procedural, the usual case, writes code from
its first stage (example: code or predict; complete: debug or code; write: code; transfer: code or debug); declarative
keeps multiple choice only to recognise. The task writer is told what the tutor's challenge looked like and writes in
the same spirit: a small realistic scenario with concrete numbers where the skill is the heart of the solution.

**In the learner's practice.** The skill is in their focus from the day after the request. The page's background step
(`prepareDiscovery`) adds it to the day's set when lk-practice hasn't started it yet, and again when it's due; when its
stage has no proven task, one is written and proven there and then (about 10 to 15 seconds for code, on the grader),
so no admin batch is needed. From there lk-practice schedules it like any skill. Its tasks show "From your tutor".

## Recipes

A code task carries a recipe: three to seven steps in plain words, in both languages, that walk a learner from the
starter to a solution (what to compute, in what order, what to call each result), like the tutor's step-by-step
challenges. It never shows code: `recipeProblem` refuses a step with a code block, a backticked call, operator or
expression (a backticked name is fine), or a line of the solution, before the task is proven. Every new code task has
one; an admin can edit it ("one step per line") with the task's other fields. The model writing a task gets a schema of that form's fields only, all
required (`schemaFor`): with the recipe, the schema of every form's fields at once was more than Claude's structured
outputs accept ("Schema is too complex"), which showed as Sonnet timing out and DeepSeek writing the task instead.

Tried locally on 2026-11-07 with the `min()` detour replayed as a request (the tutor's audio-chunks challenge in its
messages): Sonnet resolved it in 6 s to a new skill, "Use min() to find the binding limit among several capacities",
anchored to `compute-free-tier-capacity`; lk-practice admitted it into the learner's graph; the next day's set got a
code task for it, written by Sonnet in 14 s and proven on the grader (three limits per minute: requests, tokens and
audio seconds, with a six-step recipe); the page showed it with "From your tutor" and the recipe open at its first
stage; a right answer started the skill, next review the following day. Two DeepSeek tasks written earlier were
rejected by their proofs (one recipe quoted a value, since allowed; one reference solution failed its own test).

On the practice page (`lib/practice/recipes.ts`) the recipe is open at a skill's first stages (recognise, recall,
produce, example, complete), guiding the learner. At later stages (write, apply, transfer) recall is the point: the
recipe waits behind "Show the recipe", the page gets its steps only once it's shown, and showing it is recorded as hint
0 of the task: it counts in the answer's evidence like a hint (a right answer with it counts a little less), without
using one of the three written hints.

## Explain in your words

A task form, `explain`, for the top stages: producing and applying what a learner knows (declarative ladder) and
transferring what they can do (procedural). For knowledge no code can practise (`runnable: false`, an SRE course's
skills), recall too, beside fill in the blank: one idea the lesson taught, what it is or why, in 30 to 60 seconds with 3
points, so a learner explains a skill from its second stage instead of after days of questions. One open question, asked as a colleague or an interviewer would: why
something is so, what happens when, how two things differ, when to choose one. The learner says the answer
(dictation, `docs/voice.md`) or types it, corrects any word the speech model got wrong, and checks.

**The task** (`lib/practice/tasks.ts`, `FORM_RULES.explain`) carries a rubric beside the prompt: 3 to 5 **points** a
good answer makes (ideas, not wording, each checkable on its own, in both languages), 1 to 3 **misconceptions** to
watch for, and a **good answer** of 60 to 150 words, shown after answering.

**Grading** (`lib/practice/explain.ts`). DeepSeek V4.1 Flash, then the free Gemini models, reads the answer against the
rubric, ignoring transcription slips and filler words, and returns for each point "yes", "partly" or "no" with a short
note in the learner's language, a true/false per misconception, any other clearly false claim, a word to the learner
(what was strong, then the one thing to add or fix), and its confidence. The platform scores it, not the model: a point
made counts 1, in part a half, over the number of points, minus a quarter for each misconception held or wrong claim. It
passes at **60%** with no misconception or wrong claim. An answer under 12 words fails with no model call. It's recorded
as lk-practice `ai` evidence with the grader's confidence. A learner can have 60 explanations graded a day (`ai_request`,
feature `grade`); about two seconds each.

**Proof** before a task joins the pool: a model from another provider than the writer answers the question **blind**,
as an expert, and writes a **weak** answer from the rubric (vague, one point at most, the first misconception stated as
true). The learners' grader must pass the first and fail the second. That shows the points are what a good answer to
this question says, and specific enough to tell a weak answer apart. The proof's two answers and two grades run in
pairs, in parallel: about 4 seconds. When the expert's answer fails, the repair (on the worker) is told which points it
didn't make and why the rubric must follow the question.

**The page.** The answer box takes typing, or Dictate: the words appear as they're heard and join what's in the box,
with a timer, a level meter, the word count and the time to aim for (`expectedSeconds`). It keeps listening through
pauses until Stop, then the box is the learner's to fix. Feedback shows "Well explained" or "Not there yet", the points
made, the grader's word, each point with a tick, a dash (in part) or a cross and its note, anything that isn't so, a good
answer behind a button, and the task's explanation. The Python scratchbook is hidden on these tasks. Hints work as for
other forms and never give the points away.

**Courses that aren't Python.** The skill drafting prompt now covers engineering-practice courses (SRE, cloud,
operations, interviews): a skill that isn't about Python is `runnable: false`, and gets questions and explanations
(`skillForms`, `lib/practice/graph.ts`). Task writing, the blind check of questions and hints are told the course's title
and summary instead of assuming Python and LangChain. A published graph keeps its forms: republish a course to add
`explain` to its skills' stages. Skills drafted before this (with the Python-only prompt) may have code tasks on where they
make no sense: the course bar on `/admin/practice` says how many skills get Python code tasks, and **Turn off for all**
switches every one of the course's skills to questions and explanations in one go (`turnOffCodeTasks`), approvals
kept; one skill can be switched back in its editor ("Python code tasks can practise it").

Tried locally on 2026-11-20, on the SRE course's lesson 03.08 (DNS): the draft gave 5 skills, all not runnable; of 8
explain tasks written, 2 were proven (an expert's blind answer 100% and 60%, the weak one 0%), 3 failed the expert check
(0% to 50%; the first run's 0% was the grader's verdicts not being read, fixed), and 3 met a transient "no model could
answer". Writing within one admin request took 13 to 19 s. Then, with recall added and the graph republished, two recall tasks were
proven at the first try (14 and 15 s; 60 seconds to say, 3 points, the expert 100%, the weak answer 25% and 0%). Graded
by hand: the good answer and a rambling spoken version of it 100%, a vague one 25%, a wrong one 0% with all three misconceptions found. On the page, typed answers were
graded in about 4 s (5 of 5; and 0 of 5 with one in part, the "48 hours, nothing to do" claim counted as a wrong claim),
recorded as `ai` evidence, and Dictate minted a grant (recorded in the spend ledger) and showed the "allow the
microphone" message where the browser refused it. Dictation itself wasn't tried with a real microphone.

## Widgets

What sits beside a course's practice is set per course, in **Admin → Courses**, under "Practice widgets": two switches,
each reversible at any time (`course.practiceScratchbook`, `course.practiceVoice`; `setCoursePracticeWidget`). A change
shows the next time the practice page loads.

| Widget | Default | For |
|---|---|---|
| **Scratchbook** (below, "Scratchbook"), in the course's language ("Languages") | On | Courses whose tasks are code. Hidden on explain tasks whatever the switch says. |
| **Talk it through**, the practice coach | Off | Courses about explaining: the learner says an answer out loud and is pushed like in an interview. |

Beside the two switches, **Code practice in** (Python | TypeScript, `course.practiceLanguage`,
`setCoursePracticeLanguage`) picks the scratchbook's language and that of new code tasks ("Languages").

**Placing them** (2026-11-22). One widget is open at a time, on a phone and on a computer, so they never sit over each
other: opening one closes the other (the scratchbook keeps its code in the browser, the coach its conversation on the
server, picked up when it opens again), and dictating an answer still closes the coach (`components/practice/widgets.ts`).
Closed, the two buttons stack in the bottom right corner, the coach's above the scratchbook's. The open one is named on
the page's root element, and the other's button moves clear of it (`app/globals.css`, `.practice-widget-button`): on a
computer it sits in the practice's own corner, left of the docked scratchbook or of the coach's sheet, as a round icon
(its name stays its label and tooltip); on a phone it sits above the scratchbook's sheet, or hides behind the coach's.
On a phone both sheets take the lower 62% of the screen (the coach's "practice" placement in
`components/voice/voice-tutor.tsx`; the lesson tutor's sheet is as before), and the page gets that room plus the
buttons' at the bottom, so the end of a task can always be scrolled clear of them. On a computer the practice moves left
for either.

Tried on 2026-11-22 locally with the TypeScript course, in a headless Chromium at 375 × 812 and 1440 × 900: both
widgets on, only the scratchbook, only the coach and neither, each with nothing open and with each widget open (16
states). At the end of the scroll the task, the buttons, the scratchbook and the coach's sheet never overlapped, nothing
scrolled sideways, opening one widget closed the other, and the dictation event closed the coach.

**The practice coach.** A "Talk it through" button in the corner of the practice page (above the scratchbook's button
when both are on) opens the voice sheet the lesson tutor uses (`components/voice/voice-tutor.tsx`, `docs/lesson-tutor.md`):
the orb listens hands-free, the reply is shown as it's written and read aloud, then it listens again. It also works
typed. On a computer the practice moves left to make room. Pressing Dictate on an explain task closes it, so two
microphones never run at once.

What the coach knows each turn (`lib/practice/coach.ts`): the course, today's set with what was answered, and the task
on screen.

- **Task not answered yet:** it has the key (the right option, the rubric's points) so it can judge, and is told never
  to give it away, not even reworded: it lets the learner rehearse, says how the answer is organised and that an area
  deserves more, and pushes with questions. A conversation isn't counted as a hint.
- **Task answered:** it has the answer, the grade point by point and the good answer, discusses what was missing, has
  the learner say a better version, and asks an interviewer's follow-ups.
- **No task** (the "done for today" screen): it asks questions on today's skills, one at a time, like a mock interview.

It works in two ways, chosen by what the learner just said. **Coaching**, when they explained or answered something:
40 to 110 words, what was strong, the most important thing missing or wrong, then a follow-up, with a word on delivery
(leading with the conclusion, filler). **Teaching**, when they ask what something is, how to do it or why, or say they
don't know: the method the lesson tutor uses (`lib/voice/teaching.ts`, `docs/lesson-tutor.md` "How it teaches"): one
concept at a time through what, how, why, in practice and what goes wrong, a step or two a reply, with the exact
commands and files. It teaches from the lesson the task's skill comes from (its text, up to 12,000 characters; an
interview-challenge lesson as its parts, the problem and its follow-up questions first, `lib/lesson-sections.ts`).

Only the answer to the task on screen is protected. Asked to explain what that task asks, the coach asks for a best
attempt in the task first (a miss only brings the skill back sooner) and promises the explanation right after. Asked
about anything else, another topic of the course included, it teaches at once. DeepSeek V4.1 Flash first, then the
free Gemini models, streamed. The sheet's speed button and what it does are in `docs/lesson-tutor.md`.

Tried locally on 2026-11-20: the two switches saved from Admin → Courses; with Python off and the coach on, the SRE
practice page showed "Talk it through" and no Python button; the sheet opened, got its microphone grant, answered a
typed question through the local learning service with a practice pass, and read it aloud at the chosen speed; the
lesson tutor still worked through the shared sheet. With a real microphone it wasn't tried (the test browser has
none).

**How it's served.** Like the lesson tutor, from the lab's learning service, because Amplify can't stream: the platform
gives the browser a pass (`getPracticeCoachPass`, signed with `LESSON_TUTOR_SECRET`) that names the learner and the
course, and the browser calls the same three routes the lesson tutor uses (`/learning/v1/lesson/listen`, `turn`,
`speak`). The pass's kind decides who answers, so nginx publishes nothing new. The service checks again that the course
has the widget on and that the learner may see it and is enrolled.

**Voice and limits.** The coach speaks in the explainers' voice (`docs/voice.md`, "The explainer's voice"): a Deepgram
Flux voice an admin chooses, not the lesson's ElevenLabs voice, since a practice conversation is many replies and Flux
costs US$0.045 per 1,000 characters against ElevenLabs credits. Per learner per day: 400 turns (`ai_request`, feature
`practice-coach`); reading aloud and the microphone have no daily limit of ours (`docs/voice.md`, "Costs"). The
conversation is kept and can be continued or read again (`docs/voice-context.md`). In the spend ledger:
`practice-coach.listen` and `practice-coach.speak` (`docs/voice-spend.md`).

## Languages

Built 2026-11-22, for the private TypeScript and NestJS course. A course's code practice is in **Python** (every course
so far, and the default) or **TypeScript**, chosen in Admin → Courses ("Code practice in", `course.practiceLanguage`,
migration `course_practice_language`; `lib/practice/language.ts`). It decides the scratchbook's language and the
language new code tasks are written in. A task keeps the language it was written in (`content.language`, left out for
Python), so switching a course back and forth loses nothing, and every answer is graded as its task was proven.

**Set from the course on its first import** (`scripts/import-course.ts`, `detectLanguage`). The importer counts what the
lessons have the learner write: Python code cells in notebooks and ```` ```python ```` blocks in guides, against
```` ```ts ```` / ```` ```typescript ```` blocks; whichever there is more of wins, and a course with neither is Python, the
default (the SRE course: shell and prose, and its skills get no code tasks anyway). The lessons rather than files like
`tsconfig.json` or `package.json`, since those can sit in a repository for other reasons while the lessons are what the
practice drills. The TypeScript course: 807 TypeScript blocks and no Python. Only a new course gets it: a re-import
never changes a course's language, so an admin's choice stays, and the importer says so when it differs from what it
detected. Admin → Practice says under the course's bar which language its code tasks are written in, with a link to
change it.

**Skills drafted under the wrong language.** A skill's code flag (`runnable`, "code tasks can practise it") is decided
when it is drafted, against the rule of the course's language then. Before TypeScript had one, every course was drafted
against Python's ("plain Python and the course's packages … false when it isn't about Python at all"), so a TypeScript
course drafted then has flags a model guessed at. Redrafting the whole course would replace them, but costs a full
draft with Opus and loses edits. **Re-check for <language>** in Admin → Practice's course bar (`lib/practice/recheck.ts`,
`recheckCourseCodeTasks`) instead asks DeepSeek, 24 skills a call, to read each skill with the drafter's own rule for the
course's language, and changes only the flag: keys, labels, prerequisites, approvals and tasks stay. It runs from the
page, batch by batch, with its progress and what changed; a few US cents for a whole course. It reaches learners with
the next published version.

Tried on 2026-11-22 locally: eight lessons of the TypeScript course drafted the way production's were (the Python rule,
which `draftPrompt("python")` returns word for word) flagged 24 of 43 skills for code, close to production's 341 of 550.
The flags were inconsistent: every skill of 07.05 (conditional types, checkable by tsc) was questions only, and so was
"read TS18046 and TS2322", while "choose type or interface" (a judgement) got code. The re-check changed 12: ten in the
right direction by my reading (every type-level skill to code, the judgement to questions), two debatable ("diagnose
TS2769…" to questions only, though tsc in one file reports it, and a module augmentation skill). A second run changed 2
more borderline skills, so check a few in the skill editor afterwards; any skill can be switched by hand there.

**What the TypeScript course asks for.** Modules 00 to 09 (written so far) are plain TypeScript: predict what code
prints or what type something has, fix the compiler's error, write a function from scratch, with Node 26 running the
`.ts` file (it strips the types) and `tsc` 7 checking it with the course's strict tsconfig. The practice does the same:
one file, the course's compiler settings, Node's built-in modules. It doesn't cover what needs more than one file and
Node: npm packages (Express, Zod, Vitest, NestJS, TypeORM), an HTTP server, a database, `tsconfig` files and the shell.
Skills about those (the course's modules 10 to 25 mostly) are drafted as not runnable and get questions, explanations and
the coach, as the SRE course's do.

**The sandbox** (`infra/lab/grader/ts-sandbox`, image `lab-ts-sandbox`): Node.js 26.13.1, TypeScript 7.0.2 and
@types/node 26.6.6, the versions the course's lessons were checked with. The existing grader runs a TypeScript answer
in it when the request says `language: "typescript"`, with everything else as for Python: a throwaway container, no
network, read-only but `/tmp`, 256 MB, one CPU, 64 processes, the time limit and gVisor. No new service, port or route.

**A run** (`infra/lab/grader/harness-ts.mjs`): the course's two jobs, in its order. `tsc` checks the answer and the
task's tests together (strict, Node's types, `lib: esnext`, `module: nodenext`, `erasableSyntaxOnly`, every file a module),
then Node runs them. The tests come after the code in the same module and use its names directly, as in Python; they
are `test("name", () => { assert.equal(…) })` calls, with `test` and `assert` (node:assert/strict) already there, so the
learner's line numbers stay their own. With tests, a compile error is a check of its own, listed first ("compiles with
no errors (tsc)") with each error's line and TS code, and an answer passes only when it compiles and every test passes.
That lets a task check types too: a test with `// @ts-expect-error` before a line fails when that line compiles (an
impossible state that should be refused). Without tests (a snippet, the scratchbook), a compile error is the run's error
and the output is still shown. The result carries `diagnostics` (tsc's errors) besides the Python fields. About 0.3 s a
run on a PC; `pnpm grader:check --typescript` checks right, wrong and hostile answers (on 2026-11-22, against the
grader on Docker Desktop, all 14 TypeScript checks passed and the 15 Python ones as before).

**Writing and proving.** The writer gets the instructions of the course's language (`systemPrompt(language)` in
`lib/practice/tasks.ts`: Python's are word for word what they were). For TypeScript: one ES module, Node's built-in
modules only, strict, no `enum`, `namespace` or parameter properties, tests as `test(…)` calls, `@ts-expect-error` for
what must not compile, `console.log` of strings and numbers (objects through `JSON.stringify`). The proofs are Python's:
a predict snippet must compile and print the key, a code task's reference must compile and pass at least two tests while
the starter and a wrong solution fail, a debug task's buggy code must fail (a compiler error counts) and its fix pass.
Drafting a lesson (`draftPrompt`) tells the model what a TypeScript task can practise, so `runnable` means "one
TypeScript file can practise it"; the missing-prerequisite diagnosis proposes JavaScript background instead of Python.
The admin page names the course's language ("TypeScript code tasks").

**The scratchbook in TypeScript.** A "TypeScript" button; the editor checks the code as it's typed (Monaco's own
TypeScript, set strict and without the browser's globals: `lib/monaco-typescript.ts`) and shows types on hover. Run sends
it to the sandbox: the console shows tsc's errors (amber, with the line marked in the editor) or "tsc: no errors", then
what Node printed, or the error it hit (red). The editor's checks help; the sandbox's tsc is the judge, as the course says
of the playground and the project. Its AI is told about TypeScript and the two jobs. The Python Compass's cards are
Python's, so they don't show. Its code is kept apart from the course's Python code in the browser.

**On the practice page**, a code task's editor is in the task's language, and a failed run lists the compiler's errors in
full under the compile check.

Tried on 2026-11-22 locally, with the course imported from its folder (111 lessons) and the grader on Docker Desktop:
Opus drafted lesson 04.03's skills (4: the "why" skill not runnable, three runnable) and Sonnet wrote a predict, a code
and a debug task, each proven on the first try in 9 to 15 s (the code task's tests included a `@ts-expect-error` check
that a mixed object can't compile). On the page, the predict task was answered right; the code task with optional
properties instead of a union ran but failed the compile check (the `@ts-expect-error` lines compiled), then the union
passed all 6 checks and was recorded with 3 attempts. The scratchbook showed TS2322 on line 2 and Node's `105` for
lesson 00.03's example. The Python course's scratchbook still answered `→ 15` through the changed grader.

## Roadmap

- A mock screening: an interviewer that asks a course's screening questions aloud, listens to a long answer, asks one
  or two follow-ups, and grades against the lesson's model answer (`docs/voice.md`).
- A placement quiz, so someone who already knows a topic can skip ahead (lk-practice supports placement credit).
- Reminders by email.
- Closing hypotheses left open for weeks (a probe whose task couldn't be written), with `close-hypothesis`.
- Admins redrafting a lesson keep skills added from discoveries (their keys start with `found.`); today a redraft may
  drop them like any skill the new draft doesn't name.

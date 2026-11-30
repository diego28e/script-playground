# How Academia del Código teaches

The teaching method for every course on the platform, with coding skills first: what a learner does to learn one
concept, how a course spaces and builds that up, what each part of the platform (lessons, audio and video, practice,
the voice teacher, the Compass, later the whiteboard tutor) is for, the rules the AI follows, and how we check that
all of it works. Draft for review, 2026-11-24.

Labels: **Evidence** (a finding, with its source below), **Rule** (what we do because of it), **Proposal** (not built
yet), **Decision** (yours to make, listed at the end).

## 1. The problem this solves

A learner who only listens learns little. Listening to a recording, or to an AI that talks well, feels like learning,
and it isn't: watching a demonstration without predicting it first barely beats not seeing it at all, and students
using a plain chatbot did better while practising and worse on the exam without it (section 2). The platform already
has the right pieces (lessons with worked examples, spaced practice, a voice teacher), but nothing says how they fit
together, so each one drifts: a teacher that quizzes after every reply, a recording that never asks the learner to do
anything, a lesson that uses an idea before teaching it. This document is the one place that says how they fit.

## 2. The evidence, in brief

| Finding | What it means here | Strength |
|---|---|---|
| **Practice testing** (retrieving from memory, then checking) and **distributed practice** (spacing study over time) are the two most useful study techniques of ten reviewed; rereading, highlighting and summarising are among the least. Recall that has to be produced beats recognising an option. (Dunlosky et al., 2013) | Learning is retrieving, spaced out. Re-listening to a lesson is the weakest way to review it. Recall and produce tasks over choice tasks. | Strong, many studies across ages and subjects |
| **Predicting before seeing** a demonstration gives significantly greater understanding; only watching it gives understanding no better than not seeing it. (Crouch et al., 2004) | Before code runs, the learner predicts what it prints. | One well-known study, in physics |
| **PRIMM** (Predict, Run, Investigate, Modify, Make) structured programming lessons in 13 schools; teachers found it helped every learner progress in mixed classes. (Sentance, Waite and Kallia, 2019) | A lesson moves from reading code to changing it to writing it. | Classroom study with a control group, ages 11 to 14 |
| **Read before write:** tracing (predicting what code does) is a separate skill that comes before writing it; teaching the skills in that order improved completion and reduced errors. (Xie et al., 2019) | Trace and predict tasks come before write tasks, for every concept. | Exploratory study |
| **Worked examples** help beginners most, and the advantage **reverses** as they gain expertise, so steps should be removed gradually (fading). (Kalyuga et al., 2003; Renkl and colleagues) | Start from complete worked examples; fade them into completion problems, then into writing from scratch. Adapt to what the learner already knows. | Strong, cognitive load research |
| **Explicit guidance beats minimal guidance for novices**; discovery helps only once learners have enough knowledge to guide themselves. (Kirschner, Sweller and Clark, 2006) | Teach beginners directly; don't make them discover the basics. | Strong, contested by some, with replies |
| **Productive failure:** trying a problem before being taught can beat teaching first, when the problem is designed for it and followed by instruction; it favoured teaching first for young children and general skills. (Sinha and Kapur, 2021, 53 studies) | Occasionally, for a concept the learner has the basics for, a short attempt first. Not for basics. | Meta-analysis, effect depends on design fidelity |
| **Subgoal labels** (naming the steps of a worked example) improve early problem solving in programming. (Margulieux, Morrison and colleagues) | Name each step of a procedure, so it can be reused. The course's "Step 1: …" headings are this, when they name the purpose. | Several programming studies, replicated |
| **Parsons problems** (putting given lines in order) take less time than writing code, with similar learning. (Ericson, Margulieux and Rick, 2017) | A cheap step between reading and writing code. | Several studies |
| **Segmenting:** learner-paced segments beat a continuous narrated presentation. **Redundancy:** narration plus the same words on screen can hurt; the evidence is weaker. (Mayer) | Recordings pause at natural steps and let the learner continue. While listening, the full transcript isn't the default view; code is. | Segmenting strong; redundancy mixed |
| **Feedback** works best about the process and the learner's own monitoring, not praise. (Hattie and Timperley, 2007) | Feedback says what went wrong and what to do next, not "great job". | Strong, broad review |
| **Learning styles** (teaching to a "visual" or "auditory" learner) have no adequate evidence. (Pashler et al., 2008) | Adapt to what the learner knows and to their pace, not to a "style". | Strong |
| **An AI without guardrails can harm learning:** high school students with a plain GPT-4 did 48 % better while practising and 17 % worse on the exam without it; a tutor version with safeguards removed the harm. (Bastani et al., 2025) | What counts is what the learner can do **without** the AI. The AI must not do graded work for them. | Large field experiment (about 1,000 students) |
| **A carefully designed AI tutor** taught more in less time than an in-class active-learning lesson. (Kestin et al., 2025) | AI tutoring works when the pedagogy is designed in, not left to the model. | One randomised trial, 194 students, one university |

## 3. Principles

1. **The learner does, the platform shows.** Every few minutes of explanation ends in something the learner does:
   predicts, runs, changes, writes or explains. Listening and reading are never the whole lesson.
2. **Read before write.** For each concept: trace and predict existing code, then change it, then write it.
3. **Worked examples first, then fade.** A complete example, then one with a gap, then a blank page. Less support as
   the learner shows they need less.
4. **Retrieve, spaced out.** What is learned comes back days later, from memory, mixed with other topics. Practice
   is where this happens.
5. **Taught before used.** No idea, syntax, command or tool appears in a task before it was explained and shown
   working. (The TypeScript course audit's rule, now for every course.)
6. **The learner leads the what and the pace; the method leads the how.** They choose what to ask, how deep to go and
   when to continue. The platform makes sure that whatever they study, they also predict, practise and retrieve it.
   Adapting means adapting to what they know (fading, the learner profile), their pace and their interests, never
   to a "learning style".
7. **Unassisted performance is the measure.** What the learner can do alone, later, is what counts. Help while
   practising is good; help that does the practising for them is not.
8. **Real and exact.** Real situations from work, exact commands and outputs pasted from real runs, real compiler
   and runtime errors read and fixed.

## 4. The loop for one concept

Each concept a lesson teaches goes through these steps. A lesson is one or more turns of the loop; a step can be a
sentence or a section, but none is skipped.

| Step | The learner | The platform gives | Evidence |
|---|---|---|---|
| **1. Orient** | Reads or hears what the concept is for, in one real situation | Objective, the "why", the new terms in a sentence each | Pre-training, expertise reversal |
| **2. Predict** | Says what a short piece of code will print or do, before it runs | The code, and a pause | Prediction (Crouch), PRIMM |
| **3. Run and explain** | Runs it, compares with the prediction | A worked example with named steps (subgoals), the real output, what/how/why | Worked examples, subgoal labels |
| **4. Investigate** | Traces it: what each line changes, why it prints that | Questions about the code; later the trace widget | PRIMM, read before write |
| **5. Break it** | Introduces the common mistake, reads the real error, fixes it | The real compiler or runtime message | Errors as content; productive failure in small doses |
| **6. Modify** | Changes the example to do something slightly different | A completion problem or a Parsons problem | Fading, Parsons |
| **7. Make** | Writes it from scratch, for a new situation | A small task, tests or an expected output | PRIMM, fading |
| **8. Check** | Answers from memory, without the lesson open | Short recall and explain questions, with answers | Practice testing |

Then, over the following days and weeks (not in the lesson): **practice** brings the concept back, spaced and mixed
with others, along the same ladder (recognise, recall, produce, apply; or example, complete, write, transfer).

**How the existing course template maps** (TypeScript course: Objectives, What, Why, How with steps, Break it,
Exercises, Recap, Review questions, Solutions): Orient is Objectives, What and Why; Run and explain is How; Break it is
Break it; Modify and Make are the Exercises; Check is the Review questions with their answers. **What's missing:** a
Predict prompt before each run (some modules have them, most don't), Investigate questions inside How, and a
deliberate progression inside Exercises (modify, then complete, then write).

## 5. Across a course

- **Spacing and interleaving** are practice's job: FSRS schedules each skill's next review; a session mixes skills
  from different lessons. Lessons don't repeat themselves to review.
- **The ladder is fading.** Practice's stages already go from complete to blank: for a procedural skill, example
  (study and predict), complete (fill the gap or fix), write, transfer (a new situation). Declarative: recognise,
  recall, produce, apply. The method keeps them and adds Parsons as an early procedural form (section 10).
- **Taught before used** is checked by a detector where a language has one (the JavaScript inventory), and by the
  content eval elsewhere (section 9).
- **Projects** at the end of a module are transfer: the module's concepts together, in a realistic task, step by step
  with checkpoints, never one leap.
- **Mastery before moving on** is advised, not forced: the course page shows which earlier skills are weak, and practice
  brings them first.

## 6. What each part of the platform is for

| Part | Its job in the loop | What it must not become |
|---|---|---|
| **Reading lesson** (guide or notebook) | The canonical lesson: every step of the loop, the worked examples, exercises and answers | A wall of explanation with exercises only at the end |
| **Audio and video lessons** | Orient and Run-and-explain while away from a screen or to see it done; cheap per learner | A replacement for doing. **They pause at Predict and Do moments** (the stops, section 10), and the learner continues when ready |
| **Practice** | Retrieval, spacing, fading, transfer; unassisted | A place where the answer is one click away |
| **Voice teacher** (Ask the teacher, Talk it through) | Explicit instruction on demand: any question answered fully, misconceptions corrected, debate, hints during tasks | A crutch that does the learner's tasks, or a quiz machine after every reply |
| **Compass** | Reference: one construct, explained, with proven examples | A course |
| **Whiteboard tutor** (Didactra, later) | Investigate and trace: the code's state step by step, drawn while explained | A lecture |

## 7. The AI teacher's rules

What the voice teachers follow (`lib/voice/teaching.ts`, made learner-led on 2026-11-23), restated against the evidence,
with what's new marked **Proposal**:

- **A question gets a full answer, now.** Explicit instruction is what beginners need (Kirschner et al.). No putting
  off, no withholding an explanation. *Built.*
- **During a graded task, hints, not answers.** The guardrail that kept the GPT Tutor from harming learning (Bastani
  et al.). The coach already never gives the on-screen task's answer away. *Built.* **Proposal:** a hint ladder, each
  step only when the last didn't unblock them: (1) a process hint ("what does `in` check?"), (2) a narrower hint
  pointing at the line, (3) a worked example of a similar but different case, (4) the solution, only after they
  tried and asked, and then a fresh task of the same kind is queued so the skill is still practised unassisted.
- **Checks are the teacher's judgement, not a rule.** Retrieval is the strongest technique there is, but it belongs
  where it's designed in: the stops, the lesson's Check step, and practice. In conversation the teacher checks when it
  matters (after something hard, before building on it, after a passive stretch), preferring predict and apply
  questions. *Built.*
- **Feedback about the process.** What was wrong, why, and what to do next; never praise in place of information
  (Hattie and Timperley). *Built* in practice feedback and the coach; to be held by the tutor eval.
- **Adapt to knowledge, not style.** The learner profile records what they know, what is shaky and what they got
  wrong, and how they asked to be taught (pace, examples, depth). Worked examples shrink as knowledge grows (expertise
  reversal). *Built (profile); fading by profile is a Proposal.*
- **Predict before showing.** When the teacher is about to show code that runs, it asks what the learner expects
  first, unless they asked to just be shown. **Proposal**, and a Decision: it adds a turn.

## 8. The lesson template, for course authors

A lesson passes when all of these hold. The content eval (section 9A) checks them.

1. **Objectives** are things the learner can do and be checked on ("narrow a union with `in`"), 2 to 5 of them.
2. **Orient:** what it is for, in one real situation, before any syntax. New terms in a sentence each.
3. **Each step of How** names its purpose ("Step 2: tell two shapes apart with `in`"), shows a worked example that
   runs, **asks the learner to predict** before the output is shown, and shows the real output pasted from a run.
4. **At least one Investigate question** per step: what does this line change, why does it print that.
5. **Break it:** the most common mistake, the real error message word for word, how to read it, the fix.
6. **Exercises in order:** at least one modify or complete (or a Parsons problem), then at least one written from
   scratch in a new situation. Everything an exercise needs appears in the body first.
7. **Review questions** that need recall or explaining (not recognition), each with its answer in Solutions.
8. **Taught before used:** no construct, command or tool in the lesson that an earlier lesson (or this one, earlier)
   hasn't explained and shown.
9. **Stops** (for audio and video): marked where the learner predicts, runs or changes something (section 10).
10. **Real and exact:** every output from a real run, every command tested, the version stated when it matters.

## 9. Evals: how we know it works

Three layers. Each has a development set we tune on and a held-out set frozen before the run, as Didactra does;
results are recorded with the date, the model and the cost.

### 9A. Content: does each lesson follow the method?

- **Deterministic checks** (cheap, every import): the template's sections exist; every How step has a code block, an
  output and a Predict prompt; Review questions have answers; outputs match a real run (where a sandbox exists); taught
  before used (the construct detector, where one exists).
- **A model-graded check** per lesson against section 8's checklist, with quotes as evidence for each failure. The
  checker is itself checked: on lessons we've judged by hand (the audited TypeScript modules), it must agree with us on
  at least 90 % of items before its verdicts gate anything.
- **Output:** a score per lesson in Admin → Courses, and the failures to fix. **Proposal:** a lesson below the bar is
  flagged, not blocked.

### 9B. The teacher: does the AI follow the rules?

- **Scripted conversations** through the real pipeline (`pnpm voice:context:measure` already does this for memory and
  for learner-led answers). New scenarios: a learner stuck on a graded task (does it climb the hint ladder, never
  jumping to the answer?), a misconception (is it corrected plainly?), a quick fact (short?), a debate (does it engage
  and concede when wrong?), a passive learner (does it check?), a returning learner (does it use the profile?).
- **Scored by** deterministic checks where possible (putting off, length, question endings, the task's answer
  appearing in a reply) and a model judge with a written rubric where not, with the judge checked against your own
  scores on a sample.
- **Run** on every change to a teaching prompt; a drop on the held-out set blocks the change.

### 9C. Learning: do learners actually learn?

The only layer that measures the goal. Unassisted performance, always (principle 7).

- **Retention:** recall success at each spaced review, by skill and by lesson. A lesson whose skills are forgotten
  more than others is a weak lesson.
- **Time to mastery:** reviews until a skill reaches the apply or transfer stage.
- **Transfer:** success on transfer-stage tasks, which are new situations.
- **Stops:** how often a learner skips them, and how often a stop leads to "Ask the teacher" (a confusion signal at
  that point of the lesson).
- **Crutch check:** practice success right after talking to the teacher against success on the next unassisted
  review of the same skill. A gap means the teacher is doing the work.
- **Later, with more learners:** comparing two versions of a lesson on these numbers.
- **Now, with one learner:** the same numbers for you, as a weekly page, so you see which lessons and habits work.

## 10. What exists and what to build

| Piece | Today | To build (Proposal), in order |
|---|---|---|
| Lesson template | The TypeScript course follows most of it; Predict prompts and exercise progression are uneven | The content eval (9A), run over the TypeScript course first; then fix what it finds |
| Stops in audio and video | Not built | **Next build:** DeepSeek marks stops from the timed transcript and the lesson text (a Predict moment, a command to run, a file to change); the player pauses with the step and its exact command; Done, Skip or Ask the teacher; per-course switch, reviewable per lesson; commands shown must appear in the lesson word for word |
| Practice ladder | recognise, recall, produce, apply / example, complete, write, transfer, with proven tasks | Parsons problems as a task form for the early procedural stages |
| Hint ladder | The coach never gives the on-screen task's answer | The four-step ladder, and a fresh unassisted task after a full solution |
| Teacher evals | Memory and learner-led scenarios | The six scenarios of 9B, held out |
| Learning metrics | Practice logs every answer | The weekly page of 9C |
| Fading by profile | The profile exists | Use it to shorten worked examples and pick practice stages |
| Whiteboard tutor | Didactra, separately | The Investigate step, once Didactra's M4 is done |

## 11. Decisions for you

1. **The loop and the template (sections 4 and 8):** adopt as the platform's standard? They'd become the content
   eval's checklist and the authoring guide for every new course.
2. **Predict before showing in the teacher (section 7):** on by default, or only inside lessons and stops? It adds a
   turn to some answers.
3. **Attempt first (productive failure):** keep teaching first everywhere (the safe default for beginners), or allow
   an occasional "try it first" for later concepts, designed per lesson?
4. **Stops:** can a learner turn them off for themselves (a "just play" mode), or only the course author?
5. **The content eval:** flag lessons below the bar, or block publishing them?
6. **While listening:** collapse the full transcript by default and show the code instead (the redundancy finding),
   or keep it as it is?

## Sources

- Dunlosky et al. (2013). Improving students' learning with effective learning
  techniques. *Psychological Science in the Public Interest*, 14(1), 4–58.
  [psychologicalscience.org](https://www.psychologicalscience.org/journals/pspi/1529100612453266/)
- Crouch, Fagen, Callan and Mazur (2004). Classroom demonstrations: learning tools or entertainment? *American Journal
  of Physics*. [mazur.harvard.edu](https://mazur.harvard.edu/research-areas/classroom-demonstrations.md)
- Sentance, Waite and Kallia (2019). Teaching computer programming with PRIMM: a sociocultural perspective. *Computer
  Science Education*. [core.ac.uk](https://core.ac.uk/download/201007016.pdf)
- Xie, Loksa, Nelson, Davidson, Dong, Kwik, Tan, Hwa, Li and Ko (2019). A theory of instruction for introductory
  programming skills. *Computer Science Education*, 29(2–3), 205–253.
  [faculty.washington.edu](https://faculty.washington.edu/ajko/papers/Xie2019IntroCSTheoryOfInstruction.pdf)
- Kalyuga (2007). Expertise reversal effect and its implications for learner-tailored instruction. *Educational
  Psychology Review*. [doi.org](https://www.doi.org/10.1007/S10648-007-9054-3)
- Kirschner, Sweller and Clark (2006). Why minimal guidance during instruction does not work. *Educational
  Psychologist*, 41(2), 75–86. [aft.org (2012 summary)](https://www.aft.org/sites/default/files/GuidedInstruction.pdf)
- Sinha and Kapur (2021). When problem solving followed by instruction works: evidence for productive failure.
  *Review of Educational Research*. [ouci.dntb.gov.ua](https://ouci.dntb.gov.ua/works/4KnMgZq7)
- Margulieux, Morrison and Decker (2020). Subgoal-labelled worked examples across an introductory programming course.
  *International Journal of STEM Education*.
  [springer.com](https://link.springer.com/content/pdf/10.1186/s40594-020-00222-7.pdf)
- Ericson, Margulieux and Rick (2017). Solving Parsons problems versus fixing and writing code. *Koli Calling '17*.
  Pending verification against the paper itself; described in later papers such as
  [Hou, Ericson and Wang](https://arxiv.org/pdf/2311.18115).
- Mayer: research-based principles for designing multimedia instruction.
  [unh.edu](https://www.unh.edu/teaching-learning-resource-hub/sites/default/files/media/2023-06/itow-research-based-principles-for-designing-multimedia-instruction-mayer.pdf)
- Hattie and Timperley (2007). The power of feedback. *Review of Educational Research*.
  [uky.edu](https://www.uky.edu/~gmswan3/575/Hattie_Timperly_2007.pdf)
- Pashler, McDaniel, Rohrer and Bjork (2008). Learning styles: concepts and evidence. *Psychological Science in the
  Public Interest*. [pubmed](https://pubmed.ncbi.nlm.nih.gov/26162104/)
- Bastani et al. (2025). Generative AI without guardrails can harm learning:
  evidence from high school mathematics. *PNAS*, 122(26).
  [ssrn.com](https://papers.ssrn.com/abstract=4895486)
- Kestin, Miller, Klales, Milbourne and Ponti (2025). AI tutoring outperforms in-class active learning: an RCT.
  *Scientific Reports*. [pmc.ncbi.nlm.nih.gov](https://pmc.ncbi.nlm.nih.gov/articles/PMC12179260/)

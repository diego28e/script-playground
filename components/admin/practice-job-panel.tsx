"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AlertTriangle, CheckCircle2, Play, X } from "lucide-react";
import { getPracticeJob, startClaudeCodeRun, startPracticeJob, stopPracticeJobAction } from "@/actions/practice-jobs";
import type { PracticeJobView } from "@/lib/practice/jobs";
import { Button } from "@/components/ui/button";
import { DotLoader } from "@/components/ui/dot-loader";
import { cn } from "@/lib/utils";

// A course's practice job on the admin page (lib/practice/jobs.ts, docs/practice.md "Jobs"): the practice worker on
// the lab server does the work; this page starts it, stops it and shows how it's going, polling every few seconds
// while it runs. The page can be closed: the job carries on, and opening the page again shows where it is.
// A Claude Code job moves only while a run of the scheduled task is going, a batch per run: between runs the panel says
// the last run ended and what it did, with a button for the next one, and a toast tells the admin when a run ends.

/** While work is going: the job's own view is small. */
const POLL_MS = 3_000;
/** A Claude Code job between runs: nothing changes until the next run starts. */
const IDLE_POLL_MS = 20_000;
/** The page's own counts (drafted lessons, tasks per stage) are read again at most this often while a job runs. */
const PAGE_REFRESH_MS = 60_000;
const DISMISSED_KEY = "adc.practiceJob.dismissed";

/** "20 drafted", "18 drafted, 2 rejected": what one run finished. */
function runTally(run: NonNullable<PracticeJobView["lastRun"]>, noun: string) {
  return [`${run.ok} ${noun}`, run.rejected ? `${run.rejected} rejected` : "", run.failed ? `${run.failed} failed` : ""].filter(Boolean).join(", ");
}

const duration = (seconds: number) =>
  seconds < 90 ? `${Math.max(1, Math.round(seconds))} s` : seconds < 5400 ? `${Math.round(seconds / 60)} min` : `${(seconds / 3600).toFixed(1)} h`;

function readDismissed(): string | null {
  try {
    return window.localStorage.getItem(DISMISSED_KEY);
  } catch {
    return null;
  }
}

/** The course's latest job, kept fresh while it runs, with start and stop. */
export function usePracticeJob(courseId: string) {
  const router = useRouter();
  const [job, setJob] = useState<PracticeJobView | null>(null);
  const [starting, setStarting] = useState(false);
  const [startingRun, setStartingRun] = useState(false);
  const wasActive = useRef(false);
  const wasWaiting = useRef<boolean | null>(null);

  const refresh = useCallback(async () => {
    const next = await getPracticeJob(courseId).catch(() => undefined);
    if (next === undefined) return; // A network blip: the next poll tries again.
    setJob(next);
  }, [courseId]);

  useEffect(() => {
    const first = setTimeout(() => void refresh(), 0);
    return () => clearTimeout(first);
  }, [refresh]);
  // Polled while a job is active, more slowly between Claude Code runs, and not at all while the tab is hidden.
  const idle = Boolean(job?.active && job.runner === "CLAUDE_CODE" && job.waitingForRun);
  useEffect(() => {
    if (!job?.active) return;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, idle ? IDLE_POLL_MS : POLL_MS);
    const onShow = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onShow);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onShow);
    };
  }, [job?.active, idle, refresh]);
  // The page's counts (tasks per stage, drafted lessons) follow the job: read again when it ends, when a Claude Code
  // run ends, and otherwise at most once a minute while items finish. That reads every course's lessons and skills,
  // so it's never done on every poll.
  const finishedCount = job ? job.counts.ok + job.counts.rejected + job.counts.failed : 0;
  const lastPageRefresh = useRef(0);
  // The count the page's data last matched; null until the job is first seen (the page has just loaded it).
  const refreshedAt = useRef<number | null>(null);
  useEffect(() => {
    const ended = wasActive.current && job && !job.active;
    wasActive.current = Boolean(job?.active);
    if (!job) return;
    if (refreshedAt.current === null) {
      refreshedAt.current = finishedCount;
      lastPageRefresh.current = Date.now();
      return;
    }
    if (ended || (idle && finishedCount !== refreshedAt.current)) {
      refreshedAt.current = finishedCount;
      lastPageRefresh.current = Date.now();
      router.refresh();
      return;
    }
    if (job?.active && finishedCount !== refreshedAt.current && Date.now() - lastPageRefresh.current >= PAGE_REFRESH_MS) {
      refreshedAt.current = finishedCount;
      lastPageRefresh.current = Date.now();
      router.refresh();
    }
  }, [job, idle, finishedCount, router]);
  // A Claude Code run ending is the admin's cue to start the next one: said once, when the page sees it happen.
  useEffect(() => {
    if (!job || job.runner !== "CLAUDE_CODE") {
      wasWaiting.current = null;
      return;
    }
    const waiting = job.active && job.waitingForRun;
    const ended = wasWaiting.current === false && (waiting || !job.active);
    wasWaiting.current = waiting;
    if (!ended) return;
    const noun = job.kind === "WRITE_TASKS" ? "written" : "drafted";
    const did = job.lastRun ? runTally(job.lastRun, noun) : "nothing finished";
    if (!job.active) toast.success(job.status === "DONE" ? `Claude Code finished the job: ${job.counts.ok} ${noun} in all.` : `The Claude Code job ended (${job.status.toLowerCase()}).`, { duration: 15000 });
    else toast.success(`Claude Code's run ended: ${did}. ${job.counts.pending} left for the next run.`, { duration: 20000 });
  }, [job]);

  const start = async (kind: "WRITE_TASKS" | "DRAFT_LESSONS", model?: string, changedOnly = false) => {
    setStarting(true);
    const result = await startPracticeJob(courseId, kind, model, changedOnly).catch(() => null);
    setStarting(false);
    if (!result?.success) {
      toast.error(result?.error ?? "The job couldn't be started. Try again.");
      return;
    }
    setJob(result.job);
    const what = `${result.job.total} ${kind === "WRITE_TASKS" ? "tasks to write" : "lessons to draft"}`;
    const claude = result.claudeCode;
    if (!claude) toast.success(`Started: ${what} on the server. You can close this page.`);
    else if (claude.fired) {
      toast.success(`Queued for Claude Code: ${what}. A run started now; you can close this page.`, {
        duration: 12000,
        action: claude.sessionUrl ? { label: "Open the run", onClick: () => window.open(claude.sessionUrl!, "_blank", "noopener") } : undefined,
      });
    } else toast.success(`Queued for Claude Code: ${what}. It didn't start now (${claude.reason}).`, { duration: 15000 });
  };

  const stop = async () => {
    if (!job?.active) return;
    // Shown at once; the worker finishes the items in progress, then the job reads "Stopped".
    // A queued job, or one Claude Code works on, stops at once (lib/practice/jobs.ts stopPracticeJob).
    const atOnce = job.status === "QUEUED" || job.runner === "CLAUDE_CODE";
    setJob({ ...job, status: atOnce ? "STOPPED" : "STOPPING", active: !atOnce });
    const result = await stopPracticeJobAction(job.id).catch(() => null);
    if (!result?.success) toast.error(result?.error ?? "The job couldn't be stopped. Try again.");
    void refresh();
  };

  /** Starts the next Claude Code run on the job (its API trigger). */
  const startRun = async () => {
    if (!job) return;
    setStartingRun(true);
    const result = await startClaudeCodeRun(job.id).catch(() => null);
    setStartingRun(false);
    if (!result?.success) {
      toast.error(result?.error ?? "The run couldn't be started. Try again.");
      void refresh();
      return;
    }
    wasWaiting.current = false;
    setJob(result.job);
    toast.success("The next Claude Code run is starting. You can close this page.", {
      duration: 12000,
      action: result.sessionUrl ? { label: "Open the run", onClick: () => window.open(result.sessionUrl!, "_blank", "noopener") } : undefined,
    });
  };

  return { job, start, stop, starting, startRun, startingRun };
}

/** A job in progress, or how the last one ended (until closed). */
export function PracticeJobPanel({ job, onStartRun, startingRun = false }: { job: PracticeJobView | null; onStartRun?: () => void; startingRun?: boolean }) {
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [showProblems, setShowProblems] = useState(false);
  useEffect(() => {
    const read = setTimeout(() => setDismissed(readDismissed()), 0);
    return () => clearTimeout(read);
  }, []);
  if (!job || (!job.active && dismissed === job.id)) return null;

  const finished = job.counts.ok + job.counts.rejected + job.counts.failed;
  const writing = job.kind === "WRITE_TASKS";
  const noun = writing ? "written" : "drafted";
  const tally = `${job.counts.ok} ${noun}, ${job.counts.rejected} rejected, ${job.counts.failed} failed`;
  const dismiss = () => {
    try {
      window.localStorage.setItem(DISMISSED_KEY, job.id);
    } catch {
      // Storage refused: it hides for this visit.
    }
    setDismissed(job.id);
  };
  // Skills that keep failing even after repairs: their tasks likely need what the sandbox doesn't have.
  const struggling =
    job.struggling.length > 0 ? (
      <p className="w-full text-xs text-amber-700 dark:text-amber-300">
        Keep failing their proof, even after repairs: {job.struggling.map((skill) => `${skill.skillKey} (${skill.rejected})`).join(", ")}. If they need a live
        service (LangSmith, an API), mark them &ldquo;questions only&rdquo; in the skill editor.
      </p>
    ) : null;
  const problems =
    job.problems.length > 0 ? (
      <div>
        <button type="button" onClick={() => setShowProblems(!showProblems)} className="text-xs text-muted-foreground hover:text-foreground">
          {showProblems ? "Hide" : "Show"} {job.problems.length} {job.problems.length === 1 ? "problem" : "problems"}
        </button>
        {showProblems && (
          <ul className="mt-2 max-h-60 space-y-1 overflow-y-auto text-xs">
            {job.problems.map((problem, index) => (
              <li key={index} className="flex gap-2">
                <span className="shrink-0 font-mono text-muted-foreground">{problem.label}</span>
                <span className={cn("shrink-0", problem.status === "FAILED" ? "text-destructive" : problem.status === "PENDING" ? "text-amber-700 dark:text-amber-300" : "text-muted-foreground")}>
                  {problem.status === "PENDING" ? "retrying" : problem.status.toLowerCase()}
                </span>
                <span className="min-w-0">{problem.why}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    ) : null;

  // A Claude Code job between runs: the last run did its batch and ended, and nothing more happens until the next one.
  if (job.active && job.runner === "CLAUDE_CODE" && job.waitingForRun) {
    const left = job.counts.pending + job.counts.running;
    const ran = job.lastRun !== null;
    return (
      <div role="status" aria-live="polite" className="w-full space-y-2 rounded-xl border border-emerald-500/40 bg-emerald-500/5 px-4 py-3 text-sm">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          {ran ? <CheckCircle2 className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" /> : null}
          <span className="font-medium">{ran ? "Claude Code's run ended" : "Waiting for a Claude Code run"}</span>
          <span className="text-muted-foreground">
            {job.lastRun ? `${runTally(job.lastRun, noun)} · ended ${new Date(job.lastRun.endedAt).toLocaleString()} · ` : ""}
            {left} of {job.total} left
          </span>
          <span className="flex-1" />
          {job.canStartRun && onStartRun ? (
            <Button size="sm" onClick={onStartRun} disabled={startingRun}>
              <Play className="size-3.5" aria-hidden="true" />
              {startingRun ? "Starting…" : ran ? "Start the next run" : "Start a run"}
            </Button>
          ) : null}
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-background" aria-hidden="true">
          <div className="h-full rounded-full bg-emerald-600/70 transition-[width] duration-700" style={{ width: `${(finished / Math.max(1, job.total)) * 100}%` }} />
        </div>
        <p className="text-xs text-muted-foreground">
          {job.canStartRun
            ? `Nothing is being ${noun} now. Each run does a batch and ends; start the next one when you're ready, or leave it to the task's schedule.`
            : `Nothing is being ${noun} now. Each run does a batch and ends: click "Run now" on the task's page on claude.ai for the next one, or give the task a schedule.`}{" "}
          {tally} so far.
        </p>
        {struggling}
        {problems}
      </div>
    );
  }

  if (job.active) {
    const claude = job.runner === "CLAUDE_CODE";
    // A Claude Code run that was just started hasn't claimed anything yet.
    const state =
      job.status === "STOPPING"
        ? "Stopping: finishing the items in progress"
        : claude && job.running.length === 0
          ? "A Claude Code run is starting"
          : job.status === "QUEUED"
            ? "Waiting for the worker"
            : writing
              ? "Writing missing tasks"
              : "Drafting lessons";
    return (
      <div className="w-full space-y-2" role="status" aria-live="polite">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <DotLoader />
          <span className={cn("font-medium", job.status === "STOPPING" && "text-muted-foreground")}>{state}</span>
          <span className="font-mono text-xs tabular-nums text-muted-foreground">
            {finished} of {job.total}
          </span>
          <span className="flex-1" />
          <span className="text-xs tabular-nums text-muted-foreground">
            {tally}
            {job.secondsLeft !== null && job.status === "RUNNING" ? ` · about ${duration(job.secondsLeft)} left` : ""}
          </span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-background" aria-hidden="true">
          <div className="h-full rounded-full bg-foreground/70 transition-[width] duration-700" style={{ width: `${(finished / Math.max(1, job.total)) * 100}%` }} />
        </div>
        {job.running.length > 0 && (
          <p className="truncate text-xs text-muted-foreground">
            In progress: {job.running.map((item) => `${item.label}${item.attempt > 1 ? ` (attempt ${item.attempt})` : ""}`).join(", ")}
          </p>
        )}
        {job.workerQuiet && (
          <p className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            The worker on the lab server hasn&apos;t been heard from for over a minute. Check it&apos;s running there:
            <code className="rounded bg-background/60 px-1">docker compose ps practice-worker</code> and
            <code className="rounded bg-background/60 px-1">docker logs practice-worker</code>. The job waits; nothing is lost.
          </p>
        )}
        {struggling}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <p className="text-xs text-muted-foreground">
            {claude
              ? "Written by the Claude Code scheduled task, a batch per run, and proven here: you can close this page. When the run ends, this says so."
              : "Runs on the lab server: you can close this page and come back."}
          </p>
          {problems}
        </div>
      </div>
    );
  }

  const seconds = job.startedAt && job.finishedAt ? (new Date(job.finishedAt).getTime() - new Date(job.startedAt).getTime()) / 1000 : null;
  const title = job.status === "DONE" ? `Finished: ${job.total} of ${job.total}` : job.status === "STOPPED" ? `Stopped after ${finished} of ${job.total}` : `Halted after ${finished} of ${job.total}`;
  return (
    <div
      role="status"
      className={cn(
        "w-full space-y-1.5 rounded-xl border px-4 py-3 text-sm",
        job.status === "HALTED" ? "border-destructive/40 bg-destructive/5" : job.counts.failed ? "border-amber-500/40 bg-amber-500/5" : "border-border bg-background/60",
      )}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-medium">{title}</span>
        <span className="text-muted-foreground">
          {tally}
          {seconds !== null ? ` · ${duration(seconds)}` : ""}
          {job.finishedAt ? ` · ended ${new Date(job.finishedAt).toLocaleString()}` : ""}
        </span>
        <span className="flex-1" />
        <button type="button" onClick={dismiss} aria-label="Close this summary" className="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground">
          <X className="h-4 w-4" />
        </button>
      </div>
      {job.error && <p className="text-destructive">{job.error}</p>}
      {job.status !== "DONE" && !job.error && <p className="text-muted-foreground">Start it again to carry on: only what&apos;s still missing is listed.</p>}
      {struggling}
      {problems}
    </div>
  );
}

"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, Download, ExternalLink, RotateCcw, Sparkles, Undo2, X } from "lucide-react";
import { approveEdit, discardEdit, proposeEdit, undoEdit, type LessonEditRow } from "@/actions/lesson-edits";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { DotLoader } from "@/components/ui/dot-loader";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { diffWords } from "@/lib/text-diff";
import { cn } from "@/lib/utils";

// Editing a lesson with a model (docs/lesson-edits.md, /admin/lessons/<id>): the admin says what to change, the model
// proposes exact replacements, shown word by word; nothing reaches learners until the admin approves, and an approved
// edit can be undone while the lesson still reads as it left it.

const SELECT = "h-9 rounded-md border border-input bg-background px-2 text-sm text-foreground";

type Lesson = {
  id: string;
  code: string | null;
  title: string;
  body: string | null;
  sourcePath: string | null;
  course: string;
  sourceRepoUrl: string | null;
  href: string;
};

const STATUS: Record<LessonEditRow["status"], string> = { PROPOSED: "Proposed", APPROVED: "Approved", DISCARDED: "Discarded", UNDONE: "Undone" };
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

/** One proposed change: the passage, with what goes struck through in red and what comes in green. */
function ChangeDiff({ find, replace, index }: { find: string; replace: string; index: number }) {
  return (
    <div className="rounded-xl border border-border bg-muted/30">
      <p className="border-b border-border px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">Change {index + 1}</p>
      <p className="whitespace-pre-wrap px-3 py-2.5 font-mono text-[13px] leading-relaxed">
        {diffWords(find, replace).map((part, i) => (
          <span
            key={i}
            className={cn(
              part.kind === "removed" && "rounded-sm bg-red-500/15 text-red-700 line-through decoration-red-500/60 dark:text-red-300",
              part.kind === "added" && "rounded-sm bg-emerald-500/15 text-emerald-800 dark:text-emerald-300",
            )}
          >
            {part.text}
          </span>
        ))}
      </p>
    </div>
  );
}

function Proposal({ edit, busy, onApprove, onDiscard }: { edit: LessonEditRow; busy: boolean; onApprove: () => void; onDiscard: () => void }) {
  return (
    <article className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-tile)]">
      <header className="space-y-1.5">
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
          Proposed · {when(edit.createdAt)}
          {edit.model ? ` · ${edit.model}` : ""}
        </p>
        <p className="text-sm">
          <span className="text-muted-foreground">You asked: </span>
          {edit.request}
        </p>
        {edit.summary && <p className="text-sm leading-relaxed">{edit.summary}</p>}
      </header>
      {edit.stale && (
        <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-200">
          The lesson changed since this was proposed, so it can&apos;t be applied as it is. Discard it and ask again.
        </p>
      )}
      <div className="space-y-3">
        {edit.changes.map((change, index) => (
          <ChangeDiff key={index} index={index} find={change.find} replace={change.replace} />
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <Button onClick={onApprove} disabled={busy || edit.stale}>
          <Check className="mr-1.5 size-4" aria-hidden="true" />
          Approve and apply
        </Button>
        <Button variant="outline" onClick={onDiscard} disabled={busy}>
          <X className="mr-1.5 size-4" aria-hidden="true" />
          Discard
        </Button>
        <span className="text-xs text-muted-foreground">Learners see nothing until you approve.</span>
      </div>
    </article>
  );
}

export function LessonEditor({ lesson, edits, models, requestMax }: { lesson: Lesson; edits: LessonEditRow[]; models: { id: string; label: string }[]; requestMax: number }) {
  const router = useRouter();
  const { confirm, dialog } = useConfirm();
  const [request, setRequest] = useState("");
  const [model, setModel] = useState(models[0]?.id ?? "");
  const [asking, startAsking] = useTransition();
  const [busy, startBusy] = useTransition();
  const [lastAnswer, setLastAnswer] = useState<string | null>(null);

  const pending = edits.filter((edit) => edit.status === "PROPOSED");
  const history = edits.filter((edit) => edit.status !== "PROPOSED");
  const editable = Boolean(lesson.body);

  const ask = () =>
    startAsking(async () => {
      setLastAnswer(null);
      const result = await proposeEdit(lesson.id, request, model);
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      if (!result.editId) {
        // The model made no change and said why: shown in place, the request kept to rephrase.
        setLastAnswer(result.summary);
        return;
      }
      setRequest("");
      toast.success(`${result.changes === 1 ? "One change" : `${result.changes} changes`} proposed. Review them before they apply.`);
      router.refresh();
    });

  const act = (run: () => Promise<{ success: boolean; error?: string }>, done: string) =>
    startBusy(async () => {
      const result = await run();
      if (!result.success) {
        toast.error(result.error ?? "That didn't work.");
        return;
      }
      toast.success(done);
      router.refresh();
    });

  const undo = async (edit: LessonEditRow) => {
    const ok = await confirm({
      title: "Undo this edit?",
      description: "The lesson goes back to its text from before this edit, for learners too.",
      detail: edit.request.length > 120 ? `${edit.request.slice(0, 119).trimEnd()}…` : edit.request,
      confirmLabel: "Undo the edit",
      icon: Undo2,
    });
    if (ok) act(() => undoEdit(edit.id), "Undone. The lesson reads as it did before this edit.");
  };

  // The lesson's current text as a file, to carry an approved edit into the course's repository.
  const download = () => {
    if (!lesson.body) return;
    const name = lesson.sourcePath?.split("/").pop() || `${lesson.code ?? "lesson"}.md`;
    const url = URL.createObjectURL(new Blob([lesson.body], { type: "text/markdown;charset=utf-8" }));
    const link = Object.assign(document.createElement("a"), { href: url, download: name });
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8">
      {dialog}
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
        <div className="min-w-0 space-y-2">
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
            Edit with AI · {lesson.course}
            {lesson.code ? ` · ${lesson.code}` : ""}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-balance">{lesson.title.replaceAll("`", "")}</h1>
          {lesson.sourcePath && <p className="font-mono text-xs text-muted-foreground">{lesson.sourcePath}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild>
            <Link href={lesson.href}>
              <ExternalLink className="mr-1.5 size-4" aria-hidden="true" />
              Open the lesson
            </Link>
          </Button>
          {editable && (
            <Button variant="outline" onClick={download}>
              <Download className="mr-1.5 size-4" aria-hidden="true" />
              Download the lesson file
            </Button>
          )}
        </div>
      </header>

      {!editable ? (
        <p className="rounded-2xl border border-dashed border-border bg-muted/40 p-6 text-sm text-muted-foreground">
          This lesson has no written guide on the platform (a notebook or a video), so there is no text to edit here.
        </p>
      ) : (
        <div className="grid gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <section aria-labelledby="ask-heading" className="space-y-4">
            <h2 id="ask-heading" className="text-sm font-semibold">Ask for a change</h2>
            <Textarea
              value={request}
              onChange={(event) => setRequest(event.target.value.slice(0, requestMax))}
              placeholder={'For example: "In Step 2, say what a promise pool is before the code, in one sentence." or "Explain the closure with a counter instead of a timer."'}
              rows={6}
              disabled={asking}
              onKeyDown={(event) => {
                if (event.key === "Enter" && (event.ctrlKey || event.metaKey) && request.trim() && !asking) ask();
              }}
            />
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 text-sm text-muted-foreground">
                Model
                <select className={SELECT} value={model} onChange={(event) => setModel(event.target.value)} disabled={asking}>
                  {models.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.label}
                    </option>
                  ))}
                </select>
              </label>
              <Button onClick={ask} disabled={asking || !request.trim()}>
                {asking ? <DotLoader size={16} className="mr-2" /> : <Sparkles className="mr-1.5 size-4" aria-hidden="true" />}
                {asking ? "Reading the lesson…" : "Propose a change"}
              </Button>
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              The model answers with exact replacements, so nothing you didn&apos;t ask about changes. Ctrl + Enter sends.
            </p>
            {lastAnswer && (
              <p className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-sm">
                <span className="font-medium">No change proposed. </span>
                {lastAnswer}
              </p>
            )}

            <div className="space-y-3 pt-4">
              <h2 className="text-sm font-semibold">History</h2>
              {history.length === 0 ? (
                <p className="text-sm text-muted-foreground">No edits decided yet.</p>
              ) : (
                <ul className="divide-y divide-border rounded-xl border border-border">
                  {history.map((edit) => (
                    <li key={edit.id} className="flex items-start gap-3 px-3 py-2.5">
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <p className="text-sm leading-snug">{edit.request}</p>
                        <p className="text-xs text-muted-foreground">
                          {STATUS[edit.status]} · {when(edit.decidedAt ?? edit.createdAt)}
                          {edit.status === "APPROVED" && !edit.inEffect ? " · replaced since" : ""}
                        </p>
                      </div>
                      {edit.inEffect && (
                        <Button size="sm" variant="ghost" onClick={() => void undo(edit)} disabled={busy}>
                          <RotateCcw className="mr-1 size-3.5" aria-hidden="true" />
                          Undo
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          <section aria-labelledby="review-heading" className="space-y-4">
            <h2 id="review-heading" className="text-sm font-semibold">
              {pending.length ? `To review (${pending.length})` : "The lesson's text"}
            </h2>
            {pending.length ? (
              pending.map((edit) => (
                <Proposal
                  key={edit.id}
                  edit={edit}
                  busy={busy}
                  onApprove={() => act(() => approveEdit(edit.id), "Applied. Learners see the new text now.")}
                  onDiscard={() => act(() => discardEdit(edit.id), "Discarded. The lesson is as it was.")}
                />
              ))
            ) : (
              <pre className="max-h-[70vh] overflow-auto whitespace-pre-wrap rounded-2xl border border-border bg-muted/30 p-4 font-mono text-[12.5px] leading-relaxed text-foreground/90">
                {lesson.body}
              </pre>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

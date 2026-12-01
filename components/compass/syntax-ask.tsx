"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { Eraser, Send, Sparkles } from "lucide-react";
import { askSyntax } from "@/actions/compass-guide";
import { ExampleRunner } from "@/components/compass/example-runner";
import { DotLoader } from "@/components/ui/dot-loader";
import { Tip } from "@/components/ui/tip";
import { COMPASS, type CompassLanguage } from "@/lib/compass/languages";
import { cn } from "@/lib/utils";

// The guide's AI (docs/compass.md, "The guide's AI"): on a construct's page, ask it to explain that syntax another way
// or to show simple examples; on a guide's home, ask about any syntax at all. Every code block it writes can be run
// right there, in the course's sandbox.

const COPY = {
  es: {
    heading: (label: string | null, name: string) => (label ? `Pregúntale a la IA sobre ${label}` : `Pregúntale a la IA sobre cualquier sintaxis de ${name}`),
    lead: (label: string | null) =>
      label ? "Que te lo explique, de otra forma si quieres, con ejemplos simples que puedes ejecutar aquí." : "¿No encuentras algo, o quieres entenderlo mejor? Pregunta lo que sea: explica, compara y escribe ejemplos que puedes ejecutar aquí.",
    explain: "Explícamelo",
    simpler: "Explícamelo más simple",
    example: "Muéstrame un ejemplo simple",
    another: "Otro ejemplo, un poco más difícil",
    when: "¿Cuándo lo uso y cuándo no?",
    mistakes: "Errores comunes",
    placeholder: (label: string | null) => (label ? `Tu pregunta sobre ${label}…` : "Ej.: ¿qué significa keyof typeof?, ¿en qué se diferencian interface y type?"),
    send: "Preguntar",
    clear: "Borrar la conversación",
    signIn: "Entra para preguntarle a la IA",
    you: "Tú",
    failed: "No se pudo preguntar. Inténtalo de nuevo.",
  },
  en: {
    heading: (label: string | null, name: string) => (label ? `Ask the AI about ${label}` : `Ask the AI about any ${name} syntax`),
    lead: (label: string | null) =>
      label ? "Have it explained, another way if you like, with simple examples you can run right here." : "Can't find something, or want to understand it better? Ask anything: it explains, compares and writes examples you can run right here.",
    explain: "Explain it to me",
    simpler: "Explain it more simply",
    example: "Show me a simple example",
    another: "Another example, a bit harder",
    when: "When do I use it, and when not?",
    mistakes: "Common mistakes",
    placeholder: (label: string | null) => (label ? `Your question about ${label}…` : "E.g. what does keyof typeof mean? How do interface and type differ?"),
    send: "Ask",
    clear: "Clear the conversation",
    signIn: "Sign in to ask the AI",
    you: "You",
    failed: "That couldn't be asked. Try again.",
  },
};

type Turn = { role: "learner" | "ai"; text: string };

const PROSE =
  "text-[15px] leading-relaxed [&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_code]:py-px [&_code]:font-mono [&_code]:text-[0.88em] [&_li]:my-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:my-2.5 [&_strong]:font-semibold [&_ul]:list-disc [&_ul]:pl-5 [&_table]:my-3 [&_td]:border [&_td]:border-border [&_td]:px-2 [&_td]:py-1 [&_th]:border [&_th]:border-border [&_th]:px-2 [&_th]:py-1";

/** An answer's Markdown, its code blocks in the course's language runnable. */
function Answer({ text, runs, language, signedIn }: { text: string; runs: "python" | "typescript"; language: "es" | "en"; signedIn: boolean }) {
  const runnable = runs === "python" ? /^(python|py)$/ : /^(ts|typescript|js|javascript)$/;
  const components: Components = {
    // A code block is a `code` inside a `pre`: the block is drawn by `code` below.
    pre: ({ children }) => <>{children}</>,
    code: ({ className, children }) => {
      const code = String(children ?? "");
      const fence = /language-([\w-]+)/.exec(className ?? "")?.[1];
      if (fence && runnable.test(fence)) {
        return (
          <div className="my-3">
            <ExampleRunner code={code.replace(/\n$/, "")} language={language} signedIn={signedIn} runs={runs} />
          </div>
        );
      }
      if (fence || code.includes("\n")) {
        return <pre className="my-3 overflow-x-auto rounded-xl bg-code p-3.5 font-mono text-[13px] leading-relaxed text-code-foreground">{code.replace(/\n$/, "")}</pre>;
      }
      return <code>{children}</code>;
    },
  };
  return (
    <div className={PROSE}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {text}
      </ReactMarkdown>
    </div>
  );
}

export function SyntaxAsk({
  compass,
  conceptKey,
  label,
  language,
  signedIn,
  hasCard = false,
}: {
  /** The page shows a written card: the AI explains it another way. Without one, the AI is its explanation. */
  hasCard?: boolean;
  compass: CompassLanguage;
  /** The construct the page is about; null on a guide's home. */
  conceptKey: string | null;
  label: string | null;
  language: "es" | "en";
  signedIn: boolean;
}) {
  const t = COPY[language];
  const runs = COMPASS[compass].runs;
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);

  const ask = async (question: string) => {
    const text = question.trim();
    if (!text || asking || !signedIn) return;
    const history = turns.slice(-8);
    setTurns((all) => [...all, { role: "learner", text }]);
    setDraft("");
    setError(null);
    setAsking(true);
    const result = await askSyntax({ compass, key: conceptKey, question: text, language, history }).catch(() => null);
    setAsking(false);
    if (!result?.success) {
      // The question goes back in the box, to send again.
      setTurns((all) => all.slice(0, -1));
      setDraft(text);
      return setError(result?.error ?? t.failed);
    }
    setTurns((all) => [...all, { role: "ai", text: result.text }]);
  };

  const quick: string[] = conceptKey ? (turns.length ? [t.another, t.simpler, t.mistakes] : [hasCard ? t.simpler : t.explain, t.example, t.when, t.mistakes]) : [];

  return (
    <section aria-labelledby="syntax-ask" className="rounded-2xl border border-border bg-card p-5 shadow-[var(--shadow-tile)] md:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="syntax-ask" className="flex items-center gap-2 text-lg font-medium tracking-tight">
            <Sparkles className="size-4 text-muted-foreground" aria-hidden="true" />
            {t.heading(label, COMPASS[compass].guideName)}
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{t.lead(label)}</p>
        </div>
        {turns.length > 0 && (
          <Tip content={t.clear}>
            <button
              type="button"
              onClick={() => {
                setTurns([]);
                setError(null);
              }}
              aria-label={t.clear}
              className="flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              <Eraser className="size-4" />
            </button>
          </Tip>
        )}
      </div>

      {turns.length > 0 && (
        <ol className="mt-5 space-y-5" aria-live="polite">
          {turns.map((turn, index) => (
            <li key={index}>
              {turn.role === "learner" ? (
                <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-muted px-4 py-2.5 text-[15px] leading-relaxed">
                  <span className="sr-only">{t.you}: </span>
                  {turn.text}
                </p>
              ) : (
                <Answer text={turn.text} runs={runs} language={language} signedIn={signedIn} />
              )}
            </li>
          ))}
        </ol>
      )}
      {asking && (
        <div className="mt-5">
          <DotLoader size={20} />
        </div>
      )}

      {signedIn ? (
        <>
          {quick.length > 0 && (
            <div className="mt-5 flex flex-wrap gap-2">
              {quick.map((question) => (
                <button
                  key={question}
                  type="button"
                  disabled={asking}
                  onClick={() => void ask(question)}
                  className="rounded-full border border-border px-3 py-1.5 text-sm transition-colors hover:border-foreground/40 hover:bg-accent disabled:opacity-50"
                >
                  {question}
                </button>
              ))}
            </div>
          )}
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void ask(draft);
            }}
            className="relative mt-4"
          >
            <textarea
              ref={field}
              value={draft}
              rows={2}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  void ask(draft);
                }
              }}
              placeholder={t.placeholder(label)}
              aria-label={t.placeholder(label)}
              className="block w-full resize-none rounded-xl border border-input bg-background py-3 pl-4 pr-14 text-[15px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            <button
              type="submit"
              disabled={asking || !draft.trim()}
              aria-label={t.send}
              className={cn("absolute bottom-2.5 right-2.5 flex size-9 items-center justify-center rounded-lg bg-foreground text-background transition-opacity disabled:opacity-30")}
            >
              <Send className="size-4" />
            </button>
          </form>
          {error && <p className="mt-2 text-sm text-red-600 dark:text-red-400">{error}</p>}
        </>
      ) : (
        <Link href="/login" className="mt-5 inline-flex rounded-full bg-foreground px-4 py-2 text-sm font-medium text-background hover:bg-foreground/85">
          {t.signIn}
        </Link>
      )}
    </section>
  );
}

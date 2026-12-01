"use client";

import { useEffect } from "react";
import Link from "next/link";
import { ArrowLeft, Compass } from "lucide-react";
import { logCardView } from "@/actions/compass-guide";
import { ConceptCard } from "@/components/compass/concept-card";
import { ExampleRunner } from "@/components/compass/example-runner";
import { SyntaxAsk } from "@/components/compass/syntax-ask";
import { useLanguage } from "@/components/providers/language-provider";
import type { GuideConcept } from "@/lib/compass/guide";
import { COMPASS, type CompassLanguage } from "@/lib/compass/languages";

// One construct of a learners' guide (docs/compass.md, "The guide"): its published card in the learner's language, its
// examples runnable, its related constructs as links, and the AI to ask about it. A construct the course uses with no
// card yet has the AI alone: it explains it and writes examples to run.

const COPY = {
  es: {
    back: (name: string) => `Guía de ${name}`,
    related: "Relacionado",
    noCard: "Todavía no hay una tarjeta escrita para esto. Pregúntale a la IA: te lo explica y te da ejemplos que puedes ejecutar.",
    inCourse: (n: number, first: string | null) => `Aparece en ${n} lecciones del curso${first ? `, desde la ${first}` : ""}.`,
  },
  en: {
    back: (name: string) => `${name} guide`,
    related: "Related",
    noCard: "There's no written card for this yet. Ask the AI: it explains it and gives you examples you can run.",
    inCourse: (n: number, first: string | null) => `Used in ${n} lessons of the course${first ? `, from ${first}` : ""}.`,
  },
};

export function CompassCardPage({ compass, concept, signedIn }: { compass: CompassLanguage; concept: GuideConcept; signedIn: boolean }) {
  const { language } = useLanguage();
  const t = COPY[language];
  const { guide, guideName, runs } = COMPASS[compass];
  const { key, card, links, related, usage, label } = concept;
  useEffect(() => {
    void logCardView(key, new URLSearchParams(window.location.search).get("from"), compass).catch(() => undefined);
  }, [key, compass]);

  return (
    <div className="container mx-auto max-w-3xl px-4 py-10 md:py-14">
      <Link href={guide} className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden="true" />
        <Compass className="size-4" aria-hidden="true" /> {t.back(guideName)}
      </Link>
      <div className="mt-6">
        {card ? (
          <ConceptCard
            compass={compass}
            card={{ ...card, related: [] }}
            links={links}
            language={language}
            usage={usage}
            renderExample={(example) => <ExampleRunner code={example.code} output={example.output} language={language} signedIn={signedIn} runs={runs} />}
          />
        ) : (
          <header className="space-y-2">
            <h1 className="text-2xl font-semibold tracking-tight">{label[language]}</h1>
            {usage.lessonCount > 0 && <p className="font-mono text-xs text-muted-foreground">{t.inCourse(usage.lessonCount, usage.firstLesson)}</p>}
            <p className="text-muted-foreground">{t.noCard}</p>
          </header>
        )}
      </div>
      <div className="mt-8">
        <SyntaxAsk compass={compass} conceptKey={key} hasCard={Boolean(card)} label={card ? (language === "es" ? card.titleEs : card.titleEn) : label[language]} language={language} signedIn={signedIn} />
      </div>
      {related.length > 0 && (
        <nav aria-label={t.related} className="mt-8 flex flex-wrap items-center gap-2 border-t border-border pt-6">
          <span className="mr-1 font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground">{t.related}</span>
          {related.map((entry) => (
            // Every construct the guide knows has a page: its card, or the AI until there is one.
            <Link
              key={entry.key}
              href={`${guide}/${encodeURIComponent(entry.key)}`}
              className={entry.published ? "rounded-full border border-border px-3 py-1 text-sm transition-colors hover:border-foreground/40 hover:bg-accent" : "rounded-full border border-dashed border-border px-3 py-1 text-sm text-muted-foreground transition-colors hover:text-foreground"}
            >
              {entry.label[language]}
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}

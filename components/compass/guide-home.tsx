"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Compass, Search, X } from "lucide-react";
import { logGuideSearch } from "@/actions/compass-guide";
import { SyntaxAsk } from "@/components/compass/syntax-ask";
import { useLanguage } from "@/components/providers/language-provider";
import type { GuideEntry } from "@/lib/compass/guide";
import { COMPASS, type CompassLanguage } from "@/lib/compass/languages";
import { cn } from "@/lib/utils";

// A learners' guide (docs/compass.md, "The guide"): search first, since a learner comes with a question ("how do I…",
// "what is **kwargs", "what does keyof mean"), then every construct the course uses in the order it needs them: the
// written cards, then the rest by name, each page explained by the AI until its card is written. The AI also takes any
// question about the language. The search runs in the browser over the index, so it answers as you type; a search the
// learner settles on is recorded, and one that finds nothing tells the admin which card to write next.

const COPY = {
  es: {
    eyebrow: (name: string) => `Guía de ${name}`,
    title: (name: string) => `El ${name} que vas a usar en el curso`,
    lead: {
      python: "Cada idea de Python explicada sin rodeos, con ejemplos que puedes cambiar y ejecutar aquí mismo, el enlace exacto a la documentación oficial, y una IA a la que preguntarle lo que no entiendas.",
      javascript: "La sintaxis de JavaScript y los tipos de TypeScript del curso, explicados sin rodeos, con ejemplos que puedes cambiar y ejecutar aquí mismo (tsc y Node, como en el curso), y una IA a la que preguntarle lo que no entiendas.",
    },
    search: {
      python: "¿Qué quieres saber? (“f-string”, “**kwargs”, “cómo recorro un diccionario”…)",
      javascript: "¿Qué quieres saber? (“generics”, “keyof”, “async/await”, “optional chaining”…)",
    },
    clear: "Borrar la búsqueda",
    cards: "Explicadas, en el orden en que el curso las usa",
    more: "Más sintaxis que usa el curso: la IA te la explica",
    results: (n: number) => `${n} ${n === 1 ? "resultado" : "resultados"}`,
    none: (query: string) => `Nada en la guía para “${query}” todavía. Pregúntale a la IA aquí abajo: te lo explica con ejemplos.`,
    lessons: (n: number, first: string | null) => `${n} lecciones${first ? ` · desde la ${first}` : ""}`,
    empty: "Estamos escribiendo las primeras tarjetas. Mientras tanto, pregúntale a la IA aquí abajo.",
  },
  en: {
    eyebrow: (name: string) => `${name} guide`,
    title: (name: string) => `The ${name} you'll use in the course`,
    lead: {
      python: "Every Python idea explained plainly, with examples you can change and run right here, the exact link to the official documentation, and an AI to ask about anything you don't understand.",
      javascript: "The course's JavaScript syntax and TypeScript types, explained plainly, with examples you can change and run right here (tsc and Node, as in the course), and an AI to ask about anything you don't understand.",
    },
    search: {
      python: "What do you want to know? (“f-string”, “**kwargs”, “how do I loop over a dict”…)",
      javascript: "What do you want to know? (“generics”, “keyof”, “async/await”, “optional chaining”…)",
    },
    clear: "Clear the search",
    cards: "Explained, in the order the course uses them",
    more: "More syntax the course uses: the AI explains it",
    results: (n: number) => `${n} ${n === 1 ? "result" : "results"}`,
    none: (query: string) => `Nothing in the guide for “${query}” yet. Ask the AI below: it explains it with examples.`,
    lessons: (n: number, first: string | null) => `${n} lessons${first ? ` · from ${first}` : ""}`,
    empty: "The first cards are being written. Meanwhile, ask the AI below.",
  },
};

/** The constructs' groups (the detectors' own, lib/compass/detector.py and javascript/detector.ts), as a learner reads them. */
const GROUPS: Record<string, { es: string; en: string }> = {
  basics: { es: "Lo básico", en: "Basics" },
  variables: { es: "Variables", en: "Variables" },
  types: { es: "Tipos de TypeScript", en: "TypeScript types" },
  typing: { es: "Anotaciones de tipo", en: "Type hints" },
  operators: { es: "Operadores", en: "Operators" },
  logic: { es: "Lógica", en: "Logic" },
  "control-flow": { es: "Control de flujo", en: "Control flow" },
  iteration: { es: "Iteración", en: "Iteration" },
  functions: { es: "Funciones", en: "Functions" },
  strings: { es: "Texto (strings)", en: "Strings" },
  numbers: { es: "Números", en: "Numbers" },
  dates: { es: "Fechas", en: "Dates" },
  regex: { es: "Expresiones regulares", en: "Regular expressions" },
  objects: { es: "Objetos", en: "Objects" },
  arrays: { es: "Arrays", en: "Arrays" },
  collections: { es: "Colecciones", en: "Collections" },
  classes: { es: "Clases", en: "Classes" },
  errors: { es: "Errores", en: "Errors" },
  async: { es: "Asincronía", en: "Async" },
  modules: { es: "Módulos e imports", en: "Modules and imports" },
  "built-ins": { es: "Incorporados", en: "Built-ins" },
  builtins: { es: "Funciones incorporadas", en: "Built-in functions" },
  node: { es: "Node.js", en: "Node.js" },
  "standard-library": { es: "Biblioteca estándar", en: "Standard library" },
  packages: { es: "Paquetes", en: "Packages" },
  resources: { es: "Recursos (with)", en: "Resources (with)" },
  notebooks: { es: "Notebooks", en: "Notebooks" },
};

/** Entries by group, the groups in the order the course first needs them. */
function byGroup(entries: GuideEntry[]): [string, GuideEntry[]][] {
  const groups = new Map<string, GuideEntry[]>();
  for (const entry of entries) groups.set(entry.group, [...(groups.get(entry.group) ?? []), entry]);
  return [...groups.entries()];
}

const fold = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

/** How well an entry matches the query: its name and title first, then its summary, then what its explanation says. */
function score(entry: GuideEntry, query: string): number {
  const needle = fold(query.trim());
  if (!needle) return 0;
  const words = needle.split(/[^a-z0-9_*.:?]+/).filter((word) => word.length > 1);
  const name = fold(`${entry.key} ${entry.key.replaceAll("-", " ")} ${entry.label.es} ${entry.label.en} ${entry.title.es} ${entry.title.en}`);
  const summary = fold(`${entry.summary.es} ${entry.summary.en}`);
  const body = fold(entry.body);
  let total = 0;
  if (name.includes(needle)) total += 20;
  if (summary.includes(needle)) total += 8;
  if (body.includes(needle)) total += 3;
  for (const word of words) {
    if (name.includes(word)) total += 5;
    else if (summary.includes(word)) total += 2;
    else if (body.includes(word)) total += 1;
  }
  // Every word should appear somewhere, or it's a weak match.
  if (words.length > 1 && !words.every((word) => name.includes(word) || summary.includes(word) || body.includes(word))) total = Math.min(total, 2);
  // A written card first, at the same match.
  return total + (entry.card && total > 0 ? 1 : 0);
}

export function GuideHome({ compass, entries, signedIn }: { compass: CompassLanguage; entries: GuideEntry[]; signedIn: boolean }) {
  const { language } = useLanguage();
  const t = COPY[language];
  const { guide, guideName } = COMPASS[compass];
  const [query, setQuery] = useState("");
  const input = useRef<HTMLInputElement>(null);

  const results = useMemo(() => {
    if (!query.trim()) return null;
    return entries
      .map((entry) => ({ entry, score: score(entry, query) }))
      .filter((match) => match.score > 2)
      .sort((a, b) => b.score - a.score || (a.entry.usageRank ?? 1e6) - (b.entry.usageRank ?? 1e6))
      .map((match) => match.entry);
  }, [entries, query]);

  // A search the learner settled on (a pause, or Enter): recorded once, with whether anything matched.
  const logged = useRef("");
  const log = (text: string) => {
    const settled = text.trim();
    if (settled.length < 2 || settled === logged.current || !results) return;
    logged.current = settled;
    void logGuideSearch({ query: settled, results: results.length, top: results[0]?.key ?? null, compass }).catch(() => undefined);
  };
  useEffect(() => {
    const timer = setTimeout(() => log(query), 1500);
    return () => clearTimeout(timer);
  });

  const shown = results ?? entries;
  const cards = shown.filter((entry) => entry.card);
  const rest = shown.filter((entry) => !entry.card);
  return (
    <div className="container mx-auto max-w-4xl px-4 py-12 md:py-16">
      <p className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.2em] text-muted-foreground">
        <Compass className="size-4" aria-hidden="true" /> {t.eyebrow(guideName)}
      </p>
      <h1 className="mt-3 text-4xl font-light tracking-tight text-balance md:text-5xl">{t.title(guideName)}</h1>
      <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted-foreground">{t.lead[compass]}</p>

      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          log(query);
        }}
        className="relative mt-8"
      >
        <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <input
          ref={input}
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t.search[compass]}
          aria-label={t.search[compass]}
          autoFocus
          className="h-14 w-full rounded-2xl border border-input bg-card pl-12 pr-12 text-base shadow-[var(--shadow-tile)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              input.current?.focus();
            }}
            aria-label={t.clear}
            className="absolute right-3 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <X className="size-4" />
          </button>
        )}
      </form>

      <div className="mt-8 space-y-10" aria-live="polite">
        {entries.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border p-10 text-center text-muted-foreground">{t.empty}</p>
        ) : results && results.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border p-8 text-center text-muted-foreground">{t.none(query.trim())}</p>
        ) : (
          <>
            {results && <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground">{t.results(results.length)}</p>}
            {cards.length > 0 && (
              <div>
                {!results && <p className="mb-3 font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground">{t.cards}</p>}
                <ol className="grid gap-3 sm:grid-cols-2">
                  {cards.map((entry) => (
                    <li key={entry.key}>
                      <Link
                        href={`${guide}/${encodeURIComponent(entry.key)}`}
                        className={cn("group flex h-full flex-col rounded-2xl border border-border bg-card p-5 transition-[border-color,transform] hover:-translate-y-0.5 hover:border-foreground/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring")}
                      >
                        <span className="flex items-start justify-between gap-3">
                          <span className="text-lg font-medium leading-snug tracking-tight">{entry.title[language] || entry.label[language]}</span>
                          <ArrowRight className="mt-1 size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" aria-hidden="true" />
                        </span>
                        <span className="mt-2 flex-1 text-sm leading-relaxed text-muted-foreground">{entry.summary[language]}</span>
                        {entry.lessonCount > 0 && <span className="mt-3 font-mono text-[11px] text-muted-foreground">{t.lessons(entry.lessonCount, entry.firstLesson)}</span>}
                      </Link>
                    </li>
                  ))}
                </ol>
              </div>
            )}
            {rest.length > 0 && (
              <div>
                <p className="mb-4 font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground">{t.more}</p>
                {/* A search shows its matches in one list; the whole index, by topic. */}
                <div className="space-y-5">
                  {(results ? ([["", rest]] as [string, GuideEntry[]][]) : byGroup(rest)).map(([group, members]) => (
                    <div key={group || "results"} className="grid gap-2 md:grid-cols-[11rem_minmax(0,1fr)] md:gap-4">
                      {group && <h3 className="pt-1.5 text-sm font-medium text-muted-foreground">{GROUPS[group]?.[language] ?? group}</h3>}
                      <ol className={cn("flex flex-wrap gap-2", !group && "md:col-span-2")}>
                        {members.map((entry) => (
                          <li key={entry.key}>
                            <Link
                              href={`${guide}/${encodeURIComponent(entry.key)}`}
                              className="inline-flex rounded-full border border-border bg-card px-3 py-1.5 text-sm transition-colors hover:border-foreground/40 hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                              {entry.label[language]}
                            </Link>
                          </li>
                        ))}
                      </ol>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
        <SyntaxAsk compass={compass} conceptKey={null} label={null} language={language} signedIn={signedIn} />
      </div>
    </div>
  );
}

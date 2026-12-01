import { prisma } from "@/lib/prisma";
import { courseVisibleTo, type Viewer } from "@/lib/course-access";
import { fromColumns, type CardDraft } from "@/lib/compass/cards";
import type { DocLink } from "@/lib/compass/docs";
import { compassKit } from "@/lib/compass/kit";
import { COMPASS, type CompassLanguage } from "@/lib/compass/languages";

// The learners' guides (docs/compass.md, "The guide"): Python's at /python and TypeScript's (the JavaScript Compass) at
// /typescript. A concept's published card when it has one, and every other construct the course uses all the same, in
// the course's order, so a learner finds any syntax they meet: its page explains it with the AI until a card is written.
// Only a published version of a card is ever shown.

const GROUP_ORDER = ["basics", "strings", "numbers", "logic", "collections", "builtins", "control-flow", "functions", "typing", "classes", "errors", "resources", "iteration", "async", "modules", "standard-library", "packages", "notebooks"];
const groupOrder = (group: string) => (GROUP_ORDER.indexOf(group) === -1 ? 99 : GROUP_ORDER.indexOf(group));

/**
 * Whether the viewer may see where a construct is used in the course (how many lessons, from which): the TypeScript
 * course is private, so its lesson codes show only to people who can see it (decided 2026-11-22). Python's course is public.
 */
export async function showsUsage(language: CompassLanguage, viewer: Viewer | null): Promise<boolean> {
  if (language === "python") return true;
  const course = await prisma.course.findFirst({ where: { AND: [courseVisibleTo(viewer), { practiceLanguage: COMPASS[language].runs }] }, select: { id: true } });
  return Boolean(course);
}

/**
 * Every published card, then every other construct the course uses, for the guide's index and its search: the words to
 * search and what a result shows. `card` says which have a written card.
 */
export async function guideIndex(language: CompassLanguage, usage: boolean) {
  const cards = await prisma.compassCard.findMany({
    where: { status: "PUBLISHED", concept: { language } },
    select: { content: true, concept: { select: { key: true, group: true, labelEn: true, labelEs: true, usageRank: true, lessonCount: true, firstLesson: true } } },
  });
  const written = cards.map(({ content, concept }) => {
    const text = content as Record<string, string>;
    return {
      key: concept.key,
      card: true,
      group: concept.group,
      groupOrder: groupOrder(concept.group),
      usageRank: concept.usageRank,
      lessonCount: usage ? concept.lessonCount : 0,
      firstLesson: usage ? concept.firstLesson : null,
      label: { es: concept.labelEs, en: concept.labelEn },
      title: { es: text.titleEs, en: text.titleEn },
      summary: { es: text.summaryEs, en: text.summaryEn },
      // Searched too, though not shown in the results: the explanation finds a card by what it talks about.
      body: `${text.explanationEs} ${text.explanationEn} ${text.whenEs} ${text.whenEn}`.slice(0, 4000),
    };
  });
  const have = new Set(written.map((entry) => entry.key));
  // The rest of what the course uses (its inventory, in order of use), named so it can be found and asked about.
  const rest = compassKit(language)
    .inventory.concepts.filter((concept) => !have.has(concept.key))
    .map((concept) => ({
      key: concept.key,
      card: false,
      group: concept.group,
      groupOrder: groupOrder(concept.group),
      usageRank: concept.rank,
      lessonCount: usage ? concept.lessonCount : 0,
      firstLesson: usage ? concept.firstLesson : null,
      label: { es: concept.labelEs, en: concept.label },
      title: { es: concept.labelEs, en: concept.label },
      summary: { es: "", en: "" },
      body: "",
    }));
  const byRank = (a: { usageRank: number | null }, b: { usageRank: number | null }) => (a.usageRank ?? 1e6) - (b.usageRank ?? 1e6);
  return [...written.sort(byRank), ...rest.sort(byRank)];
}
export type GuideEntry = Awaited<ReturnType<typeof guideIndex>>[number];

export type GuideConcept = {
  key: string;
  group: string;
  label: { es: string; en: string };
  usage: { lessonCount: number; firstLesson: string | null };
  /** The published card, with its links resolved; null for a construct the course uses that has no card yet. */
  card: CardDraft | null;
  links: Record<string, DocLink>;
  related: { key: string; label: { es: string; en: string }; published: boolean }[];
};

/** One construct of a guide: its published card when it has one, or what the course inventory knows of it. */
export async function guideConcept(language: CompassLanguage, key: string, usage: boolean): Promise<GuideConcept | null> {
  const kit = compassKit(language);
  const concept = await prisma.compassConcept.findUnique({
    where: { language_key: { language, key } },
    include: { cards: { where: { status: "PUBLISHED" }, take: 1 } },
  });
  const row = concept?.cards[0];
  if (!concept || !row) {
    // No card: what the database or the inventory knows of the construct (a related one may be in either).
    if (concept) {
      return {
        key,
        group: concept.group,
        label: { es: concept.labelEs, en: concept.labelEn },
        usage: usage ? { lessonCount: concept.lessonCount, firstLesson: concept.firstLesson } : { lessonCount: 0, firstLesson: null },
        card: null,
        links: {},
        related: [],
      };
    }
    const known = kit.inventory.concepts.find((entry) => entry.key === key);
    if (!known) return null;
    return {
      key,
      group: known.group,
      label: { es: known.labelEs, en: known.label },
      usage: usage ? { lessonCount: known.lessonCount, firstLesson: known.firstLesson } : { lessonCount: 0, firstLesson: null },
      card: null,
      links: {},
      related: [],
    };
  }
  const card = fromColumns(row);
  const links: Record<string, DocLink> = {};
  for (const link of row.docs as DocLink[]) links[link.key] = kit.docLink(link.key) ?? link;
  const relatedRows = card.related.length
    ? await prisma.compassConcept.findMany({ where: { language, key: { in: card.related } }, select: { key: true, labelEn: true, labelEs: true, cards: { where: { status: "PUBLISHED" }, select: { id: true }, take: 1 } } })
    : [];
  return {
    key: concept.key,
    group: concept.group,
    label: { es: concept.labelEs, en: concept.labelEn },
    usage: usage ? { lessonCount: concept.lessonCount, firstLesson: concept.firstLesson } : { lessonCount: 0, firstLesson: null },
    card,
    links,
    // Every related construct the guide knows is a page now: a card, or the AI until there is one.
    related: card.related.flatMap((relatedKey) => {
      const found = relatedRows.find((entry) => entry.key === relatedKey);
      return found ? [{ key: found.key, label: { es: found.labelEs, en: found.labelEn }, published: found.cards.length > 0 }] : [];
    }),
  };
}

/** The keys and labels of every concept with a published card: what the scratchbook can link a construct to. */
export async function publishedConcepts(): Promise<Record<string, { es: string; en: string }>> {
  const rows = await prisma.compassConcept.findMany({ where: { language: "python", cards: { some: { status: "PUBLISHED" } } }, select: { key: true, labelEn: true, labelEs: true } });
  return Object.fromEntries(rows.map((row) => [row.key, { es: row.labelEs, en: row.labelEn }]));
}

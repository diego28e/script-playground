import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { auth } from "@/lib/auth";
import { guideConcept, guideIndex, showsUsage } from "@/lib/compass/guide";
import { COMPASS, type CompassLanguage } from "@/lib/compass/languages";
import { GuideHome } from "@/components/compass/guide-home";
import { CompassCardPage } from "@/components/compass/card-page";

// The guides' two pages, for either language (docs/compass.md, "The guide"): /python and /typescript share them.

async function viewer() {
  const session = await auth.api.getSession({ headers: await headers() }).catch(() => null);
  return session?.user ?? null;
}

export const guideMetadata = (language: CompassLanguage): Metadata => ({
  title: `${COMPASS[language].guideName} guide`,
  description: `The ${COMPASS[language].guideName} you'll use in the course, explained plainly, with examples you can run and an AI to ask about any of it.`,
});

/** A guide's home: every construct the course uses, searchable, and the AI for anything else. */
export async function GuideHomeRoute({ language }: { language: CompassLanguage }) {
  const user = await viewer();
  return <GuideHome compass={language} entries={await guideIndex(language, await showsUsage(language, user))} signedIn={Boolean(user)} />;
}

export async function guideConceptMetadata(language: CompassLanguage, key: string): Promise<Metadata> {
  const found = await guideConcept(language, decodeURIComponent(key), false);
  if (!found) return {};
  return { title: `${found.card?.titleEn ?? found.label.en} · ${COMPASS[language].guideName} guide`, description: found.card?.summaryEn };
}

/** One construct's page: its card when it has one, and the AI to ask about it either way; one the guide doesn't know is a 404. */
export async function GuideConceptRoute({ language, conceptKey }: { language: CompassLanguage; conceptKey: string }) {
  const user = await viewer();
  const found = await guideConcept(language, decodeURIComponent(conceptKey), await showsUsage(language, user));
  if (!found) notFound();
  return <CompassCardPage compass={language} concept={found} signedIn={Boolean(user)} />;
}

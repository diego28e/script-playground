import { GuideConceptRoute, guideConceptMetadata } from "@/components/compass/guide-routes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ key: string }> };

export async function generateMetadata({ params }: Props) {
  return guideConceptMetadata("javascript", (await params).key);
}

/** One construct of the TypeScript guide. */
export default async function TypeScriptCardPage({ params }: Props) {
  return <GuideConceptRoute language="javascript" conceptKey={(await params).key} />;
}

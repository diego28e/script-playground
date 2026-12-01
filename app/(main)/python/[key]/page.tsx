import { GuideConceptRoute, guideConceptMetadata } from "@/components/compass/guide-routes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ key: string }> };

export async function generateMetadata({ params }: Props) {
  return guideConceptMetadata("python", (await params).key);
}

/** One construct of the Python guide. */
export default async function PythonCardPage({ params }: Props) {
  return <GuideConceptRoute language="python" conceptKey={(await params).key} />;
}

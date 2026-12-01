import { GuideHomeRoute, guideMetadata } from "@/components/compass/guide-routes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const metadata = guideMetadata("python");

/** The learners' Python guide (docs/compass.md, "The guide"). */
export default function PythonGuidePage() {
  return <GuideHomeRoute language="python" />;
}

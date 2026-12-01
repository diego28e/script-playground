import { GuideHomeRoute, guideMetadata } from "@/components/compass/guide-routes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const metadata = guideMetadata("javascript");

/** The learners' TypeScript guide (the JavaScript Compass: JavaScript and TypeScript types) (docs/compass.md, "The guide"). */
export default function TypeScriptGuidePage() {
  return <GuideHomeRoute language="javascript" />;
}

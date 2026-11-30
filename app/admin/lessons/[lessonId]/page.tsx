import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLessonForEditing } from "@/actions/lesson-edits";
import { LessonEditor } from "@/components/admin/lesson-editor";

export const runtime = "nodejs";

// Editing a lesson with a model (docs/lesson-edits.md), reached from the lesson's page by an admin ("Edit with AI").

type Props = { params: Promise<{ lessonId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lessonId } = await params;
  const data = await getLessonForEditing(lessonId).catch(() => null);
  return { title: data ? `Edit · ${data.lesson.title.replaceAll("`", "")}` : "Edit a lesson" };
}

export default async function LessonEditPage({ params }: Props) {
  const { lessonId } = await params;
  const data = await getLessonForEditing(lessonId);
  if (!data) notFound();
  return (
    <div className="mx-auto w-full max-w-7xl px-2 py-6 sm:p-8">
      <LessonEditor lesson={data.lesson} edits={data.edits} models={data.models} requestMax={data.requestMax} />
    </div>
  );
}

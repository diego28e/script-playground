import { z } from "zod";
import { authoringAuthorized, KINDS, nextItem } from "@/lib/practice/authoring";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// The authoring API's first half (lib/practice/authoring.ts, docs/practice.md "Claude Code"): the next draft or task a
// Claude Code scheduled task should write, claimed for it, with what the writer is told. Bearer PRACTICE_AUTHORING_TOKEN.

const Body = z.object({
  // A course's slug and a kind, from the run's fire text: both optional, both only narrow which job's items come next.
  course: z.string().regex(/^[a-z0-9-]{1,120}$/).optional(),
  kind: z.enum(["drafts", "tasks"]).optional(),
});

export async function POST(request: Request) {
  if (!authoringAuthorized(request)) return Response.json({ error: "Not authorized." }, { status: 401 });
  const parsed = Body.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return Response.json({ error: "course is a course's slug (lowercase, dashes); kind is drafts or tasks." }, { status: 400 });
  const next = await nextItem({ course: parsed.data.course, kind: parsed.data.kind ? KINDS[parsed.data.kind] : undefined });
  return Response.json(next);
}

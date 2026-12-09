import { z } from "zod";
import { authoringAuthorized, submitItem, TRIES } from "@/lib/practice/authoring";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// The authoring API's second half (lib/practice/authoring.ts, docs/practice.md "Claude Code"): a scheduled task's draft
// or task for the item it took, checked, proven and stored by the platform. Bearer PRACTICE_AUTHORING_TOKEN.

const Body = z
  .object({
    item: z.string().min(1).max(40),
    // The JSON the brief asked for: { skills: [...] } for a draft, the task object for a task.
    result: z.record(z.string(), z.unknown()).optional(),
    skip: z.string().max(1000).optional(),
    // This run's send for the item: 1 the first time, 2 and 3 for fixed versions.
    tries: z.number().int().min(1).max(TRIES).default(1),
    model: z.string().max(60).optional(),
  })
  .refine((body) => (body.result === undefined) !== (body.skip === undefined), "Send result or skip, not both.");

export async function POST(request: Request) {
  if (!authoringAuthorized(request)) return Response.json({ error: "Not authorized." }, { status: 401 });
  // A task's proof (code on the grader, or a second model's answer) ends inside the request budget (lib/request-budget.ts).
  // Requests are small; a lesson's draft or a task with its code and tests is well under this.
  const text = await request.text();
  if (text.length > 200_000) return Response.json({ error: "Too large." }, { status: 413 });
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return Response.json({ error: "Send JSON." }, { status: 400 });
  }
  const parsed = Body.safeParse(json);
  if (!parsed.success) return Response.json({ error: parsed.error.issues.map((issue) => `${issue.path.join(".") || "body"}: ${issue.message}`).join("; ") }, { status: 400 });
  const answer = await submitItem({ itemId: parsed.data.item, result: parsed.data.result, skip: parsed.data.skip, tries: parsed.data.tries, model: parsed.data.model });
  if (answer.status === "error") return Response.json({ error: answer.message }, { status: answer.httpStatus });
  return Response.json(answer);
}

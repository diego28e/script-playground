import { boardLessonPage } from "@/lib/board/lesson-page";
import { boardSecret, serviceSession } from "@/lib/board/token";

export const runtime = "nodejs";

// The lesson as the learner reads it, for the whiteboard's lesson panel (docs/whiteboard-contract.md §5). Asked by
// Didactra's server, with a service token for this session signed with BOARD_SECRET. An ended session's lesson is
// still given: its replay shows the panel too.

export async function GET(request: Request, { params }: { params: Promise<{ sid: string }> }) {
  const secret = boardSecret();
  if (!secret) return Response.json({ error: "The whiteboard isn't set up here." }, { status: 503 });
  const { sid } = await params;
  if (!serviceSession(secret, request.headers.get("authorization"), sid)) return Response.json({ error: "Not signed for this session." }, { status: 401 });
  const page = await boardLessonPage(sid);
  if (!page) return Response.json({ error: "No such session." }, { status: 404 });
  return Response.json(page, { headers: { "Cache-Control": "no-store" } });
}

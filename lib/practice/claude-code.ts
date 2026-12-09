import { logAi } from "@/lib/ai/gemini";

// Starting the Claude Code scheduled task that writes practice drafts and tasks (docs/practice.md, "Claude Code"),
// through its API trigger: a POST to its fire URL with its own token. The run then takes the job's items through the
// authoring API (lib/practice/authoring.ts). Both values come from the task's page on claude.ai and live only in the
// server's environment: CLAUDE_AUTHORING_FIRE_URL and CLAUDE_AUTHORING_FIRE_TOKEN.

export { CLAUDE_CODE_MODEL } from "@/lib/practice/runner";

/** The beta header the fire endpoint ships under (code.claude.com/docs/en/routines, "Trigger a scheduled task"). */
const FIRE_BETA = "experimental-cc-routine-2026-04-01";

/** Whether the authoring API is set up (its token): only then does the admin page offer Claude Code. */
export const claudeCodeAvailable = () => (process.env.PRACTICE_AUTHORING_TOKEN ?? "").length >= 32;

/** Whether the API trigger is set up, so the platform can start a run itself (otherwise its schedule or "Run now" does). */
export const claudeCodeFireable = () => Boolean(process.env.CLAUDE_AUTHORING_FIRE_URL && process.env.CLAUDE_AUTHORING_FIRE_TOKEN);

export type FireResult = { fired: true; sessionUrl: string | null } | { fired: false; reason: string };

/** Asks the scheduled task to run now. Its text is the run's payload: the course and the kind it should work on. */
export async function fireClaudeCode(text: string): Promise<FireResult> {
  const url = process.env.CLAUDE_AUTHORING_FIRE_URL ?? "";
  const token = process.env.CLAUDE_AUTHORING_FIRE_TOKEN ?? "";
  if (!url || !token) return { fired: false, reason: "no API trigger is set up, so it starts at the task's next scheduled run" };
  if (!/^https:\/\/api\.anthropic\.com\/v1\/claude_code\/routines\/[\w-]+\/fire$/.test(url)) return { fired: false, reason: "CLAUDE_AUTHORING_FIRE_URL isn't a scheduled task's fire URL" };
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "anthropic-beta": FIRE_BETA,
        "anthropic-version": "2023-06-01",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      const reason = response.status === 401 ? "the trigger's token was refused (regenerate it on the task's page)" : response.status === 429 ? "the task's hourly limit of API starts is reached" : `claude.ai answered ${response.status}`;
      logAi("warn", { event: "practice.claude_code.fire_failed", status: response.status });
      return { fired: false, reason };
    }
    const body = (await response.json().catch(() => ({}))) as { claude_code_session_url?: unknown };
    const sessionUrl = typeof body.claude_code_session_url === "string" && body.claude_code_session_url.startsWith("https://claude.ai/") ? body.claude_code_session_url : null;
    logAi("info", { event: "practice.claude_code.fired", sessionUrl });
    return { fired: true, sessionUrl };
  } catch (error) {
    logAi("warn", { event: "practice.claude_code.fire_failed", error: error instanceof Error ? error.message : String(error) });
    return { fired: false, reason: "claude.ai couldn't be reached" };
  }
}

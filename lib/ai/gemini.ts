import { randomUUID } from "node:crypto";
import { ApiError, GoogleGenAI, type Content, type FunctionCall, type GenerateContentConfig, type GenerateContentResponse, type ThinkingLevel } from "@google/genai";
import type { AiPool } from "@prisma/client";
import { checkQuota, finishRequest, startRequest } from "@/lib/ai/quota";
import { ClaudeError, claudeGenerate } from "@/lib/ai/claude";
import { DeepSeekError, deepSeekGenerate } from "@/lib/ai/deepseek";

// Every Gemini call on the platform goes through generateWithFallback: one model chain, per-attempt timeouts, the
// free-tier quota (lib/ai/quota.ts: a model over its share is skipped, and every request is recorded in the
// ai_request ledger), and one structured log line per attempt plus one per call, all sharing a trace ID. Logs are JSON on stdout,
// which Amplify ships to CloudWatch (/aws/amplify/<app id>). They never contain prompts, code or answers.
// Only signed-in users reach this (actions/ai.ts checks), so every call line names who made it.
//
// CloudWatch Logs Insights queries (log group /aws/amplify/del16ro80clg0):
//   One call:           filter @message like /"traceId":"<id>"/
//   Who spends most:    filter @message like /"event":"ai.call"/ | stats count(*) as calls, sum(tokens.total) as tokens by userId | sort tokens desc
//   Spend by feature:   filter @message like /"event":"ai.call"/ | stats count(*) as calls, sum(tokens.total) as tokens by feature, model
//   Fallback rate:      filter @message like /"event":"ai.call"/ | stats count(*) by model, fallbackUsed
//   Refused (signed out or not allowed): filter @message like /"event":"ai.denied"/ | stats count(*) by feature, reason

export type ModelEntry = {
  model: string;
  /** How the lab's tutor panel names it in its model list. */
  label: string;
  timeoutMs: number;
  provider?: "gemini" | "deepseek" | "anthropic" | "dolphingo";
  /** The id the provider knows the model by, when it isn't `model` (which must be unique across providers). */
  upstream?: string;
  /** The lowest thinking level the model accepts, when it isn't MINIMAL (gemini-3.8-flash refuses MINIMAL with a 400). */
  minThinking?: "LOW";
};

/**
 * Tried in order, spending the free tier first: on the free tier each model has its own daily allowance (20
 * requests on each Flash, 500 on each Flash-Lite), so every model in the chain adds a day's worth of requests.
 * The strongest first. gemini-3.8-flash is often busy: it refuses with a 503 ("high demand") or, as on 2026-11-06,
 * hangs until the timeout even on a three-word prompt, after which the chain skips it for a while (coolDown). The
 * Flash-Lite models draw on separate capacity and are usually up when the Flash models are not. Checked with this
 * project's key on 2026-11-05 and 2026-11-06; gemini-2.5-* is closed to new keys (404).
 */
export const MODEL_CHAIN: ReadonlyArray<ModelEntry> = [
  { model: "gemini-3.8-flash", label: "Gemini 3.8 Flash", timeoutMs: 12_000, minThinking: "LOW" },
  { model: "gemini-3.6-flash", label: "Gemini 3.6 Flash", timeoutMs: 15_000 },
  { model: "gemini-3.1-flash-lite", label: "Gemini 3.1 Flash-Lite", timeoutMs: 12_000 },
  { model: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash-Lite", timeoutMs: 12_000 },
];

/**
 * The tutor's chain: the free Gemini models, then DeepSeek V4.1 Flash, paid but in the same class as Gemini 3.8
 * Flash, for when every free allowance is spent or Google is down (capped per day in lib/ai/quota.ts).
 */
export const TUTOR_CHAIN: ReadonlyArray<ModelEntry> = [
  ...MODEL_CHAIN,
  { model: "deepseek-flash", label: "DeepSeek V4.1 Flash", timeoutMs: 20_000, provider: "deepseek" },
];

/**
 * Admins' authoring chain (drafting the practice skill graph): Claude first, on the platform's Anthropic credit, then
 * DeepSeek, then the free models (only the Flash-Lite ones have an authoring share). Each Claude attempt stops at 25 s:
 * an Amplify request may run about 30 s, so a slow answer falls back to DeepSeek rather than failing the request.
 */
export const AUTHORING_CHAIN: ReadonlyArray<ModelEntry> = [
  { model: "claude-opus-5-5", label: "Claude Opus 5.5", timeoutMs: 25_000, provider: "anthropic" },
  { model: "claude-sonnet-5-5", label: "Claude Sonnet 5.5", timeoutMs: 25_000, provider: "anthropic" },
  { model: "deepseek-flash", label: "DeepSeek V4.1 Flash", timeoutMs: 25_000, provider: "deepseek" },
  ...MODEL_CHAIN,
];

/**
 * Models an admin can pick for authoring, and that nothing else ever tries: they are in no chain, so no call falls
 * back to them and no learner's text reaches them. They are served by DolphinGo, a reseller (lib/ai/deepseek.ts);
 * DeepSeek V4.1 Flash is the same model as `deepseek-flash` above, through that key and not DeepSeek's own.
 */
export const AUTHORING_PICK_ONLY: ReadonlyArray<ModelEntry> = [
  { model: "dolphingo-deepseek-v4.1-flash", label: "DeepSeek V4.1 Flash (DolphinGo)", timeoutMs: 25_000, provider: "dolphingo", upstream: "DeepSeek-V4.1-Flash-1017" },
  { model: "dolphingo-qwen4-max", label: "Qwen4-Max (DolphinGo)", timeoutMs: 25_000, provider: "dolphingo", upstream: "qwen4-max" },
];

/** Every model the authoring pickers offer: the chain, then the pick-only ones. */
export const AUTHORING_MODELS: ReadonlyArray<ModelEntry> = [...AUTHORING_CHAIN, ...AUTHORING_PICK_ONLY];

export function isAuthoringModel(model: string | null | undefined): model is string {
  return AUTHORING_MODELS.some((entry) => entry.model === model);
}

/**
 * The chain for an authoring call that starts at `model`. A pick-only model is tried first and, if it fails, the
 * whole authoring chain follows from its top. Any other model starts the chain where it stands (chainStartingAt).
 */
export function authoringChain(model: string | undefined): ReadonlyArray<ModelEntry> {
  const picked = AUTHORING_PICK_ONLY.find((entry) => entry.model === model);
  return picked ? [picked, ...AUTHORING_CHAIN] : chainStartingAt(AUTHORING_CHAIN, model);
}

/**
 * The chain started at a chosen model (the lab's model picker, for admins): that model first, then the ones after it
 * in the chain, then the ones before it. Choosing gemini-3.6-flash tries 3.6 Flash, the two Flash-Lite models,
 * DeepSeek, then 3.8 Flash; choosing DeepSeek, the last, falls back to the free models from the top. An unknown or
 * missing model leaves the chain as it is.
 */
export function chainStartingAt(chain: ReadonlyArray<ModelEntry>, model: string | undefined): ReadonlyArray<ModelEntry> {
  const index = model ? chain.findIndex((entry) => entry.model === model) : -1;
  return index <= 0 ? chain : [...chain.slice(index), ...chain.slice(0, index)];
}

export type AiFeature = "explain" | "ask" | "translate" | "tutor" | "graph" | "diagnose" | "hint" | "compass" | "narrate" | "lesson-tutor" | "grade" | "practice-coach" | "voice-summary" | "voice-profile" | "lesson-stops" | "lesson-edit";

export type AiResult =
  | { ok: true; text: string; functionCalls: FunctionCall[]; model: string; traceId: string; tokens?: Tokens }
  | { ok: false; reason: "unavailable" | "blocked" | "misconfigured"; traceId: string }
  // Every model is over its share of the free tier: try again at `retryAt`.
  | { ok: false; reason: "quota"; retryAt: Date; traceId: string };

/** `cached`: the part of `input` the provider read from its prompt cache, when it says (billed at a fraction). */
export type Tokens = { input: number; output: number; thoughts: number; total: number; cached?: number };

type Attempt = {
  model: string;
  outcome: "ok" | "error" | "timeout" | "empty" | "blocked" | "quota";
  status?: number;
  latencyMs: number;
  /** Billed tokens, when the provider answered (failed and timed-out attempts usually bill nothing). */
  tokens?: Tokens;
};

// A refused key (401/403, or none set) fails every model of that provider the same way: the chain skips the rest of
// that provider's models and moves on to the next provider. Anything else (missing or retired model, busy, slow,
// failing, a rejected setting) is worth trying the next model for.
// Below this, a model has no real chance to answer before the caller's deadline.
const MIN_ATTEMPT_MS = 6_000;

function keyRefused(status: number | undefined) {
  return status === 401 || status === 403;
}

// A model that timed out or answered 429/5xx is skipped for a while, per server process. A refusal (429, 503 "high
// demand") is quick and usually passes in minutes. A hang costs the whole timeout on every call, and Gemini 3.8 Flash
// has hung for hours at a time, so after a timeout the model rests longer: a learner waits at most once per half hour.
const COOL_DOWN_MS = 5 * 60_000;
const TIMEOUT_COOL_DOWN_MS = 30 * 60_000;
const coolingUntil = new Map<string, number>();
function coolDown(model: string, timedOut: boolean, status: number | undefined) {
  if (timedOut) coolingUntil.set(model, Date.now() + TIMEOUT_COOL_DOWN_MS);
  else if (status === 429 || (status !== undefined && status >= 500)) coolingUntil.set(model, Date.now() + COOL_DOWN_MS);
}

export function logAi(level: "info" | "warn" | "error", entry: Record<string, unknown>) {
  console[level](JSON.stringify({ ts: new Date().toISOString(), ...entry }));
}
const log = logAi;

export async function generateWithFallback({
  feature,
  contents,
  config,
  userId,
  pool = "PLATFORM",
  models = MODEL_CHAIN,
  chosenFirst = false,
  deadline,
  onText,
  acceptProse = false,
}: {
  feature: AiFeature;
  contents: Content[];
  config: GenerateContentConfig;
  /** The signed-in user the call is for; it is how spend is traced back to people. */
  userId: string;
  /** Whose share of the free tier the call draws on: the tutor's or the platform's other features'. */
  pool?: AiPool;
  /** Override the chain, e.g. the tutor's (TUTOR_CHAIN). Defaults to MODEL_CHAIN. */
  models?: ReadonlyArray<ModelEntry>;
  /** Someone chose the first model (chainStartingAt): try it even while it cools down, since that is what they asked for. */
  chosenFirst?: boolean;
  /**
   * When the whole call must be done (epoch ms), e.g. inside a request the host stops after 30 s. Each attempt gets
   * at most the time left, and a model is skipped when less than MIN_ATTEMPT_MS remains.
   */
  deadline?: number;
  /**
   * Follows each attempt's answer as it's written (the whole text so far, and which attempt): the model is then asked
   * to stream. A later attempt starts over, so a caller showing the text drops what an earlier attempt wrote.
   */
  onText?: (text: string, attempt: number) => void;
  /** The caller takes a prose answer when it asked for JSON (deepSeekGenerate's acceptProse). */
  acceptProse?: boolean;
}): Promise<AiResult> {
  const traceId = randomUUID();
  const started = Date.now();
  const inputChars = contents.reduce((sum, item) => sum + (item.parts ?? []).reduce((n, part) => n + (part.text?.length ?? 0), 0), 0);
  const attempts: Attempt[] = [];

  const finish = (result: AiResult) => {
    log(result.ok ? "info" : "error", {
      event: "ai.call",
      traceId,
      feature,
      userId,
      outcome: result.ok ? "ok" : result.reason,
      model: result.ok ? result.model : null,
      fallbackUsed: result.ok ? result.model !== models[0]?.model : null,
      ...(chosenFirst ? { chosen: models[0]?.model } : {}),
      attempts: attempts.map((attempt) => `${attempt.model}:${attempt.outcome}${attempt.status ? `:${attempt.status}` : ""}`),
      totalMs: Date.now() - started,
      inputChars,
      // Summed over every attempt that billed, fallback included: what this call cost.
      tokens: attempts.reduce<Tokens>(
        (sum, attempt) => ({
          input: sum.input + (attempt.tokens?.input ?? 0),
          output: sum.output + (attempt.tokens?.output ?? 0),
          thoughts: sum.thoughts + (attempt.tokens?.thoughts ?? 0),
          total: sum.total + (attempt.tokens?.total ?? 0),
        }),
        { input: 0, output: 0, thoughts: 0, total: 0 },
      ),
    });
    return result;
  };

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    log("error", { event: "ai.config", traceId, feature, problem: "GEMINI_API_KEY is not set" });
    return finish({ ok: false, reason: "misconfigured", traceId });
  }
  const ai = new GoogleGenAI({ apiKey });

  // The earliest moment a skipped model frees up, for the learner's "try again at …".
  let retryAt: Date | null = null;
  // If every model is cooling down, try them all anyway: a cool-down is a guess, never a reason to fail.
  const allCooling = models.every(({ model }) => (coolingUntil.get(model) ?? 0) > Date.now());
  const refusedProviders = new Set<string>();
  for (const [index, { model, timeoutMs, provider = "gemini", minThinking, upstream }] of models.entries()) {
    const attemptStarted = Date.now();
    const chosen = chosenFirst && index === 0;
    if (refusedProviders.has(provider)) continue;
    const left = deadline ? deadline - Date.now() : Infinity;
    if (left < MIN_ATTEMPT_MS) {
      log("info", { event: "ai.attempt", traceId, feature, attempt: index + 1, model, outcome: "deadline", userId });
      break;
    }
    const attemptMs = Math.min(timeoutMs, left);
    if (!allCooling && !chosen && (coolingUntil.get(model) ?? 0) > Date.now()) {
      log("info", { event: "ai.attempt", traceId, feature, attempt: index + 1, model, outcome: "cooling", userId });
      continue;
    }
    const quota = await checkQuota(model, pool, userId);
    if (!quota.ok) {
      attempts.push({ model, outcome: "quota", latencyMs: 0 });
      log("info", { event: "ai.attempt", traceId, feature, attempt: index + 1, model, outcome: "quota", limit: quota.reason, userId });
      if (!retryAt || quota.retryAt < retryAt) retryAt = quota.retryAt;
      // A person over their own daily count is over it on every model.
      if (quota.reason === "person") break;
      continue;
    }
    const requestId = await startRequest({ pool, feature, model, userId, traceId });
    let recorded = false;
    const record = (ok: boolean, tokens?: Tokens) => {
      recorded = true;
      return finishRequest(requestId, { ok, model, tokens }).catch((error) => log("warn", { event: "ai.ledger", traceId, error: String(error) }));
    };
    try {
      if (provider === "deepseek" || provider === "dolphingo" || provider === "anthropic") {
        const signal = AbortSignal.timeout(attemptMs);
        const answer =
          provider === "anthropic"
            ? await claudeGenerate(model, contents, config, signal)
            : await deepSeekGenerate(upstream ?? model, contents, config, signal, { onText: onText && ((text) => onText(text, index)), acceptProse, endpoint: provider });
        const outcome: Attempt["outcome"] = answer.text ? "ok" : "empty";
        attempts.push({ model, outcome, latencyMs: Date.now() - attemptStarted, tokens: answer.tokens });
        await record(outcome === "ok", answer.tokens);
        log(outcome === "ok" ? "info" : "warn", {
          event: "ai.attempt",
          traceId,
          feature,
          attempt: index + 1,
          model,
          outcome,
          finishReason: answer.finishReason,
          ...("retried" in answer && answer.retried ? { retried: "without-json-mode" } : {}),
          latencyMs: Date.now() - attemptStarted,
          userId,
          tokens: answer.tokens,
          outputChars: answer.text.length,
        });
        if (outcome === "ok") return finish({ ok: true, text: answer.text, functionCalls: [], model, traceId, tokens: answer.tokens });
        continue;
      }
      // Gemini 3 thinks before answering, and thinking counts against maxOutputTokens: with the default level an
      // explanation was cut off after a few lines. MINIMAL returns the whole answer (thinkingBudget: 0 is rejected
      // by some models), unless the caller asks for more (the tutor asks for LOW). A model that refuses MINIMAL gets
      // its lowest level instead. @google/genai 1.30's enum predates MINIMAL; the API takes the string as is.
      const thinkingConfig = { thinkingLevel: "MINIMAL" as ThinkingLevel, ...config.thinkingConfig };
      if (minThinking && thinkingConfig.thinkingLevel === ("MINIMAL" as ThinkingLevel)) thinkingConfig.thinkingLevel = minThinking as ThinkingLevel;
      const request = { model, contents, config: { ...config, thinkingConfig, abortSignal: AbortSignal.timeout(attemptMs) } };
      const response = onText ? await streamGemini(ai, request, (text) => onText(text, index)) : await ai.models.generateContent(request);
      const candidate = response.candidates?.[0];
      const usage = response.usageMetadata;
      // Text parts only: response.text also warns when the reply holds function calls.
      const text = (candidate?.content?.parts ?? []).map((part) => part.text ?? "").join("");
      const functionCalls = response.functionCalls ?? [];
      const blocked = candidate?.finishReason === "SAFETY" || Boolean(response.promptFeedback?.blockReason);
      const outcome: Attempt["outcome"] = blocked ? "blocked" : text || functionCalls.length ? "ok" : "empty";
      const tokens: Tokens = {
        input: usage?.promptTokenCount ?? 0,
        output: usage?.candidatesTokenCount ?? 0,
        thoughts: usage?.thoughtsTokenCount ?? 0,
        total: usage?.totalTokenCount ?? 0,
        ...(usage?.cachedContentTokenCount !== undefined ? { cached: usage.cachedContentTokenCount } : {}),
      };
      attempts.push({ model, outcome, latencyMs: Date.now() - attemptStarted, tokens });
      await record(outcome === "ok", tokens);
      log(outcome === "ok" ? "info" : "warn", {
        event: "ai.attempt",
        traceId,
        feature,
        attempt: index + 1,
        model,
        outcome,
        finishReason: candidate?.finishReason ?? null,
        latencyMs: Date.now() - attemptStarted,
        userId,
        tokens,
        outputChars: text.length,
      });
      if (outcome === "ok") return finish({ ok: true, text, functionCalls, model, traceId, tokens });
      // A safety block would repeat on the next model; an empty answer might not.
      if (outcome === "blocked") return finish({ ok: false, reason: "blocked", traceId });
    } catch (error) {
      // Our per-attempt timeout aborts the request; the SDK rethrows it as "exception AbortError: … aborted".
      const timedOut =
        error instanceof Error &&
        (error.name === "TimeoutError" || error.name === "AbortError" || /AbortError|aborted/i.test(error.message));
      const status = error instanceof ApiError || error instanceof DeepSeekError || error instanceof ClaudeError ? error.status : undefined;
      attempts.push({ model, outcome: timedOut ? "timeout" : "error", status, latencyMs: Date.now() - attemptStarted });
      if (!recorded) await record(false);
      coolDown(model, timedOut, status);
      log("warn", {
        event: "ai.attempt",
        traceId,
        feature,
        attempt: index + 1,
        userId,
        model,
        outcome: timedOut ? "timeout" : "error",
        status: status ?? null,
        latencyMs: Date.now() - attemptStarted,
        // The provider's message (e.g. "high demand", "no longer available"), without the request.
        error: error instanceof Error ? error.message.slice(0, 300) : String(error).slice(0, 300),
      });
      if (!timedOut && keyRefused(status)) refusedProviders.add(provider);
    }
  }
  // Every model skipped for quota (none was even tried): say when the tutor or feature is back.
  if (retryAt && attempts.every((attempt) => attempt.outcome === "quota")) return finish({ ok: false, reason: "quota", retryAt, traceId });
  return finish({ ok: false, reason: "unavailable", traceId });
}

/**
 * A Gemini answer streamed, passing on its text as it grows, and returned in the shape of a whole answer: the text in
 * one part, the function calls, and the last chunk's finish reason, usage and feedback.
 */
async function streamGemini(
  ai: GoogleGenAI,
  request: Parameters<GoogleGenAI["models"]["generateContentStream"]>[0],
  onText: (text: string) => void,
): Promise<Pick<GenerateContentResponse, "candidates" | "usageMetadata" | "promptFeedback" | "functionCalls">> {
  let text = "";
  const functionCalls: FunctionCall[] = [];
  let last: GenerateContentResponse | undefined;
  for await (const chunk of await ai.models.generateContentStream(request)) {
    last = chunk;
    for (const part of chunk.candidates?.[0]?.content?.parts ?? []) {
      if (part.thought) continue;
      if (part.functionCall) functionCalls.push(part.functionCall);
      if (part.text) {
        text += part.text;
        onText(text);
      }
    }
  }
  const candidate = last?.candidates?.[0];
  return {
    candidates: [{ ...candidate, content: { role: "model", parts: text ? [{ text }] : [] } }],
    usageMetadata: last?.usageMetadata,
    promptFeedback: last?.promptFeedback,
    functionCalls,
  };
}

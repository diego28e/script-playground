import { z } from "zod";

/**
 * A learner's place in one of a lesson's videos, kept on their LessonProgress row by video id: where to resume (lk-core
 * MediaProgress), each quiz answer by slot id, which were handed in, the practice score each earned, and when they
 * reached the end.
 */
export const VideoStateSchema = z.object({
  progress: z.object({ progressVersion: z.literal("1.0"), at: z.number().min(0), furthest: z.number().min(0) }).optional(),
  responses: z.record(z.string(), z.unknown()).default({}),
  submitted: z.array(z.string()).max(200).default([]),
  scores: z.record(z.string(), z.object({ score: z.number(), maxScore: z.number(), passed: z.boolean() })).default({}),
  finishedAt: z.string().optional(),
});
export type VideoState = z.infer<typeof VideoStateSchema>;

// Answers are small; a state this large is not one the player wrote.
export const VIDEO_STATE_MAX_BYTES = 64 * 1024;

/** The stored states, by video id; anything unreadable is left out (the learner starts that video afresh). */
export function readVideoStates(stored: unknown): Record<string, VideoState> {
  if (!stored || typeof stored !== "object" || Array.isArray(stored)) return {};
  const states: Record<string, VideoState> = {};
  for (const [id, value] of Object.entries(stored as Record<string, unknown>)) {
    const parsed = VideoStateSchema.safeParse(value);
    if (parsed.success) states[id] = parsed.data;
  }
  return states;
}

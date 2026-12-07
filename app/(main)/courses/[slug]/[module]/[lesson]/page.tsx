import { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { currentViewer } from "@/lib/viewer";
import { lessonPath } from "@/lib/lab";
import { getLessonWorkspace } from "@/lib/lesson-workspace";
import { LessonWorkspace } from "@/components/courses/lesson-workspace";
import { OUTLINE_COOKIE, readOutlinePreference } from "@/lib/outline-preference";
import { LessonMarkdown } from "@/components/courses/lesson-markdown";
import { parseLessonVideo } from "@/lib/lesson-video";
import type { PlayableVideo } from "@/components/courses/lesson-videos";
import { resolveMediaUrls } from "@/lib/media";
import type { LessonAudioTrack } from "@/components/courses/lesson-audio";
import { readTimings, transcriptWords } from "@/lib/lesson-audio/words";
import { lessonPlayerStops } from "@/lib/lesson-stops/read";
import { AUDIO_MEDIA, videoMedia } from "@/lib/lesson-stops/shared";
import { boardAllowed, boardOffer } from "@/lib/board/offer";
import { lessonScratchbook } from "@/lib/lesson-scratchbook";

export const runtime = "nodejs";

type Props = { params: Promise<{ slug: string; module: string; lesson: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const { slug, module: moduleSlug, lesson: lessonSlug } = await params;
    const result = await getLessonWorkspace(slug, moduleSlug, lessonSlug);
    // Titles carry Markdown code spans ("`lc-mastery`"); a browser tab shows them as plain text.
    const plain = (text: string) => text.replaceAll("`", "");
    return result.success && result.data ? { title: `${plain(result.data.lesson.title)} · ${plain(result.data.course.title)}` } : {};
}

export default async function LessonPage({ params }: Props) {
    const { slug, module: moduleSlug, lesson: lessonSlug } = await params;
    const result = await getLessonWorkspace(slug, moduleSlug, lessonSlug);
    if (!result.success) throw new Error(result.error);
    if (!result.data) notFound();
    const { videos: storedVideos, audio: storedAudio, ...lesson } = result.data.lesson;
    const data = { ...result.data, lesson };
    // The rest needs only the lesson, so it runs at once: where the recordings pause for a step on the learner's
    // computer (docs/lesson-stops.md), learning on the whiteboard (docs/whiteboard.md: admins only for now, where it is
    // set up), and the outline's width and fold as the learner left them (rendered so from the start, with no jump).
    const viewer = await currentViewer();
    const [stops, board, cookieStore] = await Promise.all([
        lessonPlayerStops(lesson.id),
        boardAllowed(viewer) && viewer ? boardOffer(viewer.id, data.course.id, lesson.id) : null,
        cookies(),
    ]);

    // The lesson's audio, signed here like the videos (docs/lesson-audio.md).
    const audio: LessonAudioTrack | null = storedAudio?.audioPath
        ? {
              src: resolveMediaUrls(storedAudio.audioPath),
              seconds: storedAudio.audioSeconds,
              transcript: storedAudio.audioScript,
              // When each word is said, once the worker has timed it; the player estimates until then.
              timings: storedAudio.audioScript ? readTimings(storedAudio.timings, transcriptWords(storedAudio.audioScript).length) : null,
              key: `${lesson.id}:${storedAudio.revision}`,
              // Asking the teacher needs a signed-in learner and the lab's learning service (docs/lesson-tutor.md).
              tutor: Boolean(process.env.LESSON_TUTOR_URL && process.env.LESSON_TUTOR_SECRET && viewer),
              stops: stops.get(AUDIO_MEDIA) ?? [],
          }
        : null;

    // The lesson's videos (one per skill as a rule), each checked again and with its /media/ paths turned into signed
    // URLs here, so the signing key never leaves the server. A broken one is left out, not the lesson.
    const videos: PlayableVideo[] = [];
    for (const stored of storedVideos) {
        try {
            videos.push({
                id: stored.id,
                title: result.data.videoTitles[stored.id] ?? { es: null, en: null },
                durationSeconds: stored.durationSeconds,
                video: resolveMediaUrls(parseLessonVideo(stored.video)),
                stops: stops.get(videoMedia(stored.id)) ?? [],
            });
        } catch (error) {
            console.error(`Lesson ${lesson.id} has a video (${stored.id}) that can't be shown:`, error);
        }
    }

    // A reading lesson's guide is rendered here, on the server, so its Markdown libraries never reach the browser.
    let reading = null;
    if (data.lesson.kind === "READING" && data.lesson.body && data.lesson.sourcePath) {
        const lessonPages = Object.fromEntries(
            data.course.modules.flatMap((courseModule) =>
                courseModule.lessons
                    .filter((entry) => entry.sourcePath)
                    .map((entry) => [entry.sourcePath!, lessonPath(data.course.slug, courseModule.slug, entry.slug)]),
            ),
        );
        reading = (
            <LessonMarkdown
                // The page shows the lesson title already; drop the guide's own top heading.
                markdown={data.lesson.body.replace(/^\s*# [^\n]*\n/, "")}
                sourcePath={data.lesson.sourcePath}
                repoUrl={data.course.sourceRepoUrl}
                sourceRef={data.course.sourceRef}
                lessonPages={lessonPages}
                foldSolutions={data.course.foldSolutions}
            />
        );
    }

    const outline = readOutlinePreference(cookieStore.get(OUTLINE_COOKIE)?.value);

    // The practice scratchbook beside a lesson with code in the course's language, or a challenge (lib/lesson-scratchbook.ts).
    const scratchbook = lessonScratchbook(data.course, data.lesson.body, Boolean(viewer));

    // An admin edits a lesson with a written guide with a model (docs/lesson-edits.md).
    const editHref = viewer?.role === "ADMIN" && data.lesson.body ? `/admin/lessons/${lesson.id}` : null;

    return <LessonWorkspace data={data} signedIn={Boolean(viewer)} reading={reading} videos={videos} audio={audio} board={board} outline={outline} scratchbook={scratchbook} editHref={editHref} />;
}

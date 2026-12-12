import { prisma } from "@/lib/prisma";
import type { PublishedGraph } from "@/lib/practice/graph";

// A course's latest published skill graph, read from the database once per version and then kept in memory.
//
// The graph is large (about 1.3 KB a skill, so a course of 800 skills is about 1 MB), and it was read in full by every
// learner's practice request, the header's Practice badge on every page change, every task the writers prove, and the
// admin page. That was most of the database's egress. A published version never changes (a new one is a new row),
// so after the first read only its id and number are asked for: a few bytes.

/** Versions kept: one or two per course is plenty. */
const KEEP = 12;
const cache = new Map<string, PublishedGraph>();

/** The latest published version of a course's graph, or null before the first. Each caller gets its own copy. */
export async function publishedGraph(courseId: string): Promise<{ id: string; version: number; published: PublishedGraph } | null> {
  const latest = await prisma.skillGraphVersion.findFirst({ where: { courseId }, orderBy: { version: "desc" }, select: { id: true, version: true } });
  if (!latest) return null;
  let graph = cache.get(latest.id);
  if (graph) {
    // Most recently used last, so the oldest is the one dropped.
    cache.delete(latest.id);
    cache.set(latest.id, graph);
  } else {
    const row = await prisma.skillGraphVersion.findUnique({ where: { id: latest.id }, select: { graph: true } });
    if (!row) return null;
    graph = row.graph as unknown as PublishedGraph;
    cache.set(latest.id, graph);
    if (cache.size > KEEP) cache.delete(cache.keys().next().value!);
  }
  // A copy: a caller that changes its graph must not change everyone else's.
  return { id: latest.id, version: latest.version, published: structuredClone(graph) };
}

import "server-only";

import { and, eq, isNull, lt } from "drizzle-orm";
import { db } from "@/db/client";
import { ingestRuns } from "@/db/schema";

/** Past this an open run was killed by the platform (maxDuration is 300s). */
const STALE_AFTER_MS = 10 * 60_000;

/** Mutable: a run that dies partway is finalised with the counts it reached. */
export interface SyncStats {
  fetched: number;
  inserted: number;
  analyzed: number;
  hasError: boolean;
  /** Why the run ended badly; shown verbatim in Settings. */
  error: string | null;
}

// Otherwise a killed invocation's unfinished row trips the index forever.
export async function reclaimStaleRuns(userId: string) {
  await db
    .update(ingestRuns)
    .set({ finishedAt: new Date(), ok: false })
    .where(
      and(
        eq(ingestRuns.userId, userId),
        isNull(ingestRuns.finishedAt),
        lt(ingestRuns.startedAt, new Date(Date.now() - STALE_AFTER_MS)),
      ),
    );
}

// The partial unique index on (user_id) WHERE finished_at IS NULL is the lock:
// the insert wins or conflicts, so there is no check-then-insert race.
export async function claimRun(userId: string): Promise<string | null> {
  const [run] = await db
    .insert(ingestRuns)
    .values({ userId })
    .onConflictDoNothing({ target: ingestRuns.userId, where: isNull(ingestRuns.finishedAt) })
    .returning({ id: ingestRuns.id });
  return run?.id ?? null;
}

/** Runs older than this can never be the "last run" anyone looks at. */
export async function pruneOldRuns(retentionMs: number): Promise<void> {
  await db.delete(ingestRuns).where(lt(ingestRuns.startedAt, new Date(Date.now() - retentionMs)));
}

export async function finalizeRun(runId: string, stats: SyncStats, aborted: boolean) {
  await db
    .update(ingestRuns)
    .set({
      ok: !(stats.hasError || aborted),
      error: aborted ? "cancelled" : stats.error,
      finishedAt: new Date(),
      fetched: stats.fetched,
      inserted: stats.inserted,
      analyzed: stats.analyzed,
    })
    .where(eq(ingestRuns.id, runId));
}

import "server-only";

import { lt, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { rateLimits } from "@/db/schema";
import { RATE_LIMITS } from "@/lib/constants";

export interface RateLimitConfig {
  maxRequests: number;
  windowMs: number;
}

const MAX_WINDOW_MS = Math.max(...Object.values(RATE_LIMITS).map((config) => config.windowMs));

/** Drops buckets older than the longest window; run from the daily cron. */
export async function sweepExpired(): Promise<void> {
  await db
    .delete(rateLimits)
    .where(lt(rateLimits.windowStartedAt, new Date(Date.now() - MAX_WINDOW_MS)));
}

export async function rateLimit(
  identifier: string,
  { maxRequests, windowMs }: RateLimitConfig,
): Promise<boolean> {
  const now = new Date();
  const windowStart = new Date(now.getTime() - windowMs);

  // One atomic upsert: past-window buckets reset, others increment, no race past the cap.
  const [row] = await db
    .insert(rateLimits)
    .values({ key: identifier, windowStartedAt: now, count: 1 })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`CASE WHEN ${rateLimits.windowStartedAt} < ${windowStart} THEN 1 ELSE ${rateLimits.count} + 1 END`,
        windowStartedAt: sql`CASE WHEN ${rateLimits.windowStartedAt} < ${windowStart} THEN ${now} ELSE ${rateLimits.windowStartedAt} END`,
      },
    })
    .returning({ count: rateLimits.count });

  return (row?.count ?? 1) <= maxRequests;
}

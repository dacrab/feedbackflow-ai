import * as Sentry from "@sentry/nextjs";
import { NextResponse } from "next/server";
import { requireCron } from "@/lib/api";
import { sweepExpired } from "@/lib/rate-limit";
import { runDigest } from "@/lib/services/digest-service";
import { pruneOldRuns } from "@/lib/services/ingest/runs";
import { runIngest } from "@/lib/services/ingest-service";

export const dynamic = "force-dynamic";
// Next extracts this by static analysis that accepts literals only — an
// imported identifier reports "Unknown identifier" and silently falls back to
// the platform default — so 300 stays a literal here and in /api/sync.
export const maxDuration = 300;

// Leaves headroom so finalizeRun runs before the platform kills the function.
const CRON_HEADROOM_SEC = 20;
const CRON_BUDGET_MS = (maxDuration - CRON_HEADROOM_SEC) * 1000;

export async function GET(req: Request) {
  const authError = requireCron(req);
  if (authError) return authError;

  await sweepExpired();
  await pruneOldRuns();

  const [ingest, digest] = await Promise.allSettled([
    runIngest({ signal: AbortSignal.timeout(CRON_BUDGET_MS) }),
    runDigest(),
  ]);

  // runIngest resolves even when tenants fail; fulfilled alone is not success.
  const ok =
    ingest.status === "fulfilled" &&
    ingest.value.ok &&
    digest.status === "fulfilled" &&
    digest.value.failed === 0;

  if (!ok) {
    Sentry.captureMessage("cron partial failure", {
      level: "warning",
      extra: {
        ingest: ingest.status === "fulfilled" ? ingest.value : String(ingest.reason),
        digest: digest.status === "fulfilled" ? digest.value : String(digest.reason),
      },
    });
  }

  // Unattended: a green 200 with both jobs thrown would hide a broken ingest.
  return NextResponse.json(
    {
      ok,
      ingest: ingest.status === "fulfilled" ? ingest.value : { error: String(ingest.reason) },
      digest: digest.status === "fulfilled" ? digest.value : { error: String(digest.reason) },
    },
    { status: ok ? 200 : 500 },
  );
}

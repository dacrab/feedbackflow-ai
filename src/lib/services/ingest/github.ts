import "server-only";

import * as Sentry from "@sentry/nextjs";
import { z } from "zod";
import { withRetry } from "@/lib/utils";

const PER_PAGE = 100;
/** Bounds pages per repo so a huge backlog cannot pin a sync past maxDuration;
 *  hitting the cap exits like a normal completion and keeps partial results. */
const MAX_PAGES = 10;
const MAX_RETRIES = 3;
const RETRY_BASE_DELAY_MS = 400;
const TIMEOUT_MS = 30_000;

const IssueSchema = z.object({
  id: z.number(),
  title: z.string(),
  body: z.string().nullable().optional(),
  created_at: z.string(),
  // The issues endpoint also returns pull requests; they carry this key.
  pull_request: z.unknown().optional(),
});
type GithubIssue = z.infer<typeof IssueSchema>;

// Never succeeds on retry (revoked token, deleted repo, forbidden repo).
// GitHub's rate limiting also returns 403, distinguished by its headers below.
const FATAL_ERROR = /GitHub fetch failed: (401|403 forbidden|404|422)/;

async function fetchPage(repo: string, page: number, token?: string): Promise<GithubIssue[]> {
  const url = `https://api.github.com/repos/${repo}/issues?state=open&per_page=${PER_PAGE}&page=${page}&sort=updated&direction=desc`;
  const res = await fetch(url, {
    headers: {
      "User-Agent": "feedbackflow-ai",
      Accept: "application/vnd.github+json",
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    // Opt out of Next's fetch cache: a replayed page would feed stale issues.
    next: { revalidate: 0 },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) {
    // Primary rate limit sets x-ratelimit-remaining: 0; secondary sets retry-after.
    if (
      res.status === 403 &&
      !res.headers.has("retry-after") &&
      res.headers.get("x-ratelimit-remaining") !== "0"
    ) {
      throw new Error("GitHub fetch failed: 403 forbidden");
    }
    throw new Error(`GitHub fetch failed: ${res.status}`);
  }
  // A schema failure throws like a fetch failure, so API drift retries.
  return z.array(IssueSchema).parse(await res.json());
}

export async function fetchGithubIssues(repo: string, token?: string): Promise<GithubIssue[]> {
  const issues: GithubIssue[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    try {
      const batch = await withRetry(() => fetchPage(repo, page, token), {
        retries: MAX_RETRIES,
        baseDelay: RETRY_BASE_DELAY_MS,
        abortOn: FATAL_ERROR,
      });
      if (batch.length === 0) break;
      issues.push(...batch.filter((issue) => !issue.pull_request));
      if (batch.length < PER_PAGE) break;
    } catch (e) {
      if (page === 1) throw e; // nothing fetched yet, so fail loudly
      Sentry.captureException(e, { extra: { context: "github-page", repo, page } });
      break;
    }
  }
  return issues;
}

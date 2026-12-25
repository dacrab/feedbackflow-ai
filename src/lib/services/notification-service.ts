import "server-only";

import * as Sentry from "@sentry/nextjs";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { feedbackAnalyses, userNotifications } from "@/db/schema";
import { DIGEST_WINDOW_HOURS, HIGH_SEVERITY_THRESHOLD, MAX_SEVERITY } from "@/lib/constants";
import { tryDecrypt } from "@/lib/crypto";
import { type Analysis, SlackNotificationConfigSchema } from "@/lib/types";

interface WebhookEntry {
  url: string;
  minSeverity: number;
}

// Slack mrkdwn treats & < > as control characters, and newlines would let
// attacker-authored issue text inject extra lines or bullets into the payload.
function slackEscape(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/[\r\n]+/g, " ");
}

// One digest is a summary; extra rows only bloat the payload.
const DIGEST_MAX_ROWS = 20;

// Slack rejects payloads over ~4000 characters; stay well under that.
const SLACK_MAX_TEXT = 3500;
const TRUNCATED_SUFFIX = "\n…truncated";
// A stalled webhook would otherwise hold the cron request open past its budget.
const SLACK_TIMEOUT_MS = 10_000;

function slackText(body: string): string {
  return body.length > SLACK_MAX_TEXT
    ? `${body.slice(0, SLACK_MAX_TEXT - TRUNCATED_SUFFIX.length)}${TRUNCATED_SUFFIX}`
    : body;
}

async function notifySlack(text: string, url: string): Promise<boolean> {
  try {
    const res = await fetch(url, {
      method: "POST",
      // url is user-supplied: a redirect would walk us into the private
      // network, or downgrade to http.
      redirect: "manual",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: slackText(text) }),
      signal: AbortSignal.timeout(SLACK_TIMEOUT_MS),
    });
    if (!res.ok) {
      Sentry.captureMessage(`Slack notify failed: ${res.status}`, { level: "warning" });
      return false;
    }
    return true;
  } catch (e) {
    Sentry.captureException(e, { extra: { context: "slack-notify" } });
    return false;
  }
}

async function getWebhooks(userId: string): Promise<WebhookEntry[]> {
  const rows = await db
    .select({
      secretCipher: userNotifications.secretCipher,
      config: userNotifications.config,
    })
    .from(userNotifications)
    .where(and(eq(userNotifications.userId, userId), eq(userNotifications.enabled, true)));

  return rows.flatMap((h) => {
    const url = tryDecrypt(h.secretCipher, "get-webhooks-decrypt");
    if (!url) return [];
    const config = SlackNotificationConfigSchema.safeParse(h.config);
    if (!config.success) return [];
    return [{ url, minSeverity: config.data.minSeverity ?? HIGH_SEVERITY_THRESHOLD }];
  });
}

// One webhook query + one POST per webhook, not one POST per item.
export async function notifyHighSeverityFeedback(
  userId: string,
  analyses: readonly Analysis[],
): Promise<void> {
  if (analyses.length === 0) return;
  const webhooks = await getWebhooks(userId);
  if (webhooks.length === 0) return;

  await Promise.all(
    webhooks.map(async (w) => {
      const lines = analyses
        .filter((a) => a.severity_score >= w.minSeverity)
        .map((a) => `• [sev ${a.severity_score}/${MAX_SEVERITY}] ${slackEscape(a.summary)}`);
      if (lines.length === 0) return;
      await notifySlack(`High severity feedback\n${lines.join("\n")}`, w.url);
    }),
  );
}

export async function sendDailyDigest(
  userId: string,
  since: Date,
): Promise<{ total: number; high: number; failed: number }> {
  const [topRows, webhooks, [countRow]] = await Promise.all([
    db
      .select({
        summary: feedbackAnalyses.summary,
        severityScore: feedbackAnalyses.severityScore,
      })
      .from(feedbackAnalyses)
      .where(
        and(
          eq(feedbackAnalyses.userId, userId),
          gte(feedbackAnalyses.severityScore, HIGH_SEVERITY_THRESHOLD),
          gte(feedbackAnalyses.createdAt, since),
        ),
      )
      .orderBy(desc(feedbackAnalyses.severityScore))
      .limit(DIGEST_MAX_ROWS),
    getWebhooks(userId),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(feedbackAnalyses)
      .where(and(eq(feedbackAnalyses.userId, userId), gte(feedbackAnalyses.createdAt, since))),
  ]);

  const total = countRow?.count ?? 0;

  // Nothing to notify about, but the caller still counts what was in window.
  if (topRows.length === 0 || webhooks.length === 0) return { total, high: 0, failed: 0 };

  const body = [
    `*Daily Digest* — ${total} items in last ${DIGEST_WINDOW_HOURS}h, top ${topRows.length} high severity`,
    ...topRows.map((a) => `• [sev ${a.severityScore}] ${slackEscape(a.summary)}`),
  ].join("\n");

  const results = await Promise.all(webhooks.map(({ url }) => notifySlack(body, url)));
  return { total, high: topRows.length, failed: results.filter((ok) => !ok).length };
}

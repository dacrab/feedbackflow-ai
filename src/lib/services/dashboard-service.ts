import "server-only";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { feedbackAnalyses, feedbackItems } from "@/db/schema";
import { DAY_MS, HIGH_SEVERITY_THRESHOLD, MAX_SEVERITY } from "@/lib/constants";

interface DashboardData {
  total: number;
  positive: number;
  neutral: number;
  negative: number;
  positiveShare: number;
  highSeverity: number;
  avgSeverity: string;
  trend: Array<{ name: string; value: number }>;
  trendDelta: number;
  topTopics: Array<{ topic: string; value: number }>;
  severityHist: Record<number, number>;
}

const WINDOW_DAYS = 30;
const TOP_TOPICS = 10;

export async function getDashboard(userId: string): Promise<DashboardData> {
  const since = new Date(Date.now() - WINDOW_DAYS * DAY_MS);
  // Bucket on filing time (original_timestamp), so backfills don't spike one day.
  const base = and(eq(feedbackItems.userId, userId), gte(feedbackItems.originalTimestamp, since));
  const filedAt = sql`DATE(${feedbackItems.originalTimestamp})`;
  const analysisJoin = eq(feedbackAnalyses.feedbackItemId, feedbackItems.id);

  // One FILTER aggregate row; no GROUP BY so an empty window is one zero row.
  const [summaryRows, severityRows, trendRows, topicRows] = await Promise.all([
    db
      .select({
        total: sql<number>`COUNT(*)::int`,
        positive: sql<number>`COUNT(*) FILTER (WHERE ${feedbackAnalyses.sentiment} = 'positive')::int`,
        neutral: sql<number>`COUNT(*) FILTER (WHERE ${feedbackAnalyses.sentiment} = 'neutral')::int`,
        negative: sql<number>`COUNT(*) FILTER (WHERE ${feedbackAnalyses.sentiment} = 'negative')::int`,
        highSeverity: sql<number>`COUNT(*) FILTER (WHERE ${feedbackAnalyses.severityScore} >= ${HIGH_SEVERITY_THRESHOLD})::int`,
        avgSeverity: sql<string | null>`AVG(${feedbackAnalyses.severityScore})::numeric`,
      })
      .from(feedbackItems)
      .innerJoin(feedbackAnalyses, analysisJoin)
      .where(base),
    db
      .select({
        score: feedbackAnalyses.severityScore,
        cnt: sql<number>`COUNT(*)::int`,
      })
      .from(feedbackItems)
      .innerJoin(feedbackAnalyses, analysisJoin)
      .where(base)
      .groupBy(feedbackAnalyses.severityScore),
    db
      .select({
        day: sql<string>`${filedAt}::text`,
        cnt: sql<number>`COUNT(*)::int`,
      })
      .from(feedbackItems)
      .innerJoin(feedbackAnalyses, analysisJoin)
      .where(base)
      .groupBy(filedAt)
      .orderBy(filedAt),
    db
      .select({
        topic: sql<string>`t.topic`,
        cnt: sql<number>`COUNT(*)::int`,
      })
      .from(feedbackItems)
      .innerJoin(feedbackAnalyses, analysisJoin)
      .innerJoin(
        sql`LATERAL jsonb_array_elements_text(${feedbackAnalyses.topics}) AS t(topic)`,
        sql`true`,
      )
      .where(base)
      .groupBy(sql`t.topic`)
      .orderBy(desc(sql`COUNT(*)`))
      .limit(TOP_TOPICS),
  ]);

  const summary = summaryRows[0];
  const total = summary?.total ?? 0;
  const positive = summary?.positive ?? 0;
  const neutral = summary?.neutral ?? 0;
  const negative = summary?.negative ?? 0;
  const positiveShare = total > 0 ? Math.round((positive / total) * 100) : 0;
  const avgSeverity = Number(summary?.avgSeverity ?? 0).toFixed(1);
  const highSeverity = summary?.highSeverity ?? 0;

  const severityHist: Record<number, number> = {};
  for (let i = 1; i <= MAX_SEVERITY; i++) severityHist[i] = 0;
  for (const r of severityRows) severityHist[r.score] = r.cnt;

  const lastTrend = trendRows.at(-1);
  const prevTrend = trendRows.at(-2);
  const trendDelta = lastTrend ? lastTrend.cnt - (prevTrend?.cnt ?? lastTrend.cnt) : 0;

  return {
    total,
    positive,
    neutral,
    negative,
    positiveShare,
    highSeverity,
    avgSeverity,
    // "2026-06-15" -> "06-15" (chart axis label; the year is always the current one).
    trend: trendRows.map((r) => ({ name: r.day.slice(5), value: r.cnt })),
    trendDelta,
    topTopics: topicRows.map((r) => ({ topic: r.topic, value: r.cnt })),
    severityHist,
  };
}

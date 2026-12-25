import "server-only";

import { and, asc, desc, eq, sql } from "drizzle-orm";
import { cache } from "react";
import { db } from "@/db/client";
import { feedbackAnalyses, feedbackItems } from "@/db/schema";
import { MAX_SEARCH_TERM_LENGTH } from "@/lib/constants";
import {
  type FeedbackAnalysis,
  type FeedbackItemWithAnalysis,
  type FeedbackStatus,
  type InboxSort,
  type Sentiment,
  TopicsSchema,
} from "@/lib/types";
import { escapeLike } from "@/lib/utils";

/** The list loads a prefix of each row; the full body stays on the detail page. */
const PREVIEW_CONTENT_CHARS = 240;

const feedbackSelect = {
  id: feedbackItems.id,
  source: feedbackItems.source,
  rawContent: feedbackItems.rawContent,
  createdAt: feedbackItems.createdAt,
  sentiment: feedbackAnalyses.sentiment,
  topics: feedbackAnalyses.topics,
  severityScore: feedbackAnalyses.severityScore,
  summary: feedbackAnalyses.summary,
  status: feedbackAnalyses.status,
} as const;

// The list renders a one-line preview, so the query trims the body in SQL.
const listSelect = {
  ...feedbackSelect,
  rawContent: sql<string>`left(${feedbackItems.rawContent}, ${PREVIEW_CONTENT_CHARS})`,
} as const;

function orderByFor(sort: InboxSort | undefined) {
  if (sort === "severity_desc") return desc(feedbackAnalyses.severityScore);
  if (sort === "severity_asc") return asc(feedbackAnalyses.severityScore);
  return desc(feedbackItems.createdAt);
}

const feedbackDetailQuery = (userId: string, itemId: string) =>
  db
    .select(feedbackSelect)
    .from(feedbackItems)
    .leftJoin(feedbackAnalyses, eq(feedbackAnalyses.feedbackItemId, feedbackItems.id))
    .where(and(eq(feedbackItems.userId, userId), eq(feedbackItems.id, itemId)))
    .limit(1);

type FeedbackRow = Awaited<ReturnType<typeof feedbackDetailQuery>>[number];

interface FeedbackFilters {
  sentiment?: Sentiment | undefined;
  status?: FeedbackStatus | undefined;
  topic?: string | undefined;
  q?: string | undefined;
  sort?: InboxSort | undefined;
}

function buildFilterConditions(filters: FeedbackFilters, userId: string) {
  // Pin both ownership columns so a drift between them cannot leak a row.
  const conditions = [eq(feedbackItems.userId, userId), eq(feedbackAnalyses.userId, userId)];
  if (filters.sentiment) conditions.push(eq(feedbackAnalyses.sentiment, filters.sentiment));
  if (filters.status) conditions.push(eq(feedbackAnalyses.status, filters.status));
  if (filters.q) {
    const q = `%${escapeLike(filters.q.slice(0, MAX_SEARCH_TERM_LENGTH).toLowerCase())}%`;
    conditions.push(
      sql`(lower(${feedbackItems.rawContent}) LIKE ${q} ESCAPE '\\' OR lower(${feedbackAnalyses.summary}) LIKE ${q} ESCAPE '\\')`,
    );
  }
  if (filters.topic) {
    conditions.push(
      sql`${feedbackAnalyses.topics} @> ${JSON.stringify([filters.topic.slice(0, MAX_SEARCH_TERM_LENGTH)])}`,
    );
  }
  return conditions;
}

// sentiment is notNull, so it decides whether the joined analysis exists.
function hasAnalysis(row: FeedbackRow): row is FeedbackRow & FeedbackAnalysis {
  return row.sentiment !== null;
}

function mapFeedbackRow(row: FeedbackRow): FeedbackItemWithAnalysis {
  return {
    id: row.id,
    source: row.source,
    rawContent: row.rawContent,
    createdAt: row.createdAt.toISOString(),
    analysis: hasAnalysis(row)
      ? {
          sentiment: row.sentiment,
          topics: TopicsSchema.parse(row.topics),
          severityScore: row.severityScore,
          summary: row.summary,
          status: row.status,
        }
      : null,
  };
}

export async function getFeedbackItems(
  userId: string,
  options: { limit: number; offset: number; filters?: FeedbackFilters },
): Promise<{ items: FeedbackItemWithAnalysis[]; total: number }> {
  const { limit, offset, filters = {} } = options;

  const where = and(...buildFilterConditions(filters, userId));

  const [countRows, rows] = await Promise.all([
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(feedbackItems)
      .innerJoin(feedbackAnalyses, eq(feedbackAnalyses.feedbackItemId, feedbackItems.id))
      .where(where),
    db
      .select(listSelect)
      .from(feedbackItems)
      .innerJoin(feedbackAnalyses, eq(feedbackAnalyses.feedbackItemId, feedbackItems.id))
      .where(where)
      .orderBy(orderByFor(filters.sort))
      .limit(limit)
      .offset(offset),
  ]);

  return { items: rows.map(mapFeedbackRow), total: countRows[0]?.total ?? 0 };
}

// Shared between generateMetadata and the page body for the same render.
export const getFeedbackItem = cache(
  async (userId: string, itemId: string): Promise<FeedbackItemWithAnalysis | null> => {
    const [row] = await feedbackDetailQuery(userId, itemId);
    return row ? mapFeedbackRow(row) : null;
  },
);

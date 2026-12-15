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

const feedbackDetailQuery = (userId: string, itemId: string) =>
  db
    .select(feedbackSelect)
    .from(feedbackItems)
    .leftJoin(feedbackAnalyses, eq(feedbackAnalyses.feedbackItemId, feedbackItems.id))
    .where(and(eq(feedbackItems.userId, userId), eq(feedbackItems.id, itemId)))
    .limit(1);

type FeedbackRow = Awaited<ReturnType<typeof feedbackDetailQuery>>[number];

/** Optional fields are explicit so callers can omit them. */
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

  // One CTE feeds both the page and its filtered total.
  const page = db.$with("page").as(
    db
      .select(feedbackSelect)
      .from(feedbackItems)
      .innerJoin(feedbackAnalyses, eq(feedbackAnalyses.feedbackItemId, feedbackItems.id))
      .where(and(...buildFilterConditions(filters, userId))),
  );

  // The list renders a one-line preview, so it does not need the full body.
  const preview = {
    id: page.id,
    source: page.source,
    rawContent: sql<string>`left(${page.rawContent}, ${PREVIEW_CONTENT_CHARS})`,
    createdAt: page.createdAt,
    sentiment: page.sentiment,
    topics: page.topics,
    severityScore: page.severityScore,
    summary: page.summary,
    status: page.status,
  };

  function orderByFor(sort: InboxSort | undefined) {
    if (sort === "severity_desc") return desc(page.severityScore);
    if (sort === "severity_asc") return asc(page.severityScore);
    return desc(page.createdAt);
  }
  const orderBy = orderByFor(filters.sort);

  const [countRows, rows] = await Promise.all([
    db.with(page).select({ total: sql<number>`count(*)::int` }).from(page),
    db.with(page).select(preview).from(page).orderBy(orderBy).limit(limit).offset(offset),
  ]);

  return { items: rows.map(mapFeedbackRow), total: Number(countRows[0]?.total ?? 0) };
}

// Shared between generateMetadata and the page body for the same render.
export const getFeedbackItem = cache(
  async (userId: string, itemId: string): Promise<FeedbackItemWithAnalysis | null> => {
    const [row] = await feedbackDetailQuery(userId, itemId);
    return row ? mapFeedbackRow(row) : null;
  },
);

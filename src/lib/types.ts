import { z } from "zod";
import type { ingestRuns } from "@/db/schema";
import { LLM_MAX_TOPICS, MAX_SEVERITY } from "@/lib/constants";
import { LLM_PROVIDER_IDS, type LLMProvider } from "@/lib/llm-providers";

export const GitHubSourceConfigSchema = z.object({ repo: z.string().min(1) });
export type GitHubSourceConfig = z.infer<typeof GitHubSourceConfigSchema>;

export const SlackNotificationConfigSchema = z.object({
  minSeverity: z.number().int().min(1).max(MAX_SEVERITY).optional(),
});
export type SlackNotificationConfig = z.infer<typeof SlackNotificationConfigSchema>;

export const TopicsSchema = z.array(z.string());

export const SENTIMENT_OPTIONS = ["positive", "neutral", "negative"] as const;
export type Sentiment = (typeof SENTIMENT_OPTIONS)[number];

export const FEEDBACK_STATUS_OPTIONS = ["New", "Acknowledged", "Actioned"] as const;
export type FeedbackStatus = (typeof FEEDBACK_STATUS_OPTIONS)[number];

export const INBOX_SORT_OPTIONS = ["created_desc", "severity_desc", "severity_asc"] as const;
export type InboxSort = (typeof INBOX_SORT_OPTIONS)[number];

export const LLMProviderSchema = z.enum(LLM_PROVIDER_IDS);
export const FeedbackStatusSchema = z.enum(FEEDBACK_STATUS_OPTIONS);
export const uuidSchema = z.uuid();

/** Shape the LLM is asked to return. Single source of truth: the schema
 *  validates the model output, and every downstream type is inferred from it. */
export const AnalysisSchema = z.object({
  sentiment: z.enum(SENTIMENT_OPTIONS),
  topics: TopicsSchema.min(1).max(LLM_MAX_TOPICS),
  severity_score: z.number().int().min(1).max(MAX_SEVERITY),
  summary: z.string().min(5).max(200),
});
export type Analysis = z.infer<typeof AnalysisSchema>;

export interface FeedbackAnalysis extends Omit<Analysis, "severity_score"> {
  severityScore: number;
  status: FeedbackStatus;
}

export interface FeedbackItemWithAnalysis {
  id: string;
  source: string;
  /** Full text from the detail query; truncated to a preview in list results,
   *  so a caller that needs the whole body must read the detail query. */
  rawContent: string;
  createdAt: string;
  analysis: FeedbackAnalysis | null;
}

export type IngestRunSummary = Pick<
  typeof ingestRuns.$inferSelect,
  "startedAt" | "finishedAt" | "ok" | "error" | "fetched" | "inserted" | "analyzed"
>;

export function isLLMProvider(val: unknown): val is LLMProvider {
  return LLMProviderSchema.safeParse(val).success;
}

export function isFeedbackStatus(val: unknown): val is FeedbackStatus {
  return FeedbackStatusSchema.safeParse(val).success;
}

/** Stages /api/sync emits. Validated at the SSE boundary and used for the
 *  client's stage table, so a typo is rejected rather than misrendered. */
export const SYNC_STAGES = [
  "fetching",
  "analyzing",
  "analysis_ok",
  "analysis_error",
  "complete",
  "error",
] as const;
export type SyncStage = (typeof SYNC_STAGES)[number];

export type OnProgress = (stage: SyncStage, message: string) => void;

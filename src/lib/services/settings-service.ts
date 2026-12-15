import "server-only";

import { desc, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { ingestRuns, userNotifications, userSettings, userSources } from "@/db/schema";
import type { LLMProvider } from "@/lib/llm-providers";
import {
  GitHubSourceConfigSchema,
  type IngestRunSummary,
  isLLMProvider,
  SlackNotificationConfigSchema,
} from "@/lib/types";

export type SourceRow = Pick<
  typeof userSources.$inferSelect,
  "id" | "type" | "config" | "enabled" | "lastChecked"
>;

export type HookRow = Pick<typeof userNotifications.$inferSelect, "id" | "config" | "enabled">;

interface SettingsData {
  settings: {
    provider: LLMProvider | null;
    model: string | null;
    hasKey: boolean;
  } | null;
  sources: SourceRow[];
  hooks: HookRow[];
  lastRun: IngestRunSummary | null;
}

export async function getSettingsData(userId: string): Promise<SettingsData> {
  const [[settingsRow], sourceRows, hookRows, [lastRun]] = await Promise.all([
    db
      .select({
        provider: userSettings.provider,
        model: userSettings.model,
        apiKeyCipher: userSettings.apiKeyCipher,
      })
      .from(userSettings)
      .where(eq(userSettings.userId, userId))
      .limit(1),
    db
      .select({
        id: userSources.id,
        type: userSources.type,
        config: userSources.config,
        enabled: userSources.enabled,
        lastChecked: userSources.lastChecked,
      })
      .from(userSources)
      .where(eq(userSources.userId, userId))
      .orderBy(desc(userSources.createdAt)),
    db
      .select({
        id: userNotifications.id,
        config: userNotifications.config,
        enabled: userNotifications.enabled,
      })
      .from(userNotifications)
      .where(eq(userNotifications.userId, userId))
      .orderBy(desc(userNotifications.createdAt)),
    db
      .select({
        startedAt: ingestRuns.startedAt,
        finishedAt: ingestRuns.finishedAt,
        ok: ingestRuns.ok,
        error: ingestRuns.error,
        fetched: ingestRuns.fetched,
        inserted: ingestRuns.inserted,
        analyzed: ingestRuns.analyzed,
      })
      .from(ingestRuns)
      .where(eq(ingestRuns.userId, userId))
      .orderBy(desc(ingestRuns.startedAt))
      .limit(1),
  ]);

  return {
    settings: settingsRow
      ? {
          provider: isLLMProvider(settingsRow.provider) ? settingsRow.provider : null,
          model: settingsRow.model,
          hasKey: !!settingsRow.apiKeyCipher,
        }
      : null,
    sources: sourceRows.map((row) => ({
      ...row,
      config: GitHubSourceConfigSchema.parse(row.config),
    })),
    hooks: hookRows.map((row) => ({
      ...row,
      config: SlackNotificationConfigSchema.parse(row.config),
    })),
    lastRun: lastRun ?? null,
  };
}

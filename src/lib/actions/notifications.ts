"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db/client";
import { userNotifications } from "@/db/schema";
import { encrypt } from "@/lib/crypto";
import { SlackNotificationConfigSchema, uuidSchema } from "@/lib/types";
import { parse, requireUser } from "./guard";

const webhookSchema = z
  .url("must be a valid URL")
  .startsWith(
    "https://hooks.slack.com/",
    "must be a Slack webhook URL (https://hooks.slack.com/...)",
  );

const patchSchema = SlackNotificationConfigSchema.extend({
  enabled: z.boolean().optional(),
})
  // An empty patch would reach drizzle's set(), which throws "No values to
  // set" — a 500 for what is a no-op.
  .refine(
    (patch) => Object.values(patch).some((value) => value !== undefined),
    "no fields to update",
  );

export async function addNotification(webhook: string) {
  const userId = await requireUser();
  const url = parse(webhookSchema, webhook);
  await db.insert(userNotifications).values({ userId, config: {}, secretCipher: encrypt(url) });
  revalidatePath("/settings");
}

export async function updateNotification(
  id: string,
  data: { enabled?: boolean; minSeverity?: number },
) {
  const userId = await requireUser();
  const hookId = parse(uuidSchema, id);
  const patch = parse(patchSchema, data);
  const setData: Partial<typeof userNotifications.$inferInsert> = {};
  if (patch.enabled !== undefined) setData.enabled = patch.enabled;
  if (patch.minSeverity !== undefined) setData.config = { minSeverity: patch.minSeverity };
  await db
    .update(userNotifications)
    .set(setData)
    .where(and(eq(userNotifications.id, hookId), eq(userNotifications.userId, userId)));
  revalidatePath("/settings");
}

export async function deleteNotification(id: string) {
  const userId = await requireUser();
  const hookId = parse(uuidSchema, id);
  await db
    .delete(userNotifications)
    .where(and(eq(userNotifications.id, hookId), eq(userNotifications.userId, userId)));
  revalidatePath("/settings");
}

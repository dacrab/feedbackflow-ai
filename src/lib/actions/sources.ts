"use server";

import { captureException } from "@sentry/nextjs";
import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { db } from "@/db/client";
import { feedbackItems, userSources } from "@/db/schema";
import { encrypt } from "@/lib/crypto";
import { runIngest } from "@/lib/services/ingest-service";
import { GitHubSourceConfigSchema, uuidSchema } from "@/lib/types";
import { escapeLike } from "@/lib/utils";
import { isUniqueViolation, parse, requireUser, secretSchema } from "./guard";

const repoSchema = z
  .string()
  .regex(/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/, "invalid repo format (owner/repo)");
const tokenSchema = secretSchema.min(1);
const patchSchema = z.object({ enabled: z.boolean() });

/** Keeps the fire-and-forget ingest after an add inside the callback window. */
const INGEST_MAX_ITEMS = 20;

export async function addSource(repoRaw: string, token?: string) {
  const userId = await requireUser();
  const repo = parse(repoSchema, repoRaw);
  const ghToken = token ? parse(tokenSchema, token) : undefined;

  const source = await insertSource(userId, repo, ghToken);

  after(() => {
    runIngest({ userId, sourceId: source.id, maxItems: INGEST_MAX_ITEMS }).catch((e) =>
      captureException(e),
    );
  });
  revalidatePath("/settings");
}

/** The unique index is the real duplicate guard: a double-submit conflicts. */
async function insertSource(userId: string, repo: string, token: string | undefined) {
  try {
    const [row] = await db
      .insert(userSources)
      .values({
        userId,
        type: "github",
        config: { repo },
        secretCipher: token ? encrypt(token) : null,
      })
      .returning({ id: userSources.id });
    if (!row) throw new Error("failed to add source");
    return row;
  } catch (err) {
    if (isUniqueViolation(err)) throw new Error("that repo is already added", { cause: err });
    throw err;
  }
}

export async function updateSource(id: string, data: { enabled?: boolean }) {
  const userId = await requireUser();
  const sourceId = parse(uuidSchema, id);
  const { enabled } = parse(patchSchema, data);
  await db
    .update(userSources)
    .set({ enabled })
    .where(and(eq(userSources.id, sourceId), eq(userSources.userId, userId)));
  revalidatePath("/settings");
}

export async function deleteSource(id: string) {
  const userId = await requireUser();
  const sourceId = parse(uuidSchema, id);

  const [source] = await db
    .select({ config: userSources.config })
    .from(userSources)
    .where(and(eq(userSources.id, sourceId), eq(userSources.userId, userId)))
    .limit(1);
  if (!source) return;
  const repo = GitHubSourceConfigSchema.parse(source.config).repo;

  // Items are keyed `${repo}#${issueId}`; analyses cascade from feedback_items.
  await db.transaction(async (tx) => {
    await tx.delete(feedbackItems).where(
      and(
        eq(feedbackItems.userId, userId),
        // escapeLike so `_` or `%` in a repo name cannot match another source.
        sql`${feedbackItems.externalId} LIKE ${`${escapeLike(repo)}#%`} ESCAPE '\\'`,
      ),
    );
    await tx.delete(userSources).where(eq(userSources.id, sourceId));
  });

  revalidatePath("/settings");
}

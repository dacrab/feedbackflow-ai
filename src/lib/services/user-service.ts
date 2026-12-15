import "server-only";

import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { user } from "@/db/schema";

interface SessionProfile {
  id: string;
  email: string;
  name: string;
}

const columns = { id: user.id, email: user.email, name: user.name };

/** Mirrors the Neon Auth account into the app user row. Insert-or-read avoids
 *  churning a dead tuple on every session lookup; a conflict falls back to select. */
export async function ensureUserProfile(input: SessionProfile): Promise<SessionProfile> {
  const email = input.email.trim().toLowerCase();
  const [row] = await db
    .insert(user)
    .values({ id: input.id, email, name: input.name || (email.split("@")[0] ?? "") })
    .onConflictDoNothing({ target: user.id })
    .returning(columns);
  if (row) return row;

  const [existing] = await db.select(columns).from(user).where(eq(user.id, input.id)).limit(1);
  if (!existing) throw new Error("could not provision the account");
  return existing;
}

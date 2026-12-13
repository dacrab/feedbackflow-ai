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

/** Mirrors the signed-in Neon Auth account into the app's user row. The
 *  provider id is the only identity key. Insert-or-read (not a no-op update):
 *  this runs on every session lookup, and an UPDATE per read churns a dead
 *  tuple each time. A conflict means the row exists — or a concurrent first
 *  insert just landed, which the follow-up select then sees. */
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

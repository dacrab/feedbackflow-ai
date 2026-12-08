import "server-only";

import { sql } from "drizzle-orm";
import { db } from "@/db/client";
import { user } from "@/db/schema";

interface SessionProfile {
  id: string;
  email: string;
  name: string;
}

const columns = { id: user.id, email: user.email, name: user.name };

/** Mirrors the signed-in Neon Auth account into the app's user row. The
 *  provider id is the only identity key; a no-op conflict update makes this a
 *  single atomic statement with no read-then-insert race. */
export async function ensureUserProfile(input: SessionProfile): Promise<SessionProfile> {
  const email = input.email.trim().toLowerCase();
  const [row] = await db
    .insert(user)
    .values({ id: input.id, email, name: input.name || (email.split("@")[0] ?? "") })
    .onConflictDoUpdate({ target: user.id, set: { id: sql`excluded.id` } })
    .returning(columns);
  if (!row) throw new Error("could not provision the account");
  return row;
}

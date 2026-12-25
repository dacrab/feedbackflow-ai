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

/** Mirrors the Neon Auth account into the app user row. Reads first so the
 *  common signed-in case is one round trip and a read-only query. */
export async function ensureUserProfile(input: SessionProfile): Promise<SessionProfile> {
  const selectById = () => db.select(columns).from(user).where(eq(user.id, input.id)).limit(1);

  const [existing] = await selectById();
  if (existing) return existing;

  const email = input.email.trim().toLowerCase();
  const [created] = await db
    .insert(user)
    .values({ id: input.id, email, name: input.name || (email.split("@")[0] ?? "") })
    .onConflictDoNothing({ target: user.id })
    .returning(columns);
  if (created) return created;

  // A concurrent first request inserted the row between the select and insert.
  const [row] = await selectById();
  if (!row) throw new Error("could not provision the account");
  return row;
}

import "server-only";

import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { user } from "@/db/schema";

export interface SessionProfile {
  id: string;
  email: string;
  name: string;
}

const columns = { id: user.id, email: user.email, name: user.name };

/** Neon Auth owns identity — credentials, sessions and OAuth — while every
 *  other table in this app references its own `user` row. This mirrors the
 *  signed-in account into that row on the way into a page, so no sign-in path
 *  has to remember to provision. */
export async function ensureUserProfile(input: SessionProfile): Promise<SessionProfile> {
  const email = input.email.trim().toLowerCase();

  const [byId] = await db.select(columns).from(user).where(eq(user.id, input.id)).limit(1);
  if (byId) return byId;

  // An account that existed before the switch keeps its row: the same email
  // means the same person, and re-keying it would orphan the rows pointing at
  // the old id. Signing in with that address adopts the account.
  const [byEmail] = await db.select(columns).from(user).where(eq(user.email, email)).limit(1);
  if (byEmail) return byEmail;

  // Two requests for a brand-new session can race here; the losing insert is a
  // no-op and re-reads the winner's row.
  const [inserted] = await db
    .insert(user)
    .values({ id: input.id, email, name: input.name || email.split("@")[0] || email })
    .onConflictDoNothing()
    .returning(columns);
  if (inserted) return inserted;

  const [raced] = await db.select(columns).from(user).where(eq(user.email, email)).limit(1);
  if (!raced) throw new Error("could not provision the account");
  return raced;
}

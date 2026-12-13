import { db } from "@/db/client";
import { feedbackAnalyses, feedbackItems, user } from "@/db/schema";

// The seed creates its own user; without one `db:seed` no-ops on a fresh
// database and verifies nothing.
const SEED_USER = { id: "seed-user", name: "Seed User", email: "seed@example.com" };
const SEED_EXTERNAL_ID = "seed-1";
const SEED_SOURCE = "seed";

async function main() {
  await db.insert(user).values(SEED_USER).onConflictDoNothing({ target: user.id });

  // The (user_id, source, external_id) unique key is the idempotency guard:
  // no row back means the seed item is already there.
  const [item] = await db
    .insert(feedbackItems)
    .values({
      userId: SEED_USER.id,
      source: SEED_SOURCE,
      externalId: SEED_EXTERNAL_ID,
      rawContent: "This is a seeded feedback item to verify Neon + Drizzle wiring.",
      originalTimestamp: new Date(),
    })
    .onConflictDoNothing({
      target: [feedbackItems.userId, feedbackItems.source, feedbackItems.externalId],
    })
    .returning({ id: feedbackItems.id });
  if (!item) {
    console.log("seed data already present");
    return;
  }

  await db.insert(feedbackAnalyses).values({
    userId: SEED_USER.id,
    feedbackItemId: item.id,
    sentiment: "positive",
    topics: ["Seed"],
    severityScore: 3,
    summary: "Seeded feedback item for testing.",
  });

  console.log(`seeded ${SEED_EXTERNAL_ID} for ${SEED_USER.id}`);
}

main().catch((err) => {
  console.error(`Seed failed: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});

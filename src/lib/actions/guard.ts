import "server-only";

import { z } from "zod";
import { requireAuth } from "@/lib/api";
import { RATE_LIMITS } from "@/lib/constants";
import { parse } from "@/lib/env";
import { rateLimit } from "@/lib/rate-limit";

export { parse };

/** Authenticates and charges the rate limit, before any database work. */
export async function requireUser() {
  const userId = await requireAuth();
  if (!(await rateLimit(`actions:${userId}`, RATE_LIMITS.action))) {
    throw new Error("Too many requests. Please try again later.");
  }
  return userId;
}

/** Drizzle puts the pg code on `cause` when it wraps a driver error. */
export function isUniqueViolation(err: unknown): boolean {
  if (typeof err !== "object" || err === null) return false;
  if ("code" in err && err.code === "23505") return true;
  return "cause" in err && isUniqueViolation(err.cause);
}

/** Bounds plaintext credentials; ciphertext is longer than the plaintext. */
const SECRET_MAX_LENGTH = 512;
export const secretSchema = z.string().max(SECRET_MAX_LENGTH);

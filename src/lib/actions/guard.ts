import "server-only";

import { z } from "zod";
import { requireAuth } from "@/lib/api";
import { RATE_LIMITS } from "@/lib/constants";
import { rateLimit } from "@/lib/rate-limit";

const PRIVATE_V6 = /^(::1$|::$|f[cd][0-9a-f]{2}:|fe[89ab][0-9a-f]:)/;
const IPV4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
const MAPPED_V4 = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/;

/** Authenticates and charges the rate limit, before any database work. */
export async function requireUser() {
  const userId = await requireAuth();
  if (!(await rateLimit(`actions:${userId}`, RATE_LIMITS.action))) {
    throw new Error("Too many requests. Please try again later.");
  }
  return userId;
}

function isPrivateV4(a: number, b: number): boolean {
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 169 && b === 254)
  );
}

/** Blocks loopback, RFC1918, link-local, unique-local and cloud-metadata
 *  targets, so a stored webhook URL cannot reach internal infrastructure. */
export function isPrivateHost(hostname: string): boolean {
  const host = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".internal"))
    return true;
  if (PRIVATE_V6.test(host)) return true;

  const mapped = MAPPED_V4.exec(host)?.[1];
  if (mapped) {
    const [a = 0, b = 0] = mapped.split(".").map(Number);
    return isPrivateV4(a, b);
  }

  const v4 = IPV4.exec(host);
  if (!v4) return false;
  const [a = 0, b = 0] = v4.slice(1).map(Number);
  return isPrivateV4(a, b);
}

function errorCode(err: unknown): string | undefined {
  if (typeof err !== "object" || err === null || !("code" in err)) return undefined;
  return typeof err.code === "string" ? err.code : undefined;
}

function errorCause(err: unknown): unknown {
  if (typeof err !== "object" || err === null || !("cause" in err)) return undefined;
  return err.cause;
}

/** Drizzle puts the pg code on `cause` when it wraps a driver error. */
export function isUniqueViolation(err: unknown): boolean {
  return errorCode(err) === "23505" || errorCode(errorCause(err)) === "23505";
}

/** Bounds the plaintext of any stored credential (LLM key, GitHub token);
 *  keys are encrypted before they reach the database, so the stored value is
 *  longer than what this allows in. */
const SECRET_MAX_LENGTH = 512;
export const secretSchema = z.string().max(SECRET_MAX_LENGTH);

export function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new Error(result.error.issues[0]?.message ?? "invalid input");
  return result.data;
}

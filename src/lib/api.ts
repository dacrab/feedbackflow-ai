import "server-only";

import { NextResponse } from "next/server";
import { cache } from "react";
import { auth } from "@/lib/auth";
import { timingSafeEqual } from "@/lib/crypto";
import { cronEnv } from "@/lib/env";
import { type RateLimitConfig, rateLimit } from "@/lib/rate-limit";
import { ensureUserProfile } from "@/lib/services/user-service";

export class UnauthorizedError extends Error {
  constructor() {
    super("unauthorized");
    this.name = "UnauthorizedError";
  }
}

export function jsonError(message: string, status: number, headers?: HeadersInit) {
  return NextResponse.json({ error: message }, { status, ...(headers && { headers }) });
}

export const getServerSession = cache(async () => {
  const { data } = await auth.getSession();
  if (!data?.user) return null;
  return { user: await ensureUserProfile(data.user) };
});

export async function requireSession() {
  const session = await getServerSession();
  if (!session?.user.id) throw new UnauthorizedError();
  return session;
}

export async function requireAuth(): Promise<string> {
  const { user } = await requireSession();
  return user.id;
}

/** Fails closed so a missing secret cannot leave the cron endpoints open. */
export function requireCron(req: Request): Response | undefined {
  const { CRON_SECRET: cronSecret } = cronEnv();
  const authHeader = req.headers.get("authorization");
  if (
    cronSecret &&
    authHeader?.startsWith("Bearer ") &&
    timingSafeEqual(authHeader.slice("Bearer ".length), cronSecret)
  ) {
    return undefined;
  }
  return jsonError("unauthorized", 401);
}

/** Keyed on a caller-chosen identity, not a spoofable request header. */
export async function rateLimitResponse(
  identity: string,
  config: RateLimitConfig,
): Promise<Response | undefined> {
  if (await rateLimit(identity, config)) return undefined;
  return jsonError("too many requests", 429, {
    "Retry-After": String(Math.ceil(config.windowMs / 1000)),
  });
}

import "server-only";

import { createNeonAuth } from "@neon/auth/next/server";

/** Managed Better Auth, hosted by Neon: credentials, sessions and OAuth live in
 *  the project's `neon_auth` schema, so this app stores no passwords and holds
 *  no signing key of its own. `server-only` because the cookie secret is here —
 *  the browser talks to /api/auth instead. */
export const auth = createNeonAuth({
  baseUrl: process.env["NEON_AUTH_BASE_URL"] ?? "",
  cookies: {
    // Signs the session cookie the route handler hands back; at least 32 chars.
    secret: process.env["NEON_AUTH_COOKIE_SECRET"] ?? "",
    // The proxy caches the session for 5 minutes by default; a demo has no
    // reason to hold a revoked session longer than that.
    sessionDataTtl: 300,
  },
  // Warnings only: the SDK logs every upstream auth call at debug.
  logLevel: "warn",
});

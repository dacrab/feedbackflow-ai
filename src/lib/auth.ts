import "server-only";

import { createNeonAuth } from "@neon/auth/next/server";
import { authEnv } from "@/lib/env";

const { NEON_AUTH_BASE_URL, NEON_AUTH_COOKIE_SECRET } = authEnv();

export const auth = createNeonAuth({
  baseUrl: NEON_AUTH_BASE_URL,
  cookies: {
    secret: NEON_AUTH_COOKIE_SECRET,
    sessionDataTtl: 300,
  },
  logLevel: "warn",
});

"use client";

import { createAuthClient } from "@neon/auth/next";

/** Browser-side auth API. Same-origin, so no baseURL is needed: the SDK posts to
 *  /api/auth, where the route handler proxies to Neon Auth. Methods throw on a
 *  failed request, which useAction() turns into a toast. */
export const authClient = createAuthClient();

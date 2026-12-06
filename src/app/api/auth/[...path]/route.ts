import { auth } from "@/lib/auth";

/** Every auth endpoint (sign-up, sign-in, sign-out, session) is proxied here by
 *  the SDK; the browser client in src/lib/auth-client.ts posts to this path. */
export const { GET, POST } = auth.handler();

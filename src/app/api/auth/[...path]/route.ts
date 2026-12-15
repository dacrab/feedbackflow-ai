import { auth } from "@/lib/auth";

/** Auth endpoints proxied here by the SDK; the browser client posts to /api/auth. */
export const { GET, POST } = auth.handler();

import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { LOGIN_PATH } from "@/lib/constants";

async function handle(req: Request) {
  // Revokes the session upstream and expires the cookie; a bare redirect would
  // leave the token valid until it aged out.
  await auth.signOut().catch(() => undefined);
  // 303, not the default 307: 307 preserves the method, so the browser would
  // re-POST to /login and get a 405.
  return NextResponse.redirect(new URL(LOGIN_PATH, req.url), 303);
}

export { handle as POST };

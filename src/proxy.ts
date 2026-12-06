import { type NextRequest, NextResponse } from "next/server";

/** Next stamps every script it renders with the nonce from this header, so the
 *  request header and the response header must carry the same value. */
const NONCE_HEADER = "x-nonce";
const NONCE_BYTES = 16;

function generateNonce(): string {
  const bytes = new Uint8Array(NONCE_BYTES);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes));
}

/** Sentry serves ingest from a per-region host (`o123.ingest.de.sentry.io` for
 *  the EU) and a wildcard matches one label only, so each region is listed;
 *  otherwise every browser event is dropped by the CSP. */
const SENTRY_INGEST = [
  "https://*.ingest.sentry.io",
  "https://*.ingest.us.sentry.io",
  "https://*.ingest.de.sentry.io",
  "wss://*.ingest.sentry.io",
  "wss://*.ingest.us.sentry.io",
  "wss://*.ingest.de.sentry.io",
];

export function contentSecurityPolicy(nonce: string, production: boolean): string {
  return [
    `default-src 'self'`,
    // strict-dynamic: the nonce'd bundle may load further chunks (Next's
    // route-level scripts, Sentry's client) without listing every file. Dev
    // builds and React refresh need eval; production must not have it.
    [
      "script-src 'self' 'strict-dynamic'",
      `'nonce-${nonce}'`,
      ...(production ? [] : ["'unsafe-eval'"]),
    ].join(" "),
    // Inline styles: Tailwind's runtime and Recharts' tooltips set them.
    "style-src 'self' 'unsafe-inline'",
    // Hero images and avatars come from arbitrary https hosts.
    "img-src 'self' data: https:",
    ["connect-src 'self'", ...SENTRY_INGEST].join(" "),
    "font-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'",
  ].join("; ");
}

export default function proxy(request: NextRequest) {
  const nonce = generateNonce();
  const csp = contentSecurityPolicy(nonce, process.env.NODE_ENV === "production");

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set(NONCE_HEADER, nonce);
  // Next reads the policy off the request to stamp its own script tags.
  requestHeaders.set("Content-Security-Policy", csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  // Static assets carry no scripts of their own and are immutable, so skipping
  // them keeps the per-request nonce off the hot path.
  matcher: ["/((?!_next/static|_next/image|_static|_vercel|favicon|icon).*)"],
};

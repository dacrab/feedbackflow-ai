import * as Sentry from "@sentry/nextjs";

export function register() {
  // Server-side init is the same for both runtimes; only the browser bundle
  // needs its own config, which Next loads from instrumentation-client.ts.
  if (process.env["NEXT_RUNTIME"] === "nodejs" || process.env["NEXT_RUNTIME"] === "edge") {
    Sentry.init({
      dsn: process.env["SENTRY_DSN"],
      environment: process.env["VERCEL_ENV"] || process.env["NODE_ENV"] || "development",
      tracesSampleRate: 0.1,
      // Unauthenticated requests are redirected to login; not application errors.
      beforeSend: (event) =>
        event.exception?.values?.some((value) => value.type === "UnauthorizedError") ? null : event,
    });
  }
}

// Next calls this for every error thrown out of a route handler or Server
// Component. Without it those errors never become Sentry events.
export const onRequestError = Sentry.captureRequestError;

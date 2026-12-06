import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// The auth SDK validates its configuration the moment it is imported, and any
// server module can pull it in transitively. Nothing under test signs anyone in.
process.env["NEON_AUTH_BASE_URL"] ??= "https://example.neonauth.test/neondb/auth";
process.env["NEON_AUTH_COOKIE_SECRET"] ??= "test-cookie-secret-at-least-32-chars";

// RTL only auto-cleans when Vitest globals are enabled, which they are not, so
// without this every rendered tree leaks into the next test.
afterEach(() => {
  if (typeof document !== "undefined") cleanup();
});

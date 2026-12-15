// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { appUrlEnv, authEnv, cronEnv, databaseEnv, encryptionEnv } from "./env";

const KEYS = [
  "DATABASE_URL",
  "NEON_AUTH_BASE_URL",
  "NEON_AUTH_COOKIE_SECRET",
  "ENCRYPTION_KEY",
  "NEXT_PUBLIC_APP_URL",
  "CRON_SECRET",
] as const;
let saved: Record<string, string | undefined>;

beforeEach(() => {
  saved = Object.fromEntries(KEYS.map((key) => [key, process.env[key]]));
});

afterEach(() => {
  for (const key of KEYS) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
});

describe("databaseEnv", () => {
  it("accepts a PostgreSQL URL", () => {
    process.env["DATABASE_URL"] = "postgresql://user:pass@host:5432/db";
    expect(databaseEnv().DATABASE_URL).toBe("postgresql://user:pass@host:5432/db");
  });

  it("requires a PostgreSQL URL", () => {
    delete process.env["DATABASE_URL"];
    expect(() => databaseEnv()).toThrow("DATABASE_URL is required");

    process.env["DATABASE_URL"] = "not-a-url";
    expect(() => databaseEnv()).toThrow("must be a valid URL");

    process.env["DATABASE_URL"] = "https://example.com";
    expect(() => databaseEnv()).toThrow("must be a PostgreSQL URL");

    process.env["DATABASE_URL"] = "mysql://user:pass@host/db";
    expect(() => databaseEnv()).toThrow("must be a PostgreSQL URL");
  });
});

describe("authEnv", () => {
  it("requires a URL and a long enough secret", () => {
    delete process.env["NEON_AUTH_BASE_URL"];
    expect(() => authEnv()).toThrow("NEON_AUTH_BASE_URL is required");

    process.env["NEON_AUTH_BASE_URL"] = "not-a-url";
    expect(() => authEnv()).toThrow("must be a valid URL");

    process.env["NEON_AUTH_BASE_URL"] = "https://auth.example.com";
    process.env["NEON_AUTH_COOKIE_SECRET"] = "short";
    expect(() => authEnv()).toThrow("at least 32 characters");
  });

  it("returns the validated auth settings", () => {
    process.env["NEON_AUTH_BASE_URL"] = "https://auth.example.com";
    process.env["NEON_AUTH_COOKIE_SECRET"] = "a".repeat(32);
    expect(authEnv()).toEqual({
      NEON_AUTH_BASE_URL: "https://auth.example.com",
      NEON_AUTH_COOKIE_SECRET: "a".repeat(32),
    });
  });
});

describe("encryptionEnv", () => {
  it("requires a 64-character hex key", () => {
    delete process.env["ENCRYPTION_KEY"];
    expect(() => encryptionEnv()).toThrow("ENCRYPTION_KEY is required");

    process.env["ENCRYPTION_KEY"] = "not-hex";
    expect(() => encryptionEnv()).toThrow("64 hex characters");

    process.env["ENCRYPTION_KEY"] = "a".repeat(64);
    expect(encryptionEnv().ENCRYPTION_KEY).toBe("a".repeat(64));
  });
});

describe("optional env", () => {
  it("allows unset app URL and cron secret, but rejects malformed values", () => {
    delete process.env["NEXT_PUBLIC_APP_URL"];
    delete process.env["CRON_SECRET"];
    expect(appUrlEnv()).toEqual({ NEXT_PUBLIC_APP_URL: undefined });
    expect(cronEnv()).toEqual({ CRON_SECRET: undefined });

    process.env["NEXT_PUBLIC_APP_URL"] = "nope";
    expect(() => appUrlEnv()).toThrow("must be a valid URL");

    process.env["NEXT_PUBLIC_APP_URL"] = "https://example.com";
    expect(appUrlEnv().NEXT_PUBLIC_APP_URL).toBe("https://example.com");

    process.env["CRON_SECRET"] = "";
    expect(() => cronEnv()).toThrow("must not be empty");
  });
});

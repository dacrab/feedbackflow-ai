// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const insertMock = vi.fn();
const capturedValues: unknown[] = [];

vi.mock("@/db/client", () => ({
  db: { insert: insertMock },
}));

vi.mock("@/db/schema", () => ({
  rateLimits: {},
  ingestRuns: {},
}));

function mockDbCount(count: number) {
  insertMock.mockReturnValue({
    values: (values: unknown) => {
      capturedValues.push(values);
      return { onConflictDoUpdate: () => ({ returning: async () => [{ count }] }) };
    },
  });
}

const { rateLimit } = await import("./rate-limit");

describe("rateLimit", () => {
  beforeEach(() => {
    mockDbCount(1);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
    capturedValues.length = 0;
  });

  it("allows when count is under the limit", async () => {
    mockDbCount(2);
    expect(await rateLimit("k", { maxRequests: 3, windowMs: 1000 })).toBe(true);
  });

  it("allows exactly at the limit", async () => {
    mockDbCount(3);
    expect(await rateLimit("k", { maxRequests: 3, windowMs: 1000 })).toBe(true);
  });

  it("blocks when count exceeds the limit", async () => {
    mockDbCount(4);
    expect(await rateLimit("k", { maxRequests: 3, windowMs: 1000 })).toBe(false);
  });

  it("blocks all requests when maxRequests is 0", async () => {
    expect(await rateLimit("k", { maxRequests: 0, windowMs: 1000 })).toBe(false);
  });

  it("records the identifier and window start on insert", async () => {
    await rateLimit("user-1", { maxRequests: 5, windowMs: 2000 });
    expect(capturedValues[0]).toMatchObject({ key: "user-1", count: 1 });
    expect((capturedValues[0] as { windowStartedAt: Date }).windowStartedAt).toBeInstanceOf(Date);
  });
});

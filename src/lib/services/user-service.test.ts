// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

// The service reads one row per lookup, so each select resolves a queued result
// and each insert returns its own queue.
const selectResults: unknown[][] = [];
const insertResults: unknown[][] = [];
const insertValues = vi.fn();

function selectChain() {
  const rows = selectResults.shift() ?? [];
  const chain = {
    from: () => chain,
    where: () => chain,
    limit: () => Promise.resolve(rows),
  };
  return chain;
}

function insertChain() {
  const rows = insertResults.shift() ?? [];
  const chain = {
    values: (values: unknown) => {
      insertValues(values);
      return chain;
    },
    onConflictDoNothing: () => chain,
    returning: () => Promise.resolve(rows),
  };
  return chain;
}

vi.mock("@/db/client", () => ({
  db: { select: () => selectChain(), insert: () => insertChain() },
}));

const { ensureUserProfile } = await import("./user-service");

const alice = { id: "auth_1", email: "Alice@Example.com", name: "Alice" };

beforeEach(() => {
  selectResults.length = 0;
  insertResults.length = 0;
  insertValues.mockClear();
});

describe("ensureUserProfile", () => {
  it("returns the existing row for a known session user", async () => {
    selectResults.push([{ id: "auth_1", email: "alice@example.com", name: "Alice" }]);
    await expect(ensureUserProfile(alice)).resolves.toEqual({
      id: "auth_1",
      email: "alice@example.com",
      name: "Alice",
    });
    expect(insertValues).not.toHaveBeenCalled();
  });

  it("adopts a row that already owns the email instead of re-keying it", async () => {
    selectResults.push([], [{ id: "user_legacy", email: "alice@example.com", name: "Alice" }]);
    await expect(ensureUserProfile(alice)).resolves.toEqual({
      id: "user_legacy",
      email: "alice@example.com",
      name: "Alice",
    });
    expect(insertValues).not.toHaveBeenCalled();
  });

  it("inserts a lowercased, trimmed profile for a new account", async () => {
    selectResults.push([], []);
    insertResults.push([{ id: "auth_1", email: "alice@example.com", name: "Alice" }]);
    await expect(ensureUserProfile({ ...alice, email: "  Alice@Example.com  " })).resolves.toEqual({
      id: "auth_1",
      email: "alice@example.com",
      name: "Alice",
    });
    expect(insertValues).toHaveBeenCalledWith({
      id: "auth_1",
      email: "alice@example.com",
      name: "Alice",
    });
  });

  it("falls back to the email in the local part when the provider sends no name", async () => {
    selectResults.push([], []);
    insertResults.push([{ id: "auth_2", email: "bob@example.com", name: "bob" }]);
    await ensureUserProfile({ id: "auth_2", email: "bob@example.com", name: "" });
    expect(insertValues).toHaveBeenCalledWith({
      id: "auth_2",
      email: "bob@example.com",
      name: "bob",
    });
  });

  it("re-reads the row when a concurrent request wins the insert", async () => {
    selectResults.push([], [], [{ id: "auth_1", email: "alice@example.com", name: "Alice" }]);
    insertResults.push([]);
    await expect(ensureUserProfile(alice)).resolves.toEqual({
      id: "auth_1",
      email: "alice@example.com",
      name: "Alice",
    });
  });

  it("throws when nothing could be written or read", async () => {
    selectResults.push([], [], []);
    insertResults.push([]);
    await expect(ensureUserProfile(alice)).rejects.toThrow(/could not provision/);
  });
});

// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const insertResults: unknown[][] = [];
const insertValues = vi.fn();

function insertChain() {
  const rows = insertResults.shift() ?? [];
  const chain = {
    values: (values: unknown) => {
      insertValues(values);
      return chain;
    },
    onConflictDoUpdate: () => chain,
    returning: () => Promise.resolve(rows),
  };
  return chain;
}

vi.mock("@/db/client", () => ({ db: { insert: () => insertChain() } }));

const { ensureUserProfile } = await import("./user-service");

const alice = { id: "auth_1", email: "Alice@Example.com", name: "Alice" };

beforeEach(() => {
  insertResults.length = 0;
  insertValues.mockClear();
});

describe("ensureUserProfile", () => {
  it("returns the row for a known session user", async () => {
    insertResults.push([{ id: "auth_1", email: "alice@example.com", name: "Alice" }]);
    await expect(ensureUserProfile(alice)).resolves.toEqual({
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

  it("inserts a lowercased, trimmed profile for a new account", async () => {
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

  it("does not adopt a different account that already owns the email", async () => {
    insertResults.push([{ id: "auth_2", email: "alice@example.com", name: "Alice" }]);
    await expect(ensureUserProfile({ ...alice, id: "auth_2" })).resolves.toMatchObject({
      id: "auth_2",
    });
  });

  it("falls back to the email local part when the provider sends no name", async () => {
    insertResults.push([{ id: "auth_2", email: "bob@example.com", name: "bob" }]);
    await ensureUserProfile({ id: "auth_2", email: "bob@example.com", name: "" });
    expect(insertValues).toHaveBeenCalledWith({
      id: "auth_2",
      email: "bob@example.com",
      name: "bob",
    });
  });

  it("throws when the upsert returns nothing", async () => {
    insertResults.push([]);
    await expect(ensureUserProfile(alice)).rejects.toThrow(/could not provision/);
  });
});

// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const insertResults: unknown[][] = [];
const selectResults: unknown[][] = [];
const insertValues = vi.fn();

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

function selectChain() {
  const rows = selectResults.shift() ?? [];
  return {
    from: () => ({
      where: () => ({
        limit: () => Promise.resolve(rows),
      }),
    }),
  };
}

vi.mock("@/db/client", () => ({
  db: { insert: () => insertChain(), select: () => selectChain() },
}));

const { ensureUserProfile } = await import("./user-service");

const alice = { id: "auth_1", email: "Alice@Example.com", name: "Alice" };
const aliceRow = { id: "auth_1", email: "alice@example.com", name: "Alice" };

beforeEach(() => {
  insertResults.length = 0;
  selectResults.length = 0;
  insertValues.mockClear();
});

describe("ensureUserProfile", () => {
  it("returns the existing row without writing", async () => {
    selectResults.push([aliceRow]);
    await expect(ensureUserProfile(alice)).resolves.toEqual(aliceRow);
    expect(insertValues).not.toHaveBeenCalled();
  });

  it("inserts a lowercased, trimmed profile for a new account", async () => {
    selectResults.push([]);
    insertResults.push([aliceRow]);
    await expect(ensureUserProfile({ ...alice, email: "  Alice@Example.com  " })).resolves.toEqual(
      aliceRow,
    );
    expect(insertValues).toHaveBeenCalledWith(aliceRow);
  });

  it("does not adopt a different account that already owns the email", async () => {
    selectResults.push([]);
    insertResults.push([{ id: "auth_2", email: "alice@example.com", name: "Alice" }]);
    await expect(ensureUserProfile({ ...alice, id: "auth_2" })).resolves.toMatchObject({
      id: "auth_2",
    });
  });

  it("falls back to the email local part when the provider sends no name", async () => {
    selectResults.push([]);
    insertResults.push([{ id: "auth_2", email: "bob@example.com", name: "bob" }]);
    await ensureUserProfile({ id: "auth_2", email: "bob@example.com", name: "" });
    expect(insertValues).toHaveBeenCalledWith({
      id: "auth_2",
      email: "bob@example.com",
      name: "bob",
    });
  });

  it("re-reads after a concurrent first-request insert", async () => {
    selectResults.push([], [aliceRow]);
    insertResults.push([]);
    await expect(ensureUserProfile(alice)).resolves.toEqual(aliceRow);
  });

  it("throws when neither the insert nor the follow-up select finds a row", async () => {
    selectResults.push([], []);
    insertResults.push([]);
    await expect(ensureUserProfile(alice)).rejects.toThrow(/could not provision/);
  });
});

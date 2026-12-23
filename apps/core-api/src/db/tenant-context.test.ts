import { describe, expect, it, vi } from "vitest";
import type { Pool, PoolClient } from "pg";
import { withTenantTransaction } from "./tenant-context.js";

const organizationId = "11111111-1111-4111-8111-111111111111";

function createPoolMock(options: { failOn?: string } = {}) {
  const calls: Array<{ sql: string; values?: unknown[] | undefined }> = [];
  const release = vi.fn();
  const client = {
    query: vi.fn(async (sql: string, values?: unknown[]) => {
      calls.push({ sql, values });
      if (options.failOn === sql) throw new Error("database_error");
      return { rows: [], rowCount: 0 };
    }),
    release
  };
  const connect = vi.fn(async () => client);
  return {
    pool: { connect } as unknown as Pool,
    client: client as unknown as PoolClient,
    calls,
    connect,
    release
  };
}

describe("withTenantTransaction", () => {
  it("sets transaction-local organization context before running work and commits", async () => {
    const mock = createPoolMock();
    const work = vi.fn(async (client: PoolClient) => {
      await client.query("SELECT 1");
      return "result";
    });

    await expect(withTenantTransaction(mock.pool, organizationId, work)).resolves.toBe("result");

    expect(mock.connect).toHaveBeenCalledOnce();
    expect(mock.calls).toEqual([
      { sql: "BEGIN", values: undefined },
      {
        sql: "SELECT set_config('app.current_organization_id', $1, true)",
        values: [organizationId]
      },
      { sql: "SELECT 1", values: undefined },
      { sql: "COMMIT", values: undefined }
    ]);
    expect(mock.release).toHaveBeenCalledOnce();
  });

  it("rolls back and releases the client when work fails", async () => {
    const mock = createPoolMock();
    const failure = new Error("work_failed");

    await expect(
      withTenantTransaction(mock.pool, organizationId, async () => {
        throw failure;
      })
    ).rejects.toBe(failure);

    expect(mock.calls.map(call => call.sql)).toEqual([
      "BEGIN",
      "SELECT set_config('app.current_organization_id', $1, true)",
      "ROLLBACK"
    ]);
    expect(mock.release).toHaveBeenCalledOnce();
  });

  it("rolls back if setting tenant context fails", async () => {
    const mock = createPoolMock({
      failOn: "SELECT set_config('app.current_organization_id', $1, true)"
    });
    const work = vi.fn(async () => undefined);

    await expect(withTenantTransaction(mock.pool, organizationId, work))
      .rejects.toThrow("database_error");

    expect(work).not.toHaveBeenCalled();
    expect(mock.calls.map(call => call.sql)).toEqual([
      "BEGIN",
      "SELECT set_config('app.current_organization_id', $1, true)",
      "ROLLBACK"
    ]);
    expect(mock.release).toHaveBeenCalledOnce();
  });

  it("rejects malformed organization IDs before acquiring a connection", async () => {
    const mock = createPoolMock();

    await expect(withTenantTransaction(mock.pool, "not-a-uuid", async () => undefined))
      .rejects.toThrow("invalid_tenant_context");

    expect(mock.connect).not.toHaveBeenCalled();
    expect(mock.release).not.toHaveBeenCalled();
  });
});

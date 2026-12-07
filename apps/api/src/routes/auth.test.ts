import { describe, expect, it } from "vitest";
import type { Database } from "../db/client.js";
import { createApp } from "../index.js";

function createFakeDb(queryResult: unknown[] = []): Database {
  const chain = {
    from: () => chain,
    innerJoin: () => chain,
    where: () => chain,
    limit: () => Promise.resolve(queryResult),
  };
  return {
    select: () => chain,
    execute: () => Promise.resolve([]),
  } as unknown as Database;
}

const testEnv = {
  DATABASE_URL: "postgresql://test",
  SESSION_SECRET: "test-secret",
};

describe("auth and RBAC middleware", () => {
  it("rejects unauthenticated access to /api/auth/me with 401", async () => {
    const app = createApp({
      dbFactory: () => ({ db: createFakeDb(), close: async () => {} }),
    });

    const res = await app.request("/api/auth/me", {}, testEnv);
    expect(res.status).toBe(401);
  });

  it("rejects invalid login payloads with 400", async () => {
    const app = createApp({
      dbFactory: () => ({ db: createFakeDb(), close: async () => {} }),
    });

    const res = await app.request(
      "/api/auth/login",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: "", password: "" }),
      },
      testEnv,
    );
    expect(res.status).toBe(400);
  });

  it("blocks cashier role from PATCH /api/store-settings with 403", async () => {
    const cashierDb = createFakeDb([
      { id: 2, fullName: "Kasir Utama", username: "kasir", role: "cashier" },
    ]);
    const app = createApp({
      dbFactory: () => ({ db: cashierDb, close: async () => {} }),
    });

    const res = await app.request(
      "/api/store-settings",
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Cookie: "pos_session=valid-test-token",
        },
        body: JSON.stringify({
          name: "Toko Baru",
          address: "",
          phone: "",
          receiptPaperWidth: "58mm",
          allowNegativeStock: false,
          receiptFooter: "",
        }),
      },
      testEnv,
    );
    expect(res.status).toBe(403);
  });

  it("blocks cashier from admin sales list (403) but allows receipt endpoint (not 403)", async () => {
    let callCount = 0;
    const chain = {
      from: () => chain,
      innerJoin: () => chain,
      where: () => chain,
      limit: () => {
        callCount += 1;
        // First query is session auth (returns cashier), subsequent query returns empty sale (404)
        if (callCount === 1) {
          return Promise.resolve([
            { id: 2, fullName: "Kasir Utama", username: "kasir", role: "cashier" },
          ]);
        }
        return Promise.resolve([]);
      },
    };
    const db = { select: () => chain } as unknown as Database;
    const app = createApp({ dbFactory: () => ({ db, close: async () => {} }) });

    const listRes = await app.request(
      "/api/sales",
      { headers: { Cookie: "pos_session=valid-test-token" } },
      testEnv,
    );
    expect(listRes.status).toBe(403);

    callCount = 0;
    const receiptRes = await app.request(
      "/api/sales/999/receipt",
      { headers: { Cookie: "pos_session=valid-test-token" } },
      testEnv,
    );
    expect(receiptRes.status).toBe(404);
  });

  it("blocks cashier from admin-only stock and purchase reports with 403", async () => {
    const cashierDb = createFakeDb([
      { id: 2, fullName: "Kasir Utama", username: "kasir", role: "cashier" },
    ]);
    const app = createApp({ dbFactory: () => ({ db: cashierDb, close: async () => {} }) });

    const stockReport = await app.request(
      "/api/reports/stocks",
      { headers: { Cookie: "pos_session=valid-test-token" } },
      testEnv,
    );
    expect(stockReport.status).toBe(403);

    const purchaseReport = await app.request(
      "/api/reports/purchases",
      { headers: { Cookie: "pos_session=valid-test-token" } },
      testEnv,
    );
    expect(purchaseReport.status).toBe(403);
  });
});

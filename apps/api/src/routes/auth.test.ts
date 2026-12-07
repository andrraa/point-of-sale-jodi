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
});

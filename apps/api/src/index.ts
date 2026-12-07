import { sql } from "drizzle-orm";
import { Hono } from "hono";
import { createDb } from "./db/client.js";

export interface AppBindings {
  DATABASE_URL: string;
  SESSION_SECRET: string;
  APP_ORIGIN?: string;
  ASSETS?: Fetcher;
}

const app = new Hono<{ Bindings: AppBindings }>().basePath("/api");

const routes = app.get("/health", async (c) => {
  const { db, close } = createDb(c.env.DATABASE_URL);
  try {
    await db.execute(sql`SELECT 1`);
    return c.json({ status: "ok", db: "connected" });
  } catch {
    return c.json({ status: "error", db: "disconnected" }, 503);
  } finally {
    await close();
  }
});

export type AppType = typeof routes;

export default {
  fetch: app.fetch,
  // Keep Supabase Free Tier active during store holidays (> 7 days idle)
  async scheduled(_event: ScheduledEvent, env: AppBindings, ctx: ExecutionContext) {
    ctx.waitUntil(
      (async () => {
        const { db, close } = createDb(env.DATABASE_URL);
        try {
          await db.execute(sql`SELECT 1`);
        } finally {
          await close();
        }
      })(),
    );
  },
};

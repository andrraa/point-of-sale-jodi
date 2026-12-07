import { sql } from "drizzle-orm";
import { Hono } from "hono";
import { createDb, type Database } from "./db/client.js";
import { authRoutes } from "./routes/auth.js";
import { cashierRoutes } from "./routes/cashier.js";
import { customersRoutes } from "./routes/customers.js";
import { dashboardRoutes } from "./routes/dashboard.js";
import { categoriesRoutes, regionsRoutes } from "./routes/master.js";
import { productsRoutes } from "./routes/products.js";
import { purchasesRoutes } from "./routes/purchases.js";
import { reportsRoutes } from "./routes/reports.js";
import { salesRoutes } from "./routes/sales.js";
import { stockLogsRoutes } from "./routes/stock-logs.js";
import { stockTakensRoutes } from "./routes/stock-takens.js";
import { storeSettingsRoutes } from "./routes/store-settings.js";
import { suppliersRoutes } from "./routes/suppliers.js";
import { usersRoutes } from "./routes/users.js";
import type { AppBindings, AppEnv } from "./types.js";

export interface CreateAppOptions {
  dbFactory?: (databaseUrl: string) => { db: Database; close: () => Promise<void> };
}

export function createApp(options: CreateAppOptions = {}) {
  const dbFactory = options.dbFactory ?? createDb;

  const app = new Hono<AppEnv>().basePath("/api");

  app.use("*", async (c, next) => {
    const { db, close } = dbFactory(c.env.DATABASE_URL);
    c.set("db", db);
    try {
      await next();
    } finally {
      await close();
    }
  });

  app.onError((err, c) => {
    console.error("[API Error]", err);
    return c.json({ error: "Terjadi kesalahan pada server." }, 500);
  });

  const routes = app
    .get("/health", async (c) => {
      try {
        await c.get("db").execute(sql`SELECT 1`);
        return c.json({ status: "ok", db: "connected" });
      } catch {
        return c.json({ status: "error", db: "disconnected" }, 503);
      }
    })
    .route("/auth", authRoutes)
    .route("/dashboard", dashboardRoutes)
    .route("/cashier", cashierRoutes)
    .route("/sales", salesRoutes)
    .route("/reports", reportsRoutes)
    .route("/store-settings", storeSettingsRoutes)
    .route("/categories", categoriesRoutes)
    .route("/regions", regionsRoutes)
    .route("/suppliers", suppliersRoutes)
    .route("/customers", customersRoutes)
    .route("/users", usersRoutes)
    .route("/products", productsRoutes)
    .route("/purchases", purchasesRoutes)
    .route("/stock-logs", stockLogsRoutes)
    .route("/stock-takens", stockTakensRoutes);

  return routes;
}

const app = createApp();

export type AppType = typeof app;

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

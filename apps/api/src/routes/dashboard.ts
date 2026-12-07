import { and, desc, eq, gt, gte, isNull, lte, ne, sql } from "drizzle-orm";
import { Hono } from "hono";
import { customerCredits, customers, products, sales, users } from "../db/schema.js";
import { requireAuth } from "../middleware/auth.js";
import type { AppEnv } from "../types.js";

function getJakartaStartOfToday(): Date {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === "year")?.value ?? "2026";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return new Date(`${y}-${m}-${d}T00:00:00+07:00`);
}

export const dashboardRoutes = new Hono<AppEnv>()
  .use("*", requireAuth)
  .get("/summary", async (c) => {
    const db = c.get("db");
    const startOfToday = getJakartaStartOfToday();

    const [todaySales] = await db
      .select({
        count: sql<number>`count(*)::int`,
        revenue: sql<number>`coalesce(sum(${sales.totalPrice}), 0)::bigint`,
      })
      .from(sales)
      .where(and(gte(sales.createdAt, startOfToday), ne(sales.status, "cancelled")));

    const [unpaidCredits] = await db
      .select({
        totalDebt: sql<number>`coalesce(sum(${customerCredits.remainingDebt}), 0)::bigint`,
        unpaidCount: sql<number>`count(*)::int`,
      })
      .from(customerCredits)
      .where(eq(customerCredits.status, "unpaid"));

    const [stockStats] = await db
      .select({
        totalUnits: sql<number>`coalesce(sum(${products.stockTotal}), 0)::int`,
        lowStockCount: sql<number>`count(*) filter (where ${products.stockTotal} <= 5)::int`,
        totalSkus: sql<number>`count(*)::int`,
      })
      .from(products)
      .where(isNull(products.deletedAt));

    const topProducts = await db
      .select({
        id: products.id,
        code: products.code,
        name: products.name,
        stockOut: products.stockOut,
        stockTotal: products.stockTotal,
        unit: products.unit,
      })
      .from(products)
      .where(and(isNull(products.deletedAt), gt(products.stockOut, 0)))
      .orderBy(desc(products.stockOut))
      .limit(10);

    const recentSales = await db
      .select({
        id: sales.id,
        invoice: sales.invoice,
        customerName: customers.name,
        cashierName: users.fullName,
        totalPrice: sales.totalPrice,
        status: sales.status,
        createdAt: sales.createdAt,
      })
      .from(sales)
      .innerJoin(customers, eq(sales.customerId, customers.id))
      .innerJoin(users, eq(sales.cashierId, users.id))
      .where(ne(sales.status, "cancelled"))
      .orderBy(desc(sales.createdAt), desc(sales.id))
      .limit(10);

    const lowStockItems = await db
      .select({
        id: products.id,
        code: products.code,
        name: products.name,
        stockTotal: products.stockTotal,
        unit: products.unit,
      })
      .from(products)
      .where(and(isNull(products.deletedAt), lte(products.stockTotal, 5)))
      .orderBy(products.stockTotal)
      .limit(10);

    return c.json({
      kpi: {
        todaySalesCount: todaySales?.count ?? 0,
        todayRevenue: Number(todaySales?.revenue ?? 0),
        unpaidDebtTotal: Number(unpaidCredits?.totalDebt ?? 0),
        unpaidDebtCount: unpaidCredits?.unpaidCount ?? 0,
        totalStockUnits: stockStats?.totalUnits ?? 0,
        totalSkus: stockStats?.totalSkus ?? 0,
        lowStockCount: stockStats?.lowStockCount ?? 0,
      },
      topProducts,
      recentSales,
      lowStockItems,
    });
  });

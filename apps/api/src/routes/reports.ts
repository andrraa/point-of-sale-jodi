import { and, asc, desc, eq, gte, isNull, lte, ne, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { Hono } from "hono";
import {
  categories,
  customers,
  products,
  purchases,
  regions,
  saleItems,
  sales,
  stockTakens,
  suppliers,
  users,
} from "../db/schema.js";
import { requireAdmin, requireAuth } from "../middleware/auth.js";
import type { AppEnv } from "../types.js";

function parseDateBounds(from?: string, to?: string) {
  return {
    fromDate: from ? new Date(`${from}T00:00:00+07:00`) : undefined,
    toDate: to ? new Date(`${to}T23:59:59.999+07:00`) : undefined,
  };
}

export const reportsRoutes = new Hono<AppEnv>()
  .use("*", requireAuth)
  // Sales detail report (Admin + Cashier)
  .get("/sales-detail", async (c) => {
    const db = c.get("db");
    const { fromDate, toDate } = parseDateBounds(c.req.query("from"), c.req.query("to"));

    const conditions = [ne(sales.status, "cancelled")];
    if (fromDate) conditions.push(gte(sales.createdAt, fromDate));
    if (toDate) conditions.push(lte(sales.createdAt, toDate));
    const where = and(...conditions);

    const rows = await db
      .select({
        id: saleItems.id,
        invoice: sales.invoice,
        createdAt: sales.createdAt,
        customerName: customers.name,
        cashierName: users.fullName,
        productCode: saleItems.productCodeSnapshot,
        productName: saleItems.productNameSnapshot,
        quantity: saleItems.quantity,
        costPrice: saleItems.costPrice,
        unitPrice: saleItems.unitPrice,
        discountAmount: saleItems.discountAmount,
        lineTotal: saleItems.lineTotal,
        status: sales.status,
      })
      .from(saleItems)
      .innerJoin(sales, eq(saleItems.saleId, sales.id))
      .innerJoin(customers, eq(sales.customerId, customers.id))
      .innerJoin(users, eq(sales.cashierId, users.id))
      .where(where)
      .orderBy(desc(sales.createdAt), asc(saleItems.id))
      .limit(2000);

    let totalQty = 0;
    let totalRevenue = 0;
    let totalCost = 0;
    let totalDiscount = 0;

    for (const r of rows) {
      totalQty += r.quantity;
      totalRevenue += r.lineTotal;
      totalCost += r.costPrice * r.quantity;
      totalDiscount += r.discountAmount;
    }

    return c.json({
      rows,
      summary: {
        rowCount: rows.length,
        totalQty,
        totalRevenue,
        totalCost,
        totalDiscount,
        grossProfit: totalRevenue - totalCost,
      },
    });
  })
  // Monthly general sales report (Admin + Cashier)
  .get("/sales-monthly", async (c) => {
    const db = c.get("db");
    const { fromDate, toDate } = parseDateBounds(c.req.query("from"), c.req.query("to"));

    const conditions = [ne(sales.status, "cancelled")];
    if (fromDate) conditions.push(gte(sales.createdAt, fromDate));
    if (toDate) conditions.push(lte(sales.createdAt, toDate));
    const where = and(...conditions);

    const monthExpr = sql<string>`to_char(${sales.createdAt} AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM')`;

    const rows = await db
      .select({
        month: monthExpr,
        saleCount: sql<number>`count(*)::int`,
        totalRevenue: sql<number>`coalesce(sum(${sales.totalPrice}), 0)::bigint`,
        totalDiscount: sql<number>`coalesce(sum(${sales.discountTotal}), 0)::bigint`,
        totalDebt: sql<number>`coalesce(sum(${sales.totalDebt}), 0)::bigint`,
      })
      .from(sales)
      .where(where)
      .groupBy(monthExpr)
      .orderBy(desc(monthExpr));

    const formatted = rows.map((r) => ({
      month: r.month,
      saleCount: r.saleCount,
      totalRevenue: Number(r.totalRevenue),
      totalDiscount: Number(r.totalDiscount),
      totalDebt: Number(r.totalDebt),
    }));

    return c.json({
      rows: formatted,
      summary: {
        totalSales: formatted.reduce((s, r) => s + r.saleCount, 0),
        totalRevenue: formatted.reduce((s, r) => s + r.totalRevenue, 0),
        totalDiscount: formatted.reduce((s, r) => s + r.totalDiscount, 0),
        totalDebt: formatted.reduce((s, r) => s + r.totalDebt, 0),
      },
    });
  })
  // Stock valuation report (Admin only)
  .get("/stocks", requireAdmin, async (c) => {
    const db = c.get("db");
    const lowStock = c.req.query("lowStock") === "true";
    const rackCategories = alias(categories, "report_rack_categories");

    const conditions = [isNull(products.deletedAt)];
    if (lowStock) conditions.push(lte(products.stockTotal, 5));

    const rows = await db
      .select({
        id: products.id,
        code: products.code,
        name: products.name,
        categoryName: categories.name,
        rackName: rackCategories.name,
        supplierName: suppliers.name,
        unit: products.unit,
        purchasePrice: products.purchasePrice,
        salePrice1: products.salePrice1,
        stockTotal: products.stockTotal,
        stockIn: products.stockIn,
        stockOut: products.stockOut,
      })
      .from(products)
      .innerJoin(categories, eq(products.categoryId, categories.id))
      .leftJoin(rackCategories, eq(products.rackId, rackCategories.id))
      .leftJoin(suppliers, eq(products.supplierId, suppliers.id))
      .where(and(...conditions))
      .orderBy(asc(products.name))
      .limit(3000);

    let totalUnits = 0;
    let totalAssetValue = 0;
    for (const r of rows) {
      totalUnits += r.stockTotal;
      totalAssetValue += r.stockTotal * r.purchasePrice;
    }

    return c.json({
      rows,
      summary: {
        totalSkus: rows.length,
        totalUnits,
        totalAssetValue,
      },
    });
  })
  // Purchase report (Admin only)
  .get("/purchases", requireAdmin, async (c) => {
    const db = c.get("db");
    const { fromDate, toDate } = parseDateBounds(c.req.query("from"), c.req.query("to"));

    const conditions = [isNull(purchases.deletedAt)];
    if (fromDate) conditions.push(gte(purchases.createdAt, fromDate));
    if (toDate) conditions.push(lte(purchases.createdAt, toDate));

    const rows = await db
      .select({
        id: purchases.id,
        invoice: purchases.invoice,
        createdAt: purchases.createdAt,
        supplierName: suppliers.name,
        regionName: regions.name,
        userName: users.fullName,
        totalAmount: purchases.totalAmount,
        description: purchases.description,
      })
      .from(purchases)
      .innerJoin(suppliers, eq(purchases.supplierId, suppliers.id))
      .leftJoin(regions, eq(purchases.regionId, regions.id))
      .innerJoin(users, eq(purchases.userId, users.id))
      .where(and(...conditions))
      .orderBy(desc(purchases.createdAt), desc(purchases.id))
      .limit(2000);

    return c.json({
      rows,
      summary: {
        totalInvoices: rows.length,
        totalAmount: rows.reduce((s, r) => s + r.totalAmount, 0),
      },
    });
  })
  // Stock taken report (Admin only)
  .get("/stock-takens", requireAdmin, async (c) => {
    const db = c.get("db");
    const { fromDate, toDate } = parseDateBounds(c.req.query("from"), c.req.query("to"));

    const conditions = [];
    if (fromDate) conditions.push(gte(stockTakens.createdAt, fromDate));
    if (toDate) conditions.push(lte(stockTakens.createdAt, toDate));

    const rows = await db
      .select({
        id: stockTakens.id,
        createdAt: stockTakens.createdAt,
        productCode: stockTakens.productCodeSnapshot,
        productName: stockTakens.productNameSnapshot,
        categoryName: categories.name,
        userName: users.fullName,
        unitPrice: stockTakens.unitPriceSnapshot,
        quantity: stockTakens.quantity,
        description: stockTakens.description,
      })
      .from(stockTakens)
      .innerJoin(categories, eq(stockTakens.categoryId, categories.id))
      .innerJoin(users, eq(stockTakens.userId, users.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(stockTakens.createdAt), desc(stockTakens.id))
      .limit(2000);

    return c.json({
      rows,
      summary: {
        totalCount: rows.length,
        totalQuantity: rows.reduce((s, r) => s + r.quantity, 0),
        totalValue: rows.reduce((s, r) => s + r.unitPrice * r.quantity, 0),
      },
    });
  });

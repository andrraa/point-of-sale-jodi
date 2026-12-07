import { zValidator } from "@hono/zod-validator";
import { paginationQuerySchema, productSchema } from "@pos/shared";
import { and, asc, eq, ilike, isNull, lte, ne, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { Hono } from "hono";
import { z } from "zod";
import { categories, products, stockLogs, suppliers } from "../db/schema.js";
import { isUniqueViolation, parsePositiveId } from "../lib/db-errors.js";
import { requireAdmin, requireAuth } from "../middleware/auth.js";
import type { AppEnv } from "../types.js";

const productQuerySchema = paginationQuerySchema.extend({
  categoryId: z.coerce.number().int().positive().optional(),
  rackId: z.coerce.number().int().positive().optional(),
  supplierId: z.coerce.number().int().positive().optional(),
  lowStock: z.enum(["true", "false"]).optional(),
});

export const productsRoutes = new Hono<AppEnv>()
  .use("*", requireAuth, requireAdmin)
  .get("/", zValidator("query", productQuerySchema), async (c) => {
    const db = c.get("db");
    const { page, pageSize, search, categoryId, rackId, supplierId, lowStock } = c.req.valid("query");

    const conditions = [isNull(products.deletedAt)];
    if (search) {
      const pattern = `%${search}%`;
      conditions.push(or(ilike(products.code, pattern), ilike(products.name, pattern))!);
    }
    if (categoryId) conditions.push(eq(products.categoryId, categoryId));
    if (rackId) conditions.push(eq(products.rackId, rackId));
    if (supplierId) conditions.push(eq(products.supplierId, supplierId));
    if (lowStock === "true") conditions.push(lte(products.stockTotal, 5));

    const where = and(...conditions);

    const [summary] = await db
      .select({
        totalSkus: sql<number>`count(*)::int`,
        totalUnits: sql<number>`coalesce(sum(${products.stockTotal}), 0)::int`,
        totalStockValue: sql<number>`coalesce(sum(${products.stockTotal}::bigint * ${products.purchasePrice}), 0)::bigint`,
        lowStockCount: sql<number>`count(*) filter (where ${products.stockTotal} <= 5)::int`,
      })
      .from(products)
      .where(where);

    const rackCategories = alias(categories, "rack_categories");

    const items = await db
      .select({
        id: products.id,
        code: products.code,
        name: products.name,
        categoryId: products.categoryId,
        categoryName: categories.name,
        rackId: products.rackId,
        rackName: rackCategories.name,
        supplierId: products.supplierId,
        supplierName: suppliers.name,
        unit: products.unit,
        purchasePrice: products.purchasePrice,
        salePrice1: products.salePrice1,
        salePrice2: products.salePrice2,
        salePrice3: products.salePrice3,
        stockTotal: products.stockTotal,
        stockIn: products.stockIn,
        stockOut: products.stockOut,
      })
      .from(products)
      .innerJoin(categories, eq(products.categoryId, categories.id))
      .leftJoin(rackCategories, eq(products.rackId, rackCategories.id))
      .leftJoin(suppliers, eq(products.supplierId, suppliers.id))
      .where(where)
      .orderBy(asc(products.name))
      .limit(pageSize)
      .offset((page - 1) * pageSize);

    return c.json({
      items,
      total: summary?.totalSkus ?? 0,
      page,
      pageSize,
      summary: {
        totalSkus: summary?.totalSkus ?? 0,
        totalUnits: summary?.totalUnits ?? 0,
        totalStockValue: Number(summary?.totalStockValue ?? 0),
        lowStockCount: summary?.lowStockCount ?? 0,
      },
    });
  })
  .post("/", zValidator("json", productSchema), async (c) => {
    const input = c.req.valid("json");
    const db = c.get("db");
    const user = c.get("user")!;
    const initialStock = input.stockTotal ?? 0;

    try {
      const created = await db.transaction(async (tx) => {
        const [product] = await tx
          .insert(products)
          .values({
            code: input.code,
            name: input.name,
            categoryId: input.categoryId,
            rackId: input.rackId ?? null,
            supplierId: input.supplierId ?? null,
            unit: input.unit,
            purchasePrice: input.purchasePrice,
            salePrice1: input.salePrice1,
            salePrice2: input.salePrice2,
            salePrice3: input.salePrice3,
            stockTotal: initialStock,
            stockIn: initialStock > 0 ? initialStock : 0,
            stockOut: initialStock < 0 ? Math.abs(initialStock) : 0,
          })
          .returning();

        if (product && initialStock !== 0) {
          await tx.insert(stockLogs).values({
            productId: product.id,
            userId: user.id,
            quantity: Math.abs(initialStock),
            direction: initialStock > 0 ? "in" : "out",
            referenceType: "manual_adjustment",
            referenceId: product.id,
            description: "Stok awal barang baru",
          });
        }

        return product;
      });

      return c.json({ item: created }, 201);
    } catch (err) {
      if (isUniqueViolation(err)) {
        return c.json({ error: "Kode / barcode barang sudah digunakan." }, 409);
      }
      throw err;
    }
  })
  .patch("/:id", zValidator("json", productSchema), async (c) => {
    const id = parsePositiveId(c.req.param("id"));
    if (!id) return c.json({ error: "ID tidak valid." }, 400);

    const input = c.req.valid("json");
    const db = c.get("db");
    const user = c.get("user")!;

    try {
      const updated = await db.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(products)
          .where(and(eq(products.id, id), isNull(products.deletedAt)))
          .for("update")
          .limit(1);

        if (!existing) return null;

        const nextStock = input.stockTotal !== undefined ? input.stockTotal : existing.stockTotal;
        const delta = nextStock - existing.stockTotal;

        const [saved] = await tx
          .update(products)
          .set({
            code: input.code,
            name: input.name,
            categoryId: input.categoryId,
            rackId: input.rackId ?? null,
            supplierId: input.supplierId ?? null,
            unit: input.unit,
            purchasePrice: input.purchasePrice,
            salePrice1: input.salePrice1,
            salePrice2: input.salePrice2,
            salePrice3: input.salePrice3,
            stockTotal: nextStock,
            stockIn: delta > 0 ? existing.stockIn + delta : existing.stockIn,
            stockOut: delta < 0 ? existing.stockOut + Math.abs(delta) : existing.stockOut,
            updatedAt: new Date(),
          })
          .where(eq(products.id, id))
          .returning();

        if (delta !== 0) {
          await tx.insert(stockLogs).values({
            productId: id,
            userId: user.id,
            quantity: Math.abs(delta),
            direction: delta > 0 ? "in" : "out",
            referenceType: "manual_adjustment",
            referenceId: id,
            description: `Penyesuaian manual stok (${existing.stockTotal} -> ${nextStock})`,
          });
        }

        return saved;
      });

      if (!updated) return c.json({ error: "Barang tidak ditemukan." }, 404);
      return c.json({ item: updated });
    } catch (err) {
      if (isUniqueViolation(err)) {
        return c.json({ error: "Kode / barcode barang sudah digunakan." }, 409);
      }
      throw err;
    }
  })
  .delete("/:id", async (c) => {
    const id = parsePositiveId(c.req.param("id"));
    if (!id) return c.json({ error: "ID tidak valid." }, 400);

    const [deleted] = await c
      .get("db")
      .update(products)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(products.id, id), isNull(products.deletedAt)))
      .returning({ id: products.id });

    if (!deleted) return c.json({ error: "Barang tidak ditemukan." }, 404);
    return c.json({ ok: true });
  })
  .post("/:id/reset-stock", async (c) => {
    const id = parsePositiveId(c.req.param("id"));
    if (!id) return c.json({ error: "ID tidak valid." }, 400);

    const db = c.get("db");
    const user = c.get("user")!;

    const result = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(products)
        .where(and(eq(products.id, id), isNull(products.deletedAt)))
        .for("update")
        .limit(1);

      if (!existing) return null;

      await tx
        .update(products)
        .set({ stockTotal: 0, stockIn: 0, stockOut: 0, updatedAt: new Date() })
        .where(eq(products.id, id));

      if (existing.stockTotal !== 0) {
        await tx.insert(stockLogs).values({
          productId: id,
          userId: user.id,
          quantity: Math.abs(existing.stockTotal),
          direction: existing.stockTotal > 0 ? "out" : "in",
          referenceType: "stock_reset",
          referenceId: id,
          description: `Reset stok barang (sebelumnya ${existing.stockTotal})`,
        });
      }

      return { ok: true };
    });

    if (!result) return c.json({ error: "Barang tidak ditemukan." }, 404);
    return c.json(result);
  })
  .post("/reset-all-stock", async (c) => {
    const db = c.get("db");
    const user = c.get("user")!;

    const count = await db.transaction(async (tx) => {
      const nonZero = await tx
        .select({ id: products.id, stockTotal: products.stockTotal })
        .from(products)
        .where(and(isNull(products.deletedAt), ne(products.stockTotal, 0)))
        .for("update");

      await tx
        .update(products)
        .set({ stockTotal: 0, stockIn: 0, stockOut: 0, updatedAt: new Date() })
        .where(isNull(products.deletedAt));

      if (nonZero.length > 0) {
        await tx.insert(stockLogs).values(
          nonZero.map((p) => ({
            productId: p.id,
            userId: user.id,
            quantity: Math.abs(p.stockTotal),
            direction: (p.stockTotal > 0 ? "out" : "in") as "in" | "out",
            referenceType: "stock_reset" as const,
            referenceId: p.id,
            description: `Reset stok massal (sebelumnya ${p.stockTotal})`,
          })),
        );
      }

      return nonZero.length;
    });

    return c.json({ ok: true, resetCount: count });
  });

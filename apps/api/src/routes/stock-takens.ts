import { zValidator } from "@hono/zod-validator";
import { paginationQuerySchema, stockTakenSchema } from "@pos/shared";
import { and, desc, eq, gte, ilike, isNull, lte, or, sql } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { categories, products, stockLogs, stockTakens, users } from "../db/schema.js";
import { parsePositiveId } from "../lib/db-errors.js";
import { requireAdmin, requireAuth } from "../middleware/auth.js";
import type { AppEnv } from "../types.js";

const stockTakenQuerySchema = paginationQuerySchema.extend({
  from: z.string().optional(),
  to: z.string().optional(),
});

export const stockTakensRoutes = new Hono<AppEnv>()
  .use("*", requireAuth, requireAdmin)
  .get("/", zValidator("query", stockTakenQuerySchema), async (c) => {
    const db = c.get("db");
    const { page, pageSize, search, from, to } = c.req.valid("query");

    const conditions = [];
    if (from) conditions.push(gte(stockTakens.createdAt, new Date(`${from}T00:00:00+07:00`)));
    if (to) conditions.push(lte(stockTakens.createdAt, new Date(`${to}T23:59:59.999+07:00`)));
    if (search) {
      const pattern = `%${search}%`;
      conditions.push(
        or(
          ilike(stockTakens.productCodeSnapshot, pattern),
          ilike(stockTakens.productNameSnapshot, pattern),
          ilike(stockTakens.description, pattern),
        )!,
      );
    }

    const where = conditions.length > 0 ? and(...conditions) : undefined;

    const [summary] = await db
      .select({
        total: sql<number>`count(*)::int`,
        totalQuantity: sql<number>`coalesce(sum(${stockTakens.quantity}), 0)::int`,
        totalValue: sql<number>`coalesce(sum(${stockTakens.quantity}::bigint * ${stockTakens.unitPriceSnapshot}), 0)::bigint`,
      })
      .from(stockTakens)
      .where(where);

    const items = await db
      .select({
        id: stockTakens.id,
        productId: stockTakens.productId,
        productCode: stockTakens.productCodeSnapshot,
        productName: stockTakens.productNameSnapshot,
        categoryName: categories.name,
        userName: users.fullName,
        unitPrice: stockTakens.unitPriceSnapshot,
        quantity: stockTakens.quantity,
        description: stockTakens.description,
        createdAt: stockTakens.createdAt,
      })
      .from(stockTakens)
      .innerJoin(categories, eq(stockTakens.categoryId, categories.id))
      .innerJoin(users, eq(stockTakens.userId, users.id))
      .where(where)
      .orderBy(desc(stockTakens.createdAt), desc(stockTakens.id))
      .limit(pageSize)
      .offset((page - 1) * pageSize);

    return c.json({
      items,
      total: summary?.total ?? 0,
      page,
      pageSize,
      summary: {
        totalQuantity: summary?.totalQuantity ?? 0,
        totalValue: Number(summary?.totalValue ?? 0),
      },
    });
  })
  .post("/", zValidator("json", stockTakenSchema), async (c) => {
    const input = c.req.valid("json");
    const db = c.get("db");
    const user = c.get("user")!;

    const outcome = await db.transaction(async (tx) => {
      const [product] = await tx
        .select()
        .from(products)
        .where(and(eq(products.id, input.productId), isNull(products.deletedAt)))
        .for("update")
        .limit(1);

      if (!product) {
        return { error: "Barang tidak ditemukan.", status: 404 as const };
      }

      if (product.stockTotal < input.quantity) {
        return {
          error: `Stok ${product.name} tidak mencukupi (tersedia ${product.stockTotal}).`,
          status: 400 as const,
        };
      }

      await tx
        .update(products)
        .set({
          stockTotal: product.stockTotal - input.quantity,
          stockOut: product.stockOut + input.quantity,
          updatedAt: new Date(),
        })
        .where(eq(products.id, product.id));

      const [created] = await tx
        .insert(stockTakens)
        .values({
          productId: product.id,
          userId: user.id,
          categoryId: product.categoryId,
          productCodeSnapshot: product.code,
          productNameSnapshot: product.name,
          unitPriceSnapshot: product.purchasePrice,
          quantity: input.quantity,
          description: input.description,
        })
        .returning();

      await tx.insert(stockLogs).values({
        productId: product.id,
        userId: user.id,
        quantity: input.quantity,
        direction: "out",
        referenceType: "stock_taken",
        referenceId: created?.id ?? null,
        description: input.description || "Pengambilan stok internal",
      });

      return { item: created, status: 201 as const };
    });

    if ("error" in outcome) {
      return c.json({ error: outcome.error }, outcome.status);
    }
    return c.json({ item: outcome.item }, 201);
  })
  .delete("/:id", async (c) => {
    const id = parsePositiveId(c.req.param("id"));
    if (!id) return c.json({ error: "ID tidak valid." }, 400);

    const db = c.get("db");
    const user = c.get("user")!;

    const deleted = await db.transaction(async (tx) => {
      const [record] = await tx
        .select()
        .from(stockTakens)
        .where(eq(stockTakens.id, id))
        .limit(1);

      if (!record) return null;

      const [product] = await tx
        .select()
        .from(products)
        .where(eq(products.id, record.productId))
        .for("update")
        .limit(1);

      if (product) {
        await tx
          .update(products)
          .set({
            stockTotal: product.stockTotal + record.quantity,
            stockOut: Math.max(0, product.stockOut - record.quantity),
            updatedAt: new Date(),
          })
          .where(eq(products.id, product.id));

        await tx.insert(stockLogs).values({
          productId: product.id,
          userId: user.id,
          quantity: record.quantity,
          direction: "in",
          referenceType: "manual_adjustment",
          referenceId: record.id,
          description: "Pembatalan pengambilan stok internal",
        });
      }

      await tx.delete(stockTakens).where(eq(stockTakens.id, id));
      return { ok: true };
    });

    if (!deleted) return c.json({ error: "Data pengambilan stok tidak ditemukan." }, 404);
    return c.json(deleted);
  });

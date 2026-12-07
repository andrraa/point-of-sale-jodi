import { zValidator } from "@hono/zod-validator";
import {
  createPurchaseSchema,
  paginationQuerySchema,
  updatePurchaseItemSchema,
} from "@pos/shared";
import { and, asc, desc, eq, gte, ilike, inArray, isNull, lte, or, sql } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import {
  categories,
  products,
  purchaseItems,
  purchases,
  regions,
  stockLogs,
  suppliers,
  users,
} from "../db/schema.js";
import { isUniqueViolation, parsePositiveId } from "../lib/db-errors.js";
import { requireAdmin, requireAuth } from "../middleware/auth.js";
import type { AppEnv } from "../types.js";

const purchaseQuerySchema = paginationQuerySchema.extend({
  from: z.string().optional(),
  to: z.string().optional(),
});

export const purchasesRoutes = new Hono<AppEnv>()
  .use("*", requireAuth, requireAdmin)
  .get("/", zValidator("query", purchaseQuerySchema), async (c) => {
    const db = c.get("db");
    const { page, pageSize, search, from, to } = c.req.valid("query");

    const conditions = [isNull(purchases.deletedAt)];
    if (from) conditions.push(gte(purchases.createdAt, new Date(`${from}T00:00:00+07:00`)));
    if (to) conditions.push(lte(purchases.createdAt, new Date(`${to}T23:59:59.999+07:00`)));
    if (search) {
      const pattern = `%${search}%`;
      conditions.push(
        or(
          ilike(purchases.invoice, pattern),
          ilike(suppliers.name, pattern),
          ilike(purchases.description, pattern),
        )!,
      );
    }

    const where = and(...conditions);

    const [summary] = await db
      .select({
        totalCount: sql<number>`count(*)::int`,
        totalAmount: sql<number>`coalesce(sum(${purchases.totalAmount}), 0)::bigint`,
      })
      .from(purchases)
      .innerJoin(suppliers, eq(purchases.supplierId, suppliers.id))
      .where(where);

    const items = await db
      .select({
        id: purchases.id,
        invoice: purchases.invoice,
        supplierId: purchases.supplierId,
        supplierName: suppliers.name,
        regionName: regions.name,
        userName: users.fullName,
        totalAmount: purchases.totalAmount,
        description: purchases.description,
        createdAt: purchases.createdAt,
      })
      .from(purchases)
      .innerJoin(suppliers, eq(purchases.supplierId, suppliers.id))
      .leftJoin(regions, eq(purchases.regionId, regions.id))
      .innerJoin(users, eq(purchases.userId, users.id))
      .where(where)
      .orderBy(desc(purchases.createdAt), desc(purchases.id))
      .limit(pageSize)
      .offset((page - 1) * pageSize);

    return c.json({
      items,
      total: summary?.totalCount ?? 0,
      page,
      pageSize,
      summary: {
        totalCount: summary?.totalCount ?? 0,
        totalAmount: Number(summary?.totalAmount ?? 0),
      },
    });
  })
  .get("/:id", async (c) => {
    const id = parsePositiveId(c.req.param("id"));
    if (!id) return c.json({ error: "ID tidak valid." }, 400);

    const db = c.get("db");
    const [purchase] = await db
      .select({
        id: purchases.id,
        invoice: purchases.invoice,
        supplierId: purchases.supplierId,
        supplierName: suppliers.name,
        regionId: purchases.regionId,
        regionName: regions.name,
        userName: users.fullName,
        totalAmount: purchases.totalAmount,
        description: purchases.description,
        createdAt: purchases.createdAt,
      })
      .from(purchases)
      .innerJoin(suppliers, eq(purchases.supplierId, suppliers.id))
      .leftJoin(regions, eq(purchases.regionId, regions.id))
      .innerJoin(users, eq(purchases.userId, users.id))
      .where(and(eq(purchases.id, id), isNull(purchases.deletedAt)))
      .limit(1);

    if (!purchase) return c.json({ error: "Pembelian tidak ditemukan." }, 404);

    const items = await db
      .select()
      .from(purchaseItems)
      .where(eq(purchaseItems.purchaseId, id))
      .orderBy(asc(purchaseItems.id));

    return c.json({ item: purchase, items });
  })
  .post("/", zValidator("json", createPurchaseSchema), async (c) => {
    const input = c.req.valid("json");
    const db = c.get("db");
    const user = c.get("user")!;

    // Aggregate duplicate product lines cleanly before locking
    const mergedMap = new Map<number, { productId: number; quantity: number; costPrice: number }>();
    for (const item of input.items) {
      const prev = mergedMap.get(item.productId);
      if (prev) {
        prev.quantity += item.quantity;
        prev.costPrice = item.costPrice;
      } else {
        mergedMap.set(item.productId, { ...item });
      }
    }
    const orderedIds = Array.from(mergedMap.keys()).sort((a, b) => a - b);

    try {
      const outcome = await db.transaction(async (tx) => {
        const lockedProducts = await tx
          .select({
            id: products.id,
            code: products.code,
            name: products.name,
            salePrice1: products.salePrice1,
            stockTotal: products.stockTotal,
            stockIn: products.stockIn,
            categoryName: categories.name,
          })
          .from(products)
          .innerJoin(categories, eq(products.categoryId, categories.id))
          .where(and(inArray(products.id, orderedIds), isNull(products.deletedAt)))
          .orderBy(asc(products.id))
          .for("update");

        if (lockedProducts.length !== orderedIds.length) {
          return { error: "Sebagian barang tidak ditemukan atau sudah dihapus.", status: 400 as const };
        }

        const productMap = new Map(lockedProducts.map((p) => [p.id, p]));
        let totalAmount = 0;

        const lineRows = orderedIds.map((productId) => {
          const prod = productMap.get(productId)!;
          const entry = mergedMap.get(productId)!;
          const lineTotal = entry.costPrice * entry.quantity;
          totalAmount += lineTotal;
          return {
            product: prod,
            entry,
            lineTotal,
          };
        });

        const [createdPurchase] = await tx
          .insert(purchases)
          .values({
            invoice: input.invoice,
            supplierId: input.supplierId,
            regionId: input.regionId ?? null,
            userId: user.id,
            totalAmount,
            description: input.description,
          })
          .returning();

        const purchaseId = createdPurchase!.id;

        await tx.insert(purchaseItems).values(
          lineRows.map(({ product, entry, lineTotal }) => ({
            purchaseId,
            productId: product.id,
            productCodeSnapshot: product.code,
            productNameSnapshot: product.name,
            categoryNameSnapshot: product.categoryName,
            costPrice: entry.costPrice,
            salePriceSnapshot: product.salePrice1,
            quantity: entry.quantity,
            lineTotal,
          })),
        );

        for (const { product, entry } of lineRows) {
          await tx
            .update(products)
            .set({
              purchasePrice: entry.costPrice,
              stockTotal: product.stockTotal + entry.quantity,
              stockIn: product.stockIn + entry.quantity,
              updatedAt: new Date(),
            })
            .where(eq(products.id, product.id));
        }

        await tx.insert(stockLogs).values(
          lineRows.map(({ product, entry }) => ({
            productId: product.id,
            userId: user.id,
            quantity: entry.quantity,
            direction: "in" as const,
            referenceType: "purchase" as const,
            referenceId: purchaseId,
            description: `Pembelian faktur ${input.invoice}`,
          })),
        );

        return { item: createdPurchase, status: 201 as const };
      });

      if ("error" in outcome) {
        return c.json({ error: outcome.error }, outcome.status);
      }
      return c.json({ item: outcome.item }, 201);
    } catch (err) {
      if (isUniqueViolation(err)) {
        return c.json({ error: "Nomor faktur pembelian sudah digunakan." }, 409);
      }
      throw err;
    }
  })
  .patch("/:id/items/:itemId", zValidator("json", updatePurchaseItemSchema), async (c) => {
    const purchaseId = parsePositiveId(c.req.param("id"));
    const itemId = parsePositiveId(c.req.param("itemId"));
    if (!purchaseId || !itemId) return c.json({ error: "ID tidak valid." }, 400);

    const input = c.req.valid("json");
    const db = c.get("db");
    const user = c.get("user")!;

    const outcome = await db.transaction(async (tx) => {
      const [purchase] = await tx
        .select()
        .from(purchases)
        .where(and(eq(purchases.id, purchaseId), isNull(purchases.deletedAt)))
        .limit(1);

      if (!purchase) return { error: "Pembelian tidak ditemukan.", status: 404 as const };

      const [line] = await tx
        .select()
        .from(purchaseItems)
        .where(and(eq(purchaseItems.id, itemId), eq(purchaseItems.purchaseId, purchaseId)))
        .limit(1);

      if (!line) return { error: "Item pembelian tidak ditemukan.", status: 404 as const };

      const [product] = await tx
        .select()
        .from(products)
        .where(eq(products.id, line.productId))
        .for("update")
        .limit(1);

      const qtyDelta = input.quantity - line.quantity;
      const nextLineTotal = input.costPrice * input.quantity;

      await tx
        .update(purchaseItems)
        .set({
          quantity: input.quantity,
          costPrice: input.costPrice,
          lineTotal: nextLineTotal,
        })
        .where(eq(purchaseItems.id, itemId));

      if (product && qtyDelta !== 0) {
        await tx
          .update(products)
          .set({
            stockTotal: product.stockTotal + qtyDelta,
            stockIn: Math.max(0, product.stockIn + qtyDelta),
            purchasePrice: input.costPrice,
            updatedAt: new Date(),
          })
          .where(eq(products.id, product.id));

        await tx.insert(stockLogs).values({
          productId: product.id,
          userId: user.id,
          quantity: Math.abs(qtyDelta),
          direction: qtyDelta > 0 ? "in" : "out",
          referenceType: "purchase_edit",
          referenceId: purchaseId,
          description: `Ubah qty faktur ${purchase.invoice} (${line.quantity} -> ${input.quantity})`,
        });
      }

      const [sumRow] = await tx
        .select({ total: sql<number>`coalesce(sum(${purchaseItems.lineTotal}), 0)::bigint` })
        .from(purchaseItems)
        .where(eq(purchaseItems.purchaseId, purchaseId));

      await tx
        .update(purchases)
        .set({ totalAmount: Number(sumRow?.total ?? 0), updatedAt: new Date() })
        .where(eq(purchases.id, purchaseId));

      return { ok: true, status: 200 as const };
    });

    if ("error" in outcome) {
      return c.json({ error: outcome.error }, outcome.status);
    }
    return c.json({ ok: true });
  })
  .delete("/:id/items/:itemId", async (c) => {
    const purchaseId = parsePositiveId(c.req.param("id"));
    const itemId = parsePositiveId(c.req.param("itemId"));
    if (!purchaseId || !itemId) return c.json({ error: "ID tidak valid." }, 400);

    const db = c.get("db");
    const user = c.get("user")!;

    const outcome = await db.transaction(async (tx) => {
      const [purchase] = await tx
        .select()
        .from(purchases)
        .where(and(eq(purchases.id, purchaseId), isNull(purchases.deletedAt)))
        .limit(1);

      if (!purchase) return { error: "Pembelian tidak ditemukan.", status: 404 as const };

      const [line] = await tx
        .select()
        .from(purchaseItems)
        .where(and(eq(purchaseItems.id, itemId), eq(purchaseItems.purchaseId, purchaseId)))
        .limit(1);

      if (!line) return { error: "Item pembelian tidak ditemukan.", status: 404 as const };

      const [product] = await tx
        .select()
        .from(products)
        .where(eq(products.id, line.productId))
        .for("update")
        .limit(1);

      if (product) {
        await tx
          .update(products)
          .set({
            stockTotal: product.stockTotal - line.quantity,
            stockIn: Math.max(0, product.stockIn - line.quantity),
            updatedAt: new Date(),
          })
          .where(eq(products.id, product.id));

        await tx.insert(stockLogs).values({
          productId: product.id,
          userId: user.id,
          quantity: line.quantity,
          direction: "out",
          referenceType: "purchase_edit",
          referenceId: purchaseId,
          description: `Hapus item dari faktur ${purchase.invoice}`,
        });
      }

      await tx.delete(purchaseItems).where(eq(purchaseItems.id, itemId));

      const [remaining] = await tx
        .select({
          count: sql<number>`count(*)::int`,
          total: sql<number>`coalesce(sum(${purchaseItems.lineTotal}), 0)::bigint`,
        })
        .from(purchaseItems)
        .where(eq(purchaseItems.purchaseId, purchaseId));

      if ((remaining?.count ?? 0) === 0) {
        await tx
          .update(purchases)
          .set({ totalAmount: 0, deletedAt: new Date(), updatedAt: new Date() })
          .where(eq(purchases.id, purchaseId));
      } else {
        await tx
          .update(purchases)
          .set({ totalAmount: Number(remaining?.total ?? 0), updatedAt: new Date() })
          .where(eq(purchases.id, purchaseId));
      }

      return { ok: true, status: 200 as const };
    });

    if ("error" in outcome) {
      return c.json({ error: outcome.error }, outcome.status);
    }
    return c.json({ ok: true });
  })
  .delete("/:id", async (c) => {
    const id = parsePositiveId(c.req.param("id"));
    if (!id) return c.json({ error: "ID tidak valid." }, 400);

    const db = c.get("db");
    const user = c.get("user")!;

    const outcome = await db.transaction(async (tx) => {
      const [purchase] = await tx
        .select()
        .from(purchases)
        .where(and(eq(purchases.id, id), isNull(purchases.deletedAt)))
        .limit(1);

      if (!purchase) return { error: "Pembelian tidak ditemukan.", status: 404 as const };

      const lines = await tx
        .select()
        .from(purchaseItems)
        .where(eq(purchaseItems.purchaseId, id))
        .orderBy(asc(purchaseItems.productId));

      const productIds = Array.from(new Set(lines.map((l) => l.productId))).sort((a, b) => a - b);
      if (productIds.length > 0) {
        const lockedProducts = await tx
          .select()
          .from(products)
          .where(inArray(products.id, productIds))
          .orderBy(asc(products.id))
          .for("update");

        const productMap = new Map(lockedProducts.map((p) => [p.id, p]));

        for (const line of lines) {
          const prod = productMap.get(line.productId);
          if (!prod) continue;
          prod.stockTotal -= line.quantity;
          prod.stockIn = Math.max(0, prod.stockIn - line.quantity);
          await tx
            .update(products)
            .set({
              stockTotal: prod.stockTotal,
              stockIn: prod.stockIn,
              updatedAt: new Date(),
            })
            .where(eq(products.id, prod.id));

          await tx.insert(stockLogs).values({
            productId: prod.id,
            userId: user.id,
            quantity: line.quantity,
            direction: "out",
            referenceType: "purchase_cancel",
            referenceId: id,
            description: `Pembatalan faktur pembelian ${purchase.invoice}`,
          });
        }
      }

      await tx
        .update(purchases)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(eq(purchases.id, id));

      return { ok: true, status: 200 as const };
    });

    if ("error" in outcome) {
      return c.json({ error: outcome.error }, outcome.status);
    }
    return c.json({ ok: true });
  });

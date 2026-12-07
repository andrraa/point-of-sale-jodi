import { zValidator } from "@hono/zod-validator";
import { calculateLineTotal, paginationQuerySchema, SALE_STATUSES } from "@pos/shared";
import { and, asc, desc, eq, gte, ilike, inArray, lte, or, sql } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import {
  customerCredits,
  customers,
  products,
  saleItems,
  sales,
  stockLogs,
  storeSettings,
  users,
} from "../db/schema.js";
import { parsePositiveId } from "../lib/db-errors.js";
import { requireAdmin, requireAuth } from "../middleware/auth.js";
import type { AppEnv } from "../types.js";

const salesQuerySchema = paginationQuerySchema.extend({
  from: z.string().optional(),
  to: z.string().optional(),
  status: z.enum(SALE_STATUSES).optional(),
});

const updateSaleItemSchema = z.object({
  quantity: z.coerce.number().int().positive("Qty minimal 1"),
  discountPercent: z.coerce.number().min(0).max(100).optional(),
});

export const salesRoutes = new Hono<AppEnv>()
  .use("*", requireAuth)
  // Both Admin and Cashier can fetch receipts (fixes legacy 403 bug)
  .get("/:id/receipt", async (c) => {
    const id = parsePositiveId(c.req.param("id"));
    if (!id) return c.json({ error: "ID tidak valid." }, 400);

    const db = c.get("db");
    const [sale] = await db
      .select({
        id: sales.id,
        invoice: sales.invoice,
        customerId: sales.customerId,
        customerName: customers.name,
        cashierId: sales.cashierId,
        cashierName: users.fullName,
        paymentType: sales.paymentType,
        subtotal: sales.subtotal,
        discountTotal: sales.discountTotal,
        totalPrice: sales.totalPrice,
        totalPayment: sales.totalPayment,
        totalDebt: sales.totalDebt,
        totalChange: sales.totalChange,
        priorDebtPaid: sales.priorDebtPaid,
        status: sales.status,
        createdAt: sales.createdAt,
      })
      .from(sales)
      .innerJoin(customers, eq(sales.customerId, customers.id))
      .innerJoin(users, eq(sales.cashierId, users.id))
      .where(eq(sales.id, id))
      .limit(1);

    if (!sale) return c.json({ error: "Transaksi tidak ditemukan." }, 404);

    const [store] = await db.select().from(storeSettings).where(eq(storeSettings.id, 1)).limit(1);
    const items = await db
      .select()
      .from(saleItems)
      .where(eq(saleItems.saleId, id))
      .orderBy(asc(saleItems.id));

    return c.json({
      receipt: {
        store: store ?? {
          name: "Toko POS",
          address: "",
          phone: "",
          receiptPaperWidth: "58mm",
          receiptFooter: "Terima kasih atas kunjungan Anda",
        },
        sale,
        items,
      },
    });
  })
  .get("/", requireAdmin, zValidator("query", salesQuerySchema), async (c) => {
    const db = c.get("db");
    const { page, pageSize, search, from, to, status } = c.req.valid("query");

    const conditions = [];
    if (status) conditions.push(eq(sales.status, status));
    if (from) conditions.push(gte(sales.createdAt, new Date(`${from}T00:00:00+07:00`)));
    if (to) conditions.push(lte(sales.createdAt, new Date(`${to}T23:59:59.999+07:00`)));
    if (search) {
      const pattern = `%${search}%`;
      conditions.push(or(ilike(sales.invoice, pattern), ilike(customers.name, pattern))!);
    }

    const where = conditions.length > 0 ? and(...conditions) : undefined;

    const [summary] = await db
      .select({
        totalCount: sql<number>`count(*)::int`,
        totalRevenue: sql<number>`coalesce(sum(case when ${sales.status} <> 'cancelled' then ${sales.totalPrice} else 0 end), 0)::bigint`,
        totalDebt: sql<number>`coalesce(sum(case when ${sales.status} = 'credit' then ${sales.totalDebt} else 0 end), 0)::bigint`,
      })
      .from(sales)
      .innerJoin(customers, eq(sales.customerId, customers.id))
      .where(where);

    const items = await db
      .select({
        id: sales.id,
        invoice: sales.invoice,
        customerName: customers.name,
        cashierName: users.fullName,
        paymentType: sales.paymentType,
        totalPrice: sales.totalPrice,
        totalPayment: sales.totalPayment,
        totalDebt: sales.totalDebt,
        status: sales.status,
        createdAt: sales.createdAt,
      })
      .from(sales)
      .innerJoin(customers, eq(sales.customerId, customers.id))
      .innerJoin(users, eq(sales.cashierId, users.id))
      .where(where)
      .orderBy(desc(sales.createdAt), desc(sales.id))
      .limit(pageSize)
      .offset((page - 1) * pageSize);

    return c.json({
      items,
      total: summary?.totalCount ?? 0,
      page,
      pageSize,
      summary: {
        totalCount: summary?.totalCount ?? 0,
        totalRevenue: Number(summary?.totalRevenue ?? 0),
        totalDebt: Number(summary?.totalDebt ?? 0),
      },
    });
  })
  .patch("/:id/items/:itemId", requireAdmin, zValidator("json", updateSaleItemSchema), async (c) => {
    const saleId = parsePositiveId(c.req.param("id"));
    const itemId = parsePositiveId(c.req.param("itemId"));
    if (!saleId || !itemId) return c.json({ error: "ID tidak valid." }, 400);

    const input = c.req.valid("json");
    const db = c.get("db");
    const user = c.get("user")!;

    const outcome = await db.transaction(async (tx) => {
      const [sale] = await tx.select().from(sales).where(eq(sales.id, saleId)).for("update").limit(1);
      if (!sale) return { error: "Transaksi tidak ditemukan.", status: 404 as const };
      if (sale.status === "cancelled") {
        return { error: "Transaksi yang sudah dibatalkan tidak dapat diubah.", status: 400 as const };
      }

      const [line] = await tx
        .select()
        .from(saleItems)
        .where(and(eq(saleItems.id, itemId), eq(saleItems.saleId, saleId)))
        .limit(1);
      if (!line) return { error: "Item penjualan tidak ditemukan.", status: 404 as const };

      const [product] = await tx
        .select()
        .from(products)
        .where(eq(products.id, line.productId))
        .for("update")
        .limit(1);

      const qtyDelta = input.quantity - line.quantity;
      const nextDiscountPercent = input.discountPercent ?? Number(line.discountPercent);

      // Recompute from pre-discount unitPrice so editing never double-applies discount
      const { discountAmount, lineTotal } = calculateLineTotal(
        line.unitPrice,
        input.quantity,
        nextDiscountPercent,
      );

      await tx
        .update(saleItems)
        .set({
          quantity: input.quantity,
          discountPercent: String(nextDiscountPercent),
          discountAmount,
          lineTotal,
        })
        .where(eq(saleItems.id, itemId));

      if (product && qtyDelta !== 0) {
        await tx
          .update(products)
          .set({
            stockTotal: product.stockTotal - qtyDelta,
            stockOut: Math.max(0, product.stockOut + qtyDelta),
            updatedAt: new Date(),
          })
          .where(eq(products.id, product.id));

        await tx.insert(stockLogs).values({
          productId: product.id,
          userId: user.id,
          quantity: Math.abs(qtyDelta),
          direction: qtyDelta > 0 ? "out" : "in",
          referenceType: "sale_edit",
          referenceId: saleId,
          description: `Ubah qty nota ${sale.invoice} (${line.quantity} -> ${input.quantity})`,
        });
      }

      await recalculateSaleAndCredit(tx, saleId, sale.totalPayment, sale.priorDebtPaid);
      return { ok: true, status: 200 as const };
    });

    if ("error" in outcome) {
      return c.json({ error: outcome.error }, outcome.status);
    }
    return c.json({ ok: true });
  })
  .delete("/:id/items/:itemId", requireAdmin, async (c) => {
    const saleId = parsePositiveId(c.req.param("id"));
    const itemId = parsePositiveId(c.req.param("itemId"));
    if (!saleId || !itemId) return c.json({ error: "ID tidak valid." }, 400);

    const db = c.get("db");
    const user = c.get("user")!;

    const outcome = await db.transaction(async (tx) => {
      const [sale] = await tx.select().from(sales).where(eq(sales.id, saleId)).for("update").limit(1);
      if (!sale) return { error: "Transaksi tidak ditemukan.", status: 404 as const };
      if (sale.status === "cancelled") {
        return { error: "Transaksi sudah dibatalkan.", status: 400 as const };
      }

      const [line] = await tx
        .select()
        .from(saleItems)
        .where(and(eq(saleItems.id, itemId), eq(saleItems.saleId, saleId)))
        .limit(1);
      if (!line) return { error: "Item penjualan tidak ditemukan.", status: 404 as const };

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
            stockTotal: product.stockTotal + line.quantity,
            stockOut: Math.max(0, product.stockOut - line.quantity),
            updatedAt: new Date(),
          })
          .where(eq(products.id, product.id));

        await tx.insert(stockLogs).values({
          productId: product.id,
          userId: user.id,
          quantity: line.quantity,
          direction: "in",
          referenceType: "sale_edit",
          referenceId: saleId,
          description: `Hapus item dari nota ${sale.invoice}`,
        });
      }

      await tx.delete(saleItems).where(eq(saleItems.id, itemId));
      await recalculateSaleAndCredit(tx, saleId, sale.totalPayment, sale.priorDebtPaid);
      return { ok: true, status: 200 as const };
    });

    if ("error" in outcome) {
      return c.json({ error: outcome.error }, outcome.status);
    }
    return c.json({ ok: true });
  })
  .post("/:id/cancel", requireAdmin, async (c) => {
    const saleId = parsePositiveId(c.req.param("id"));
    if (!saleId) return c.json({ error: "ID tidak valid." }, 400);

    const db = c.get("db");
    const user = c.get("user")!;

    const outcome = await db.transaction(async (tx) => {
      const [sale] = await tx.select().from(sales).where(eq(sales.id, saleId)).for("update").limit(1);
      if (!sale) return { error: "Transaksi tidak ditemukan.", status: 404 as const };
      if (sale.status === "cancelled") {
        return { error: "Transaksi sudah berstatus dibatalkan.", status: 400 as const };
      }

      const lines = await tx
        .select()
        .from(saleItems)
        .where(eq(saleItems.saleId, saleId))
        .orderBy(asc(saleItems.productId));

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
          prod.stockTotal += line.quantity;
          prod.stockOut = Math.max(0, prod.stockOut - line.quantity);
          await tx
            .update(products)
            .set({ stockTotal: prod.stockTotal, stockOut: prod.stockOut, updatedAt: new Date() })
            .where(eq(products.id, prod.id));

          await tx.insert(stockLogs).values({
            productId: prod.id,
            userId: user.id,
            quantity: line.quantity,
            direction: "in",
            referenceType: "sale_cancel",
            referenceId: saleId,
            description: `Pembatalan nota ${sale.invoice}`,
          });
        }
      }

      await tx.delete(customerCredits).where(eq(customerCredits.saleId, saleId));
      await tx
        .update(sales)
        .set({ status: "cancelled", totalDebt: 0, updatedAt: new Date() })
        .where(eq(sales.id, saleId));

      return { ok: true, status: 200 as const };
    });

    if ("error" in outcome) {
      return c.json({ error: outcome.error }, outcome.status);
    }
    return c.json({ ok: true });
  });

async function recalculateSaleAndCredit(
  tx: Parameters<Parameters<AppEnv["Variables"]["db"]["transaction"]>[0]>[0],
  saleId: number,
  totalPayment: number,
  priorDebtPaid: number,
) {
  const remainingLines = await tx.select().from(saleItems).where(eq(saleItems.saleId, saleId));
  const now = new Date();

  if (remainingLines.length === 0) {
    await tx.delete(customerCredits).where(eq(customerCredits.saleId, saleId));
    await tx
      .update(sales)
      .set({
        subtotal: 0,
        discountTotal: 0,
        totalPrice: 0,
        totalDebt: 0,
        totalChange: 0,
        status: "cancelled",
        updatedAt: now,
      })
      .where(eq(sales.id, saleId));
    return;
  }

  const subtotal = remainingLines.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0);
  const discountTotal = remainingLines.reduce((sum, l) => sum + l.discountAmount, 0);
  const totalPrice = remainingLines.reduce((sum, l) => sum + l.lineTotal, 0);

  const effectivePaid = Math.max(0, totalPayment - priorDebtPaid);
  const totalDebt = Math.max(0, totalPrice - effectivePaid);
  const totalChange = Math.max(0, effectivePaid - totalPrice);
  const status = totalDebt > 0 ? "credit" : "paid";

  await tx
    .update(sales)
    .set({
      subtotal,
      discountTotal,
      totalPrice,
      totalDebt,
      totalChange,
      paymentType: totalDebt > 0 ? "credit" : "cash",
      status,
      updatedAt: now,
    })
    .where(eq(sales.id, saleId));

  const [existingCredit] = await tx
    .select()
    .from(customerCredits)
    .where(eq(customerCredits.saleId, saleId))
    .limit(1);

  if (existingCredit) {
    await tx
      .update(customerCredits)
      .set({
        totalPurchase: totalPrice,
        totalPaid: Math.min(totalPrice, effectivePaid),
        remainingDebt: totalDebt,
        status: totalDebt > 0 ? "unpaid" : "paid",
        paidAt: totalDebt === 0 ? now : null,
        updatedAt: now,
      })
      .where(eq(customerCredits.id, existingCredit.id));
  }
}

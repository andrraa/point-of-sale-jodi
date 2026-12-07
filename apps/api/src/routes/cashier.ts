import { zValidator } from "@hono/zod-validator";
import { calculateLineTotal, checkoutSchema } from "@pos/shared";
import { and, asc, desc, eq, ilike, inArray, isNull, or, sql } from "drizzle-orm";
import { Hono } from "hono";
import {
  categories,
  customerCredits,
  customers,
  products,
  saleItems,
  sales,
  stockLogs,
  storeSettings,
} from "../db/schema.js";
import { parsePositiveId } from "../lib/db-errors.js";
import { requireAuth } from "../middleware/auth.js";
import {
  computeCheckoutSettlement,
  formatInvoiceNumber,
  resolveTierPrice,
} from "../services/checkout-math.js";
import type { AppEnv } from "../types.js";

export const cashierRoutes = new Hono<AppEnv>()
  .use("*", requireAuth)
  .get("/bootstrap", async (c) => {
    const db = c.get("db");

    const [store] = await db.select().from(storeSettings).where(eq(storeSettings.id, 1)).limit(1);

    const customerList = await db
      .select({
        id: customers.id,
        name: customers.name,
        categoryName: categories.name,
        priceLevel: categories.priceLevel,
        creditLimit: customers.creditLimit,
        isWalkIn: customers.isWalkIn,
      })
      .from(customers)
      .innerJoin(categories, eq(customers.categoryId, categories.id))
      .where(and(isNull(customers.deletedAt), eq(customers.isActive, true)))
      .orderBy(desc(customers.isWalkIn), asc(customers.name));

    return c.json({
      store: store ?? {
        id: 1,
        name: "Toko POS",
        address: "",
        phone: "",
        receiptPaperWidth: "58mm",
        allowNegativeStock: false,
        receiptFooter: "Terima kasih atas kunjungan Anda",
      },
      customers: customerList,
    });
  })
  .get("/products", async (c) => {
    const db = c.get("db");
    const code = c.req.query("code")?.trim();
    const q = c.req.query("q")?.trim();

    const baseSelect = {
      id: products.id,
      code: products.code,
      name: products.name,
      categoryName: categories.name,
      unit: products.unit,
      salePrice1: products.salePrice1,
      salePrice2: products.salePrice2,
      salePrice3: products.salePrice3,
      stockTotal: products.stockTotal,
    };

    if (code) {
      const [item] = await db
        .select(baseSelect)
        .from(products)
        .innerJoin(categories, eq(products.categoryId, categories.id))
        .where(and(eq(products.code, code), isNull(products.deletedAt)))
        .limit(1);

      if (!item) return c.json({ error: `Barang dengan kode "${code}" tidak ditemukan.` }, 404);
      return c.json({ item });
    }

    const conditions = [isNull(products.deletedAt)];
    if (q) {
      const pattern = `%${q}%`;
      conditions.push(or(ilike(products.code, pattern), ilike(products.name, pattern))!);
    }

    const items = await db
      .select(baseSelect)
      .from(products)
      .innerJoin(categories, eq(products.categoryId, categories.id))
      .where(and(...conditions))
      .orderBy(asc(products.name))
      .limit(40);

    return c.json({ items });
  })
  .get("/customers/:id/debt", async (c) => {
    const id = parsePositiveId(c.req.param("id"));
    if (!id) return c.json({ error: "ID customer tidak valid." }, 400);

    const db = c.get("db");
    const unpaidRows = await db
      .select({
        id: customerCredits.id,
        invoice: customerCredits.invoice,
        totalPurchase: customerCredits.totalPurchase,
        remainingDebt: customerCredits.remainingDebt,
        createdAt: customerCredits.createdAt,
      })
      .from(customerCredits)
      .where(and(eq(customerCredits.customerId, id), eq(customerCredits.status, "unpaid")))
      .orderBy(desc(customerCredits.createdAt));

    const totalDebt = unpaidRows.reduce((sum, r) => sum + r.remainingDebt, 0);
    return c.json({ totalDebt, count: unpaidRows.length, items: unpaidRows });
  })
  .post("/checkout", zValidator("json", checkoutSchema), async (c) => {
    const input = c.req.valid("json");
    const db = c.get("db");
    const user = c.get("user")!;

    // Merge duplicate productIds cleanly while preserving last discountPercent
    const mergedMap = new Map<number, { productId: number; quantity: number; discountPercent: number }>();
    for (const item of input.items) {
      const existing = mergedMap.get(item.productId);
      if (existing) {
        existing.quantity += item.quantity;
        existing.discountPercent = item.discountPercent;
      } else {
        mergedMap.set(item.productId, { ...item });
      }
    }
    const orderedIds = Array.from(mergedMap.keys()).sort((a, b) => a - b);

    const outcome = await db.transaction(async (tx) => {
      const [store] = await tx.select().from(storeSettings).where(eq(storeSettings.id, 1)).limit(1);
      const allowNegativeStock = store?.allowNegativeStock ?? false;

      const [customer] = await tx
        .select({
          id: customers.id,
          name: customers.name,
          isWalkIn: customers.isWalkIn,
          isActive: customers.isActive,
          priceLevel: categories.priceLevel,
        })
        .from(customers)
        .innerJoin(categories, eq(customers.categoryId, categories.id))
        .where(and(eq(customers.id, input.customerId), isNull(customers.deletedAt)))
        .limit(1);

      if (!customer || !customer.isActive) {
        return { error: "Customer tidak ditemukan atau tidak aktif.", status: 404 as const };
      }

      // Lock products in ascending ID order to prevent deadlocks across concurrent cashiers
      const lockedProducts = await tx
        .select({
          id: products.id,
          code: products.code,
          name: products.name,
          categoryName: categories.name,
          purchasePrice: products.purchasePrice,
          salePrice1: products.salePrice1,
          salePrice2: products.salePrice2,
          salePrice3: products.salePrice3,
          stockTotal: products.stockTotal,
          stockOut: products.stockOut,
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

      let subtotal = 0;
      let discountTotal = 0;
      let totalPrice = 0;

      const preparedLines = [];
      for (const productId of orderedIds) {
        const prod = productMap.get(productId)!;
        const reqItem = mergedMap.get(productId)!;

        if (!allowNegativeStock && prod.stockTotal < reqItem.quantity) {
          return {
            error: `Stok "${prod.name}" tidak cukup (tersedia ${prod.stockTotal}, diminta ${reqItem.quantity}).`,
            status: 400 as const,
          };
        }

        const unitPrice = resolveTierPrice(prod, customer.priceLevel);
        const { grossTotal, discountAmount, lineTotal } = calculateLineTotal(
          unitPrice,
          reqItem.quantity,
          reqItem.discountPercent,
        );

        subtotal += grossTotal;
        discountTotal += discountAmount;
        totalPrice += lineTotal;

        preparedLines.push({
          product: prod,
          quantity: reqItem.quantity,
          unitPrice,
          discountPercent: reqItem.discountPercent,
          discountAmount,
          lineTotal,
        });
      }

      // Lock customer's open credits inside the transaction if paying prior debt
      const openCredits = await tx
        .select()
        .from(customerCredits)
        .where(and(eq(customerCredits.customerId, customer.id), eq(customerCredits.status, "unpaid")))
        .for("update");

      const priorDebt = openCredits.reduce((sum, row) => sum + row.remainingDebt, 0);

      const settlement = computeCheckoutSettlement({
        totalPrice,
        paymentAmount: input.paymentAmount,
        priorDebt,
        payPriorDebt: input.payPriorDebt,
        isWalkIn: customer.isWalkIn,
      });

      if (!settlement.ok) {
        return { error: settlement.error, status: 400 as const };
      }

      const seqResult = await tx.execute(sql`SELECT nextval('sale_invoice_seq')::bigint AS val`);
      const seqVal = Number((seqResult[0] as { val?: string | number } | undefined)?.val ?? Date.now());
      const invoice = formatInvoiceNumber(seqVal);
      const now = new Date();

      const [createdSale] = await tx
        .insert(sales)
        .values({
          invoice,
          customerId: customer.id,
          cashierId: user.id,
          paymentType: settlement.paymentType,
          subtotal,
          discountTotal,
          totalPrice,
          totalPayment: input.paymentAmount,
          totalDebt: settlement.totalDebt,
          totalChange: settlement.totalChange,
          priorDebtPaid: settlement.priorDebtPaid,
          status: settlement.status,
          createdAt: now,
          updatedAt: now,
        })
        .returning();

      const saleId = createdSale!.id;

      const insertedItems = await tx
        .insert(saleItems)
        .values(
          preparedLines.map((line) => ({
            saleId,
            productId: line.product.id,
            productCodeSnapshot: line.product.code,
            productNameSnapshot: line.product.name,
            categoryNameSnapshot: line.product.categoryName,
            costPrice: line.product.purchasePrice,
            unitPrice: line.unitPrice,
            discountPercent: String(line.discountPercent),
            discountAmount: line.discountAmount,
            quantity: line.quantity,
            lineTotal: line.lineTotal,
          })),
        )
        .returning();

      for (const line of preparedLines) {
        await tx
          .update(products)
          .set({
            stockTotal: line.product.stockTotal - line.quantity,
            stockOut: line.product.stockOut + line.quantity,
            updatedAt: now,
          })
          .where(eq(products.id, line.product.id));
      }

      await tx.insert(stockLogs).values(
        preparedLines.map((line) => ({
          productId: line.product.id,
          userId: user.id,
          quantity: line.quantity,
          direction: "out" as const,
          referenceType: "sale" as const,
          referenceId: saleId,
          description: `Penjualan ${invoice}`,
        })),
      );

      if (settlement.totalDebt > 0) {
        await tx.insert(customerCredits).values({
          customerId: customer.id,
          saleId,
          invoice,
          totalPurchase: totalPrice,
          totalPaid: input.paymentAmount,
          remainingDebt: settlement.totalDebt,
          status: "unpaid",
        });
      }

      if (settlement.priorDebtPaid > 0 && openCredits.length > 0) {
        const creditIds = openCredits.map((cr) => cr.id);
        const creditSaleIds = openCredits.map((cr) => cr.saleId);

        for (const cr of openCredits) {
          await tx
            .update(customerCredits)
            .set({
              totalPaid: cr.totalPurchase,
              remainingDebt: 0,
              status: "paid",
              paidAt: now,
              paidByUserId: user.id,
              updatedAt: now,
            })
            .where(eq(customerCredits.id, cr.id));
        }

        if (creditIds.length > 0) {
          await tx
            .update(sales)
            .set({ status: "paid", totalDebt: 0, updatedAt: now })
            .where(inArray(sales.id, creditSaleIds));
        }
      }

      return {
        status: 201 as const,
        receipt: {
          store: store ?? {
            name: "Toko POS",
            address: "",
            phone: "",
            receiptPaperWidth: "58mm",
            receiptFooter: "Terima kasih atas kunjungan Anda",
          },
          sale: {
            ...createdSale!,
            customerName: customer.name,
            cashierName: user.fullName,
          },
          items: insertedItems,
        },
      };
    });

    if ("error" in outcome) {
      return c.json({ error: outcome.error }, outcome.status);
    }

    return c.json({ receipt: outcome.receipt }, 201);
  });

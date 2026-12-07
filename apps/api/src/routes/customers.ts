import { zValidator } from "@hono/zod-validator";
import { customerSchema, paginationQuerySchema } from "@pos/shared";
import { and, asc, desc, eq, ilike, isNull, or, sql } from "drizzle-orm";
import { Hono } from "hono";
import { categories, customerCredits, customers, regions, sales } from "../db/schema.js";
import { parsePositiveId } from "../lib/db-errors.js";
import { requireAdmin, requireAuth } from "../middleware/auth.js";
import type { AppEnv } from "../types.js";

export const customersRoutes = new Hono<AppEnv>()
  .use("*", requireAuth, requireAdmin)
  .get("/", zValidator("query", paginationQuerySchema), async (c) => {
    const db = c.get("db");
    const { page, pageSize, search } = c.req.valid("query");

    const conditions = [isNull(customers.deletedAt)];
    if (search) {
      const pattern = `%${search}%`;
      conditions.push(
        or(
          ilike(customers.name, pattern),
          ilike(customers.phone, pattern),
          ilike(customers.address, pattern),
        )!,
      );
    }

    const where = and(...conditions);

    const [countRow] = await db
      .select({ total: sql<number>`count(*)::int` })
      .from(customers)
      .where(where);

    const unpaidDebtSq = db
      .select({
        customerId: customerCredits.customerId,
        unpaidDebt: sql<number>`coalesce(sum(${customerCredits.remainingDebt}), 0)::bigint`.as(
          "unpaid_debt",
        ),
      })
      .from(customerCredits)
      .where(eq(customerCredits.status, "unpaid"))
      .groupBy(customerCredits.customerId)
      .as("unpaid_debt_sq");

    const items = await db
      .select({
        id: customers.id,
        categoryId: customers.categoryId,
        categoryName: categories.name,
        priceLevel: categories.priceLevel,
        regionId: customers.regionId,
        regionName: regions.name,
        name: customers.name,
        address: customers.address,
        phone: customers.phone,
        npwp: customers.npwp,
        creditLimit: customers.creditLimit,
        isWalkIn: customers.isWalkIn,
        isActive: customers.isActive,
        unpaidDebt: sql<number>`coalesce(${unpaidDebtSq.unpaidDebt}, 0)::bigint`,
      })
      .from(customers)
      .innerJoin(categories, eq(customers.categoryId, categories.id))
      .leftJoin(regions, eq(customers.regionId, regions.id))
      .leftJoin(unpaidDebtSq, eq(customers.id, unpaidDebtSq.customerId))
      .where(where)
      .orderBy(desc(customers.isWalkIn), asc(customers.name))
      .limit(pageSize)
      .offset((page - 1) * pageSize);

    return c.json({ items, total: countRow?.total ?? 0, page, pageSize });
  })
  .get("/:id", async (c) => {
    const id = parsePositiveId(c.req.param("id"));
    if (!id) return c.json({ error: "ID tidak valid." }, 400);

    const db = c.get("db");
    const [customer] = await db
      .select({
        id: customers.id,
        categoryId: customers.categoryId,
        categoryName: categories.name,
        priceLevel: categories.priceLevel,
        regionId: customers.regionId,
        regionName: regions.name,
        name: customers.name,
        address: customers.address,
        phone: customers.phone,
        npwp: customers.npwp,
        creditLimit: customers.creditLimit,
        isWalkIn: customers.isWalkIn,
        isActive: customers.isActive,
      })
      .from(customers)
      .innerJoin(categories, eq(customers.categoryId, categories.id))
      .leftJoin(regions, eq(customers.regionId, regions.id))
      .where(and(eq(customers.id, id), isNull(customers.deletedAt)))
      .limit(1);

    if (!customer) return c.json({ error: "Customer tidak ditemukan." }, 404);

    const credits = await db
      .select()
      .from(customerCredits)
      .where(eq(customerCredits.customerId, id))
      .orderBy(asc(customerCredits.status), desc(customerCredits.createdAt));

    return c.json({ item: customer, credits });
  })
  .post("/", zValidator("json", customerSchema), async (c) => {
    const input = c.req.valid("json");
    const [created] = await c
      .get("db")
      .insert(customers)
      .values({
        ...input,
        regionId: input.regionId ?? null,
        isWalkIn: false,
      })
      .returning();

    return c.json({ item: created }, 201);
  })
  .patch("/:id", zValidator("json", customerSchema), async (c) => {
    const id = parsePositiveId(c.req.param("id"));
    if (!id) return c.json({ error: "ID tidak valid." }, 400);

    const input = c.req.valid("json");
    const [updated] = await c
      .get("db")
      .update(customers)
      .set({
        ...input,
        regionId: input.regionId ?? null,
        updatedAt: new Date(),
      })
      .where(and(eq(customers.id, id), isNull(customers.deletedAt)))
      .returning();

    if (!updated) return c.json({ error: "Customer tidak ditemukan." }, 404);
    return c.json({ item: updated });
  })
  .delete("/:id", async (c) => {
    const id = parsePositiveId(c.req.param("id"));
    if (!id) return c.json({ error: "ID tidak valid." }, 400);

    const db = c.get("db");
    const [existing] = await db
      .select({ id: customers.id, isWalkIn: customers.isWalkIn })
      .from(customers)
      .where(and(eq(customers.id, id), isNull(customers.deletedAt)))
      .limit(1);

    if (!existing) return c.json({ error: "Customer tidak ditemukan." }, 404);
    if (existing.isWalkIn) {
      return c.json({ error: "Customer bawaan (Umum / Walk-in) tidak dapat dihapus." }, 400);
    }

    await db
      .update(customers)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(eq(customers.id, id));

    return c.json({ ok: true });
  })
  .post("/:id/credits/:creditId/pay", async (c) => {
    const customerId = parsePositiveId(c.req.param("id"));
    const creditId = parsePositiveId(c.req.param("creditId"));
    if (!customerId || !creditId) return c.json({ error: "ID tidak valid." }, 400);

    const db = c.get("db");
    const user = c.get("user")!;

    const outcome = await db.transaction(async (tx) => {
      const [credit] = await tx
        .select()
        .from(customerCredits)
        .where(
          and(
            eq(customerCredits.id, creditId),
            eq(customerCredits.customerId, customerId),
          ),
        )
        .for("update")
        .limit(1);

      if (!credit) return { error: "Data piutang tidak ditemukan.", status: 404 as const };
      if (credit.status === "paid") {
        return { error: "Piutang ini sudah berstatus lunas.", status: 400 as const };
      }

      const now = new Date();
      await tx
        .update(customerCredits)
        .set({
          totalPaid: credit.totalPurchase,
          remainingDebt: 0,
          status: "paid",
          paidAt: now,
          paidByUserId: user.id,
          updatedAt: now,
        })
        .where(eq(customerCredits.id, credit.id));

      await tx
        .update(sales)
        .set({ status: "paid", totalDebt: 0, updatedAt: now })
        .where(eq(sales.id, credit.saleId));

      return { ok: true, status: 200 as const };
    });

    if ("error" in outcome) {
      return c.json({ error: outcome.error }, outcome.status);
    }
    return c.json({ ok: true });
  });

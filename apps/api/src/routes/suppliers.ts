import { zValidator } from "@hono/zod-validator";
import { paginationQuerySchema, supplierSchema } from "@pos/shared";
import { and, asc, eq, ilike, isNull, or, sql } from "drizzle-orm";
import { Hono } from "hono";
import { regions, suppliers } from "../db/schema.js";
import { isUniqueViolation, parsePositiveId } from "../lib/db-errors.js";
import { requireAdmin, requireAuth } from "../middleware/auth.js";
import type { AppEnv } from "../types.js";

export const suppliersRoutes = new Hono<AppEnv>()
  .use("*", requireAuth, requireAdmin)
  .get("/", zValidator("query", paginationQuerySchema), async (c) => {
    const db = c.get("db");
    const { page, pageSize, search } = c.req.valid("query");
    const all = c.req.query("all") === "true";

    const conditions = [isNull(suppliers.deletedAt)];
    if (search) {
      const pattern = `%${search}%`;
      conditions.push(
        or(
          ilike(suppliers.code, pattern),
          ilike(suppliers.name, pattern),
          ilike(suppliers.phone, pattern),
        )!,
      );
    }

    const where = and(...conditions);

    if (all) {
      const items = await db
        .select({
          id: suppliers.id,
          code: suppliers.code,
          name: suppliers.name,
          regionId: suppliers.regionId,
        })
        .from(suppliers)
        .where(where)
        .orderBy(asc(suppliers.name));
      return c.json({ items, total: items.length, page: 1, pageSize: items.length || 20 });
    }

    const [countRow] = await db
      .select({ total: sql<number>`count(*)::int` })
      .from(suppliers)
      .where(where);

    const items = await db
      .select({
        id: suppliers.id,
        code: suppliers.code,
        name: suppliers.name,
        address: suppliers.address,
        regionId: suppliers.regionId,
        regionName: regions.name,
        contactPerson: suppliers.contactPerson,
        phone: suppliers.phone,
        npwp: suppliers.npwp,
        description: suppliers.description,
      })
      .from(suppliers)
      .leftJoin(regions, eq(suppliers.regionId, regions.id))
      .where(where)
      .orderBy(asc(suppliers.name))
      .limit(pageSize)
      .offset((page - 1) * pageSize);

    return c.json({ items, total: countRow?.total ?? 0, page, pageSize });
  })
  .post("/", zValidator("json", supplierSchema), async (c) => {
    const input = c.req.valid("json");
    try {
      const [created] = await c
        .get("db")
        .insert(suppliers)
        .values({
          ...input,
          regionId: input.regionId ?? null,
        })
        .returning();
      return c.json({ item: created }, 201);
    } catch (err) {
      if (isUniqueViolation(err)) {
        return c.json({ error: "Kode supplier sudah digunakan." }, 409);
      }
      throw err;
    }
  })
  .patch("/:id", zValidator("json", supplierSchema), async (c) => {
    const id = parsePositiveId(c.req.param("id"));
    if (!id) return c.json({ error: "ID tidak valid." }, 400);

    const input = c.req.valid("json");
    try {
      const [updated] = await c
        .get("db")
        .update(suppliers)
        .set({
          ...input,
          regionId: input.regionId ?? null,
          updatedAt: new Date(),
        })
        .where(and(eq(suppliers.id, id), isNull(suppliers.deletedAt)))
        .returning();

      if (!updated) return c.json({ error: "Supplier tidak ditemukan." }, 404);
      return c.json({ item: updated });
    } catch (err) {
      if (isUniqueViolation(err)) {
        return c.json({ error: "Kode supplier sudah digunakan." }, 409);
      }
      throw err;
    }
  })
  .delete("/:id", async (c) => {
    const id = parsePositiveId(c.req.param("id"));
    if (!id) return c.json({ error: "ID tidak valid." }, 400);

    const [deleted] = await c
      .get("db")
      .update(suppliers)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(suppliers.id, id), isNull(suppliers.deletedAt)))
      .returning({ id: suppliers.id });

    if (!deleted) return c.json({ error: "Supplier tidak ditemukan." }, 404);
    return c.json({ ok: true });
  });

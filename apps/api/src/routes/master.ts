import { zValidator } from "@hono/zod-validator";
import { CATEGORY_TYPES, categorySchema, regionSchema } from "@pos/shared";
import { and, asc, eq, isNull } from "drizzle-orm";
import { Hono } from "hono";
import { categories, regions } from "../db/schema.js";
import { isUniqueViolation, parsePositiveId } from "../lib/db-errors.js";
import { requireAdmin, requireAuth } from "../middleware/auth.js";
import type { AppEnv } from "../types.js";

export const categoriesRoutes = new Hono<AppEnv>()
  .use("*", requireAuth, requireAdmin)
  .get("/", async (c) => {
    const db = c.get("db");
    const typeParam = c.req.query("type");
    const conditions = [isNull(categories.deletedAt)];
    if (typeParam && (CATEGORY_TYPES as readonly string[]).includes(typeParam)) {
      conditions.push(eq(categories.type, typeParam as (typeof CATEGORY_TYPES)[number]));
    }

    const items = await db
      .select()
      .from(categories)
      .where(and(...conditions))
      .orderBy(asc(categories.name));

    return c.json({ items });
  })
  .post("/", zValidator("json", categorySchema), async (c) => {
    const input = c.req.valid("json");
    const db = c.get("db");

    try {
      const [created] = await db
        .insert(categories)
        .values({
          code: input.code,
          name: input.name,
          type: input.type,
          priceLevel: input.type === "customer" ? (input.priceLevel ?? 1) : null,
        })
        .returning();
      return c.json({ item: created }, 201);
    } catch (err) {
      if (isUniqueViolation(err)) {
        return c.json({ error: "Kode kategori sudah digunakan." }, 409);
      }
      throw err;
    }
  })
  .patch("/:id", zValidator("json", categorySchema), async (c) => {
    const id = parsePositiveId(c.req.param("id"));
    if (!id) return c.json({ error: "ID tidak valid." }, 400);

    const input = c.req.valid("json");
    const db = c.get("db");

    try {
      const [updated] = await db
        .update(categories)
        .set({
          code: input.code,
          name: input.name,
          type: input.type,
          priceLevel: input.type === "customer" ? (input.priceLevel ?? 1) : null,
          updatedAt: new Date(),
        })
        .where(and(eq(categories.id, id), isNull(categories.deletedAt)))
        .returning();

      if (!updated) return c.json({ error: "Kategori tidak ditemukan." }, 404);
      return c.json({ item: updated });
    } catch (err) {
      if (isUniqueViolation(err)) {
        return c.json({ error: "Kode kategori sudah digunakan." }, 409);
      }
      throw err;
    }
  })
  .delete("/:id", async (c) => {
    const id = parsePositiveId(c.req.param("id"));
    if (!id) return c.json({ error: "ID tidak valid." }, 400);

    const [deleted] = await c
      .get("db")
      .update(categories)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(categories.id, id), isNull(categories.deletedAt)))
      .returning({ id: categories.id });

    if (!deleted) return c.json({ error: "Kategori tidak ditemukan." }, 404);
    return c.json({ ok: true });
  });

export const regionsRoutes = new Hono<AppEnv>()
  .use("*", requireAuth, requireAdmin)
  .get("/", async (c) => {
    const items = await c
      .get("db")
      .select()
      .from(regions)
      .where(isNull(regions.deletedAt))
      .orderBy(asc(regions.name));

    return c.json({ items });
  })
  .post("/", zValidator("json", regionSchema), async (c) => {
    const input = c.req.valid("json");
    try {
      const [created] = await c.get("db").insert(regions).values(input).returning();
      return c.json({ item: created }, 201);
    } catch (err) {
      if (isUniqueViolation(err)) {
        return c.json({ error: "Kode wilayah sudah digunakan." }, 409);
      }
      throw err;
    }
  })
  .patch("/:id", zValidator("json", regionSchema), async (c) => {
    const id = parsePositiveId(c.req.param("id"));
    if (!id) return c.json({ error: "ID tidak valid." }, 400);

    const input = c.req.valid("json");
    try {
      const [updated] = await c
        .get("db")
        .update(regions)
        .set({ ...input, updatedAt: new Date() })
        .where(and(eq(regions.id, id), isNull(regions.deletedAt)))
        .returning();

      if (!updated) return c.json({ error: "Wilayah tidak ditemukan." }, 404);
      return c.json({ item: updated });
    } catch (err) {
      if (isUniqueViolation(err)) {
        return c.json({ error: "Kode wilayah sudah digunakan." }, 409);
      }
      throw err;
    }
  })
  .delete("/:id", async (c) => {
    const id = parsePositiveId(c.req.param("id"));
    if (!id) return c.json({ error: "ID tidak valid." }, 400);

    const [deleted] = await c
      .get("db")
      .update(regions)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(regions.id, id), isNull(regions.deletedAt)))
      .returning({ id: regions.id });

    if (!deleted) return c.json({ error: "Wilayah tidak ditemukan." }, 404);
    return c.json({ ok: true });
  });

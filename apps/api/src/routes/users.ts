import { zValidator } from "@hono/zod-validator";
import { createUserSchema, updateUserSchema } from "@pos/shared";
import { and, asc, eq, isNull } from "drizzle-orm";
import { Hono } from "hono";
import { users } from "../db/schema.js";
import { isUniqueViolation, parsePositiveId } from "../lib/db-errors.js";
import { hashPassword } from "../lib/password.js";
import { revokeAllUserSessions } from "../lib/session.js";
import { requireAdmin, requireAuth } from "../middleware/auth.js";
import type { AppEnv } from "../types.js";

export const usersRoutes = new Hono<AppEnv>()
  .use("*", requireAuth, requireAdmin)
  .get("/", async (c) => {
    const items = await c
      .get("db")
      .select({
        id: users.id,
        fullName: users.fullName,
        username: users.username,
        role: users.role,
        isActive: users.isActive,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(isNull(users.deletedAt))
      .orderBy(asc(users.fullName));

    return c.json({ items });
  })
  .post("/", zValidator("json", createUserSchema), async (c) => {
    const input = c.req.valid("json");
    const passwordHash = await hashPassword(input.password);

    try {
      const [created] = await c
        .get("db")
        .insert(users)
        .values({
          fullName: input.fullName,
          username: input.username,
          passwordHash,
          role: input.role,
          isActive: input.isActive,
        })
        .returning({
          id: users.id,
          fullName: users.fullName,
          username: users.username,
          role: users.role,
          isActive: users.isActive,
          createdAt: users.createdAt,
        });

      return c.json({ item: created }, 201);
    } catch (err) {
      if (isUniqueViolation(err)) {
        return c.json({ error: "Username sudah digunakan." }, 409);
      }
      throw err;
    }
  })
  .patch("/:id", zValidator("json", updateUserSchema), async (c) => {
    const id = parsePositiveId(c.req.param("id"));
    if (!id) return c.json({ error: "ID tidak valid." }, 400);

    const currentUser = c.get("user")!;
    const input = c.req.valid("json");

    if (id === currentUser.id && input.isActive === false) {
      return c.json({ error: "Anda tidak dapat menonaktifkan akun sendiri." }, 400);
    }

    const db = c.get("db");
    const patch: Record<string, unknown> = {
      updatedAt: new Date(),
    };
    if (input.fullName !== undefined) patch.fullName = input.fullName;
    if (input.username !== undefined) patch.username = input.username;
    if (input.role !== undefined) patch.role = input.role;
    if (input.isActive !== undefined) patch.isActive = input.isActive;
    if (input.password) patch.passwordHash = await hashPassword(input.password);

    try {
      const [updated] = await db
        .update(users)
        .set(patch)
        .where(and(eq(users.id, id), isNull(users.deletedAt)))
        .returning({
          id: users.id,
          fullName: users.fullName,
          username: users.username,
          role: users.role,
          isActive: users.isActive,
          createdAt: users.createdAt,
        });

      if (!updated) return c.json({ error: "Pengguna tidak ditemukan." }, 404);

      if (input.isActive === false || input.password) {
        await revokeAllUserSessions(db, id);
      }

      return c.json({ item: updated });
    } catch (err) {
      if (isUniqueViolation(err)) {
        return c.json({ error: "Username sudah digunakan." }, 409);
      }
      throw err;
    }
  })
  .delete("/:id", async (c) => {
    const id = parsePositiveId(c.req.param("id"));
    if (!id) return c.json({ error: "ID tidak valid." }, 400);

    const currentUser = c.get("user")!;
    if (id === currentUser.id) {
      return c.json({ error: "Anda tidak dapat menghapus akun sendiri." }, 400);
    }

    const db = c.get("db");
    const [deleted] = await db
      .update(users)
      .set({ deletedAt: new Date(), isActive: false, updatedAt: new Date() })
      .where(and(eq(users.id, id), isNull(users.deletedAt)))
      .returning({ id: users.id });

    if (!deleted) return c.json({ error: "Pengguna tidak ditemukan." }, 404);

    await revokeAllUserSessions(db, id);
    return c.json({ ok: true });
  });

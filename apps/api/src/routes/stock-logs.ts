import { zValidator } from "@hono/zod-validator";
import { paginationQuerySchema, STOCK_DIRECTIONS, STOCK_LOG_REFERENCES } from "@pos/shared";
import { and, desc, eq, gte, ilike, lte, or, sql } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { products, stockLogs, users } from "../db/schema.js";
import { requireAdmin, requireAuth } from "../middleware/auth.js";
import type { AppEnv } from "../types.js";

const stockLogsQuerySchema = paginationQuerySchema.extend({
  productId: z.coerce.number().int().positive().optional(),
  direction: z.enum(STOCK_DIRECTIONS).optional(),
  referenceType: z.enum(STOCK_LOG_REFERENCES).optional(),
  from: z.string().optional(),
  to: z.string().optional(),
});

export const stockLogsRoutes = new Hono<AppEnv>()
  .use("*", requireAuth, requireAdmin)
  .get("/", zValidator("query", stockLogsQuerySchema), async (c) => {
    const db = c.get("db");
    const { page, pageSize, search, productId, direction, referenceType, from, to } =
      c.req.valid("query");

    const conditions = [];
    if (productId) conditions.push(eq(stockLogs.productId, productId));
    if (direction) conditions.push(eq(stockLogs.direction, direction));
    if (referenceType) conditions.push(eq(stockLogs.referenceType, referenceType));
    if (from) conditions.push(gte(stockLogs.createdAt, new Date(`${from}T00:00:00+07:00`)));
    if (to) conditions.push(lte(stockLogs.createdAt, new Date(`${to}T23:59:59.999+07:00`)));
    if (search) {
      const pattern = `%${search}%`;
      conditions.push(
        or(
          ilike(products.code, pattern),
          ilike(products.name, pattern),
          ilike(stockLogs.description, pattern),
        )!,
      );
    }

    const where = conditions.length > 0 ? and(...conditions) : undefined;

    const [countRow] = await db
      .select({ total: sql<number>`count(*)::int` })
      .from(stockLogs)
      .innerJoin(products, eq(stockLogs.productId, products.id))
      .where(where);

    const items = await db
      .select({
        id: stockLogs.id,
        productId: stockLogs.productId,
        productCode: products.code,
        productName: products.name,
        userId: stockLogs.userId,
        userName: users.fullName,
        quantity: stockLogs.quantity,
        direction: stockLogs.direction,
        referenceType: stockLogs.referenceType,
        referenceId: stockLogs.referenceId,
        description: stockLogs.description,
        createdAt: stockLogs.createdAt,
      })
      .from(stockLogs)
      .innerJoin(products, eq(stockLogs.productId, products.id))
      .innerJoin(users, eq(stockLogs.userId, users.id))
      .where(where)
      .orderBy(desc(stockLogs.createdAt), desc(stockLogs.id))
      .limit(pageSize)
      .offset((page - 1) * pageSize);

    return c.json({ items, total: countRow?.total ?? 0, page, pageSize });
  });

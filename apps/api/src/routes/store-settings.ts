import { zValidator } from "@hono/zod-validator";
import { storeSettingsSchema } from "@pos/shared";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { storeSettings } from "../db/schema.js";
import { requireAdmin, requireAuth } from "../middleware/auth.js";
import type { AppEnv } from "../types.js";

export const storeSettingsRoutes = new Hono<AppEnv>()
  .get("/", requireAuth, async (c) => {
    const db = c.get("db");
    const [store] = await db.select().from(storeSettings).where(eq(storeSettings.id, 1)).limit(1);

    if (!store) {
      return c.json({
        store: {
          id: 1,
          name: "Toko POS",
          address: "",
          phone: "",
          receiptPaperWidth: "58mm" as const,
          allowNegativeStock: false,
          receiptFooter: "Terima kasih atas kunjungan Anda",
        },
      });
    }

    return c.json({ store });
  })
  .patch("/", requireAuth, requireAdmin, zValidator("json", storeSettingsSchema), async (c) => {
    const input = c.req.valid("json");
    const db = c.get("db");
    const now = new Date();

    const [updated] = await db
      .insert(storeSettings)
      .values({
        id: 1,
        ...input,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: storeSettings.id,
        set: {
          ...input,
          updatedAt: now,
        },
      })
      .returning();

    return c.json({ store: updated });
  });

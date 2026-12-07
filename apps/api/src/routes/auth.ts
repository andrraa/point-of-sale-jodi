import { zValidator } from "@hono/zod-validator";
import { loginSchema } from "@pos/shared";
import { and, eq, isNull } from "drizzle-orm";
import { Hono } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { storeSettings, users } from "../db/schema.js";
import { verifyPassword } from "../lib/password.js";
import {
  createSession,
  revokeSession,
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
} from "../lib/session.js";
import { requireAuth } from "../middleware/auth.js";
import type { AppEnv } from "../types.js";

function isSecureRequest(url: string): boolean {
  return url.startsWith("https://");
}

export const authRoutes = new Hono<AppEnv>()
  .post("/login", zValidator("json", loginSchema), async (c) => {
    const { username, password } = c.req.valid("json");
    const db = c.get("db");

    const [user] = await db
      .select()
      .from(users)
      .where(and(eq(users.username, username), isNull(users.deletedAt)))
      .limit(1);

    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      return c.json({ error: "Username atau password salah." }, 401);
    }

    if (!user.isActive) {
      return c.json({ error: "Akun Anda dinonaktifkan. Hubungi Administrator." }, 403);
    }

    const { token } = await createSession(db, user.id);

    setCookie(c, SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "Lax",
      secure: isSecureRequest(c.req.url),
      path: "/",
      maxAge: SESSION_TTL_SECONDS,
    });

    const [store] = await db.select().from(storeSettings).where(eq(storeSettings.id, 1)).limit(1);

    return c.json({
      user: {
        id: user.id,
        fullName: user.fullName,
        username: user.username,
        role: user.role,
      },
      store: store ?? null,
    });
  })
  .post("/logout", async (c) => {
    const token = getCookie(c, SESSION_COOKIE_NAME);
    if (token) {
      await revokeSession(c.get("db"), token);
    }

    deleteCookie(c, SESSION_COOKIE_NAME, {
      path: "/",
      sameSite: "Lax",
      secure: isSecureRequest(c.req.url),
    });

    return c.json({ ok: true });
  })
  .get("/me", requireAuth, async (c) => {
    const user = c.get("user")!;
    const db = c.get("db");
    const [store] = await db.select().from(storeSettings).where(eq(storeSettings.id, 1)).limit(1);

    return c.json({
      user,
      store: store ?? null,
    });
  });

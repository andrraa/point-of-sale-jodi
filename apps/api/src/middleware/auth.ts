import { getCookie } from "hono/cookie";
import { createMiddleware } from "hono/factory";
import { findActiveSessionUser, SESSION_COOKIE_NAME } from "../lib/session.js";
import type { AppEnv } from "../types.js";

export const requireAuth = createMiddleware<AppEnv>(async (c, next) => {
  const token = getCookie(c, SESSION_COOKIE_NAME);
  if (!token) {
    return c.json({ error: "Sesi tidak ditemukan. Silakan login kembali." }, 401);
  }

  const user = await findActiveSessionUser(c.get("db"), token);
  if (!user) {
    return c.json({ error: "Sesi berakhir atau akun tidak aktif." }, 401);
  }

  c.set("user", user);
  await next();
});

export const requireAdmin = createMiddleware<AppEnv>(async (c, next) => {
  const user = c.get("user");
  if (!user) {
    return c.json({ error: "Silakan login terlebih dahulu." }, 401);
  }
  if (user.role !== "admin") {
    return c.json({ error: "Akses ditolak. Khusus Administrator." }, 403);
  }
  await next();
});

import { and, eq, gt, isNull } from "drizzle-orm";
import type { Database } from "../db/client.js";
import { sessions, users } from "../db/schema.js";
import type { AuthUser } from "../types.js";

export const SESSION_COOKIE_NAME = "pos_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function generateSessionToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return toHex(bytes);
}

export async function hashSessionToken(rawToken: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(rawToken));
  return toHex(new Uint8Array(digest));
}

export async function createSession(
  db: Database,
  userId: number,
): Promise<{ token: string; expiresAt: Date }> {
  const token = generateSessionToken();
  const tokenHash = await hashSessionToken(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000);

  await db.insert(sessions).values({
    id: tokenHash,
    userId,
    expiresAt,
  });

  return { token, expiresAt };
}

export async function findActiveSessionUser(
  db: Database,
  rawToken: string,
): Promise<AuthUser | null> {
  const tokenHash = await hashSessionToken(rawToken);
  const now = new Date();

  const [row] = await db
    .select({
      id: users.id,
      fullName: users.fullName,
      username: users.username,
      role: users.role,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(
      and(
        eq(sessions.id, tokenHash),
        gt(sessions.expiresAt, now),
        eq(users.isActive, true),
        isNull(users.deletedAt),
      ),
    )
    .limit(1);

  return row ?? null;
}

export async function revokeSession(db: Database, rawToken: string): Promise<void> {
  const tokenHash = await hashSessionToken(rawToken);
  await db.delete(sessions).where(eq(sessions.id, tokenHash));
}

export async function revokeAllUserSessions(db: Database, userId: number): Promise<void> {
  await db.delete(sessions).where(eq(sessions.userId, userId));
}

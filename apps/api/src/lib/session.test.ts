import { describe, expect, it } from "vitest";
import { generateSessionToken, hashSessionToken } from "./session.js";

describe("session token utilities", () => {
  it("generates unique 64-char hex tokens", () => {
    const t1 = generateSessionToken();
    const t2 = generateSessionToken();
    expect(t1).toHaveLength(64);
    expect(t2).toHaveLength(64);
    expect(t1).not.toBe(t2);
  });

  it("hashes tokens deterministically with SHA-256", async () => {
    const token = generateSessionToken();
    const h1 = await hashSessionToken(token);
    const h2 = await hashSessionToken(token);
    expect(h1).toHaveLength(64);
    expect(h1).toBe(h2);
    expect(h1).not.toBe(token);
  });
});

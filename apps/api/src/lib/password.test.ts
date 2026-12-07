import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "./password.js";

describe("password hashing (WebCrypto PBKDF2)", () => {
  it("hashes and verifies matching passwords", async () => {
    const hash = await hashPassword("admin123");
    expect(hash.startsWith("pbkdf2$100000$")).toBe(true);
    expect(await verifyPassword("admin123", hash)).toBe(true);
    expect(await verifyPassword("wrong-password", hash)).toBe(false);
  });

  it("uses unique salts per hash and rejects malformed hashes", async () => {
    const h1 = await hashPassword("samepass");
    const h2 = await hashPassword("samepass");
    expect(h1).not.toBe(h2);
    expect(await verifyPassword("samepass", "invalid-format")).toBe(false);
  });
});

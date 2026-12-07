import { describe, expect, it } from "vitest";
import { isForeignKeyViolation, isUniqueViolation, parsePositiveId } from "./db-errors.js";

describe("db-errors helpers", () => {
  it("detects PostgreSQL unique and foreign key error codes (direct and cause)", () => {
    expect(isUniqueViolation({ code: "23505" })).toBe(true);
    expect(isUniqueViolation({ cause: { code: "23505" } })).toBe(true);
    expect(isUniqueViolation({ code: "23503" })).toBe(false);
    expect(isForeignKeyViolation({ code: "23503" })).toBe(true);
    expect(isForeignKeyViolation({ cause: { code: "23503" } })).toBe(true);
  });

  it("parses positive integer route IDs safely", () => {
    expect(parsePositiveId("42")).toBe(42);
    expect(parsePositiveId("0")).toBeNull();
    expect(parsePositiveId("-5")).toBeNull();
    expect(parsePositiveId("abc")).toBeNull();
  });
});

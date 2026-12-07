import { describe, expect, it } from "vitest";
import { calculateLineTotal, formatIdr } from "./format.js";
import { categorySchema, checkoutSchema } from "./schemas.js";

describe("calculateLineTotal", () => {
  it("computes gross, discount, and net total without floating drift", () => {
    expect(calculateLineTotal(15000, 3, 10)).toEqual({
      grossTotal: 45000,
      discountAmount: 4500,
      lineTotal: 40500,
    });
  });

  it("clamps discount between 0 and 100", () => {
    expect(calculateLineTotal(10000, 2, 150).lineTotal).toBe(0);
    expect(calculateLineTotal(10000, 2, -10).lineTotal).toBe(20000);
  });
});

describe("formatIdr", () => {
  it("formats whole Rupiah amounts in id-ID locale", () => {
    expect(formatIdr(25000)).toContain("25.000");
  });
});

describe("schemas", () => {
  it("requires priceLevel for customer categories", () => {
    const result = categorySchema.safeParse({
      code: "CUST-1",
      name: "Umum",
      type: "customer",
    });
    expect(result.success).toBe(false);
  });

  it("rejects empty checkout cart", () => {
    const result = checkoutSchema.safeParse({
      customerId: 1,
      items: [],
      paymentAmount: 0,
    });
    expect(result.success).toBe(false);
  });
});

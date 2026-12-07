import { describe, expect, it } from "vitest";
import {
  computeCheckoutSettlement,
  formatInvoiceNumber,
  resolveTierPrice,
} from "./checkout-math.js";

describe("resolveTierPrice", () => {
  const product = { salePrice1: 10000, salePrice2: 9000, salePrice3: 8000 };

  it("picks the price matching customer category priceLevel", () => {
    expect(resolveTierPrice(product, 1)).toBe(10000);
    expect(resolveTierPrice(product, 2)).toBe(9000);
    expect(resolveTierPrice(product, 3)).toBe(8000);
    expect(resolveTierPrice(product, null)).toBe(10000);
  });
});

describe("computeCheckoutSettlement", () => {
  it("handles exact cash payment and change", () => {
    expect(
      computeCheckoutSettlement({
        totalPrice: 35000,
        paymentAmount: 50000,
        priorDebt: 0,
        payPriorDebt: false,
        isWalkIn: true,
      }),
    ).toEqual({
      ok: true,
      paymentType: "cash",
      status: "paid",
      totalDebt: 0,
      priorDebtPaid: 0,
      totalChange: 15000,
    });
  });

  it("rejects underpayment for walk-in customer", () => {
    const res = computeCheckoutSettlement({
      totalPrice: 35000,
      paymentAmount: 20000,
      priorDebt: 0,
      payPriorDebt: false,
      isWalkIn: true,
    });
    expect(res.ok).toBe(false);
  });

  it("creates credit sale when registered customer pays less than total", () => {
    expect(
      computeCheckoutSettlement({
        totalPrice: 100000,
        paymentAmount: 40000,
        priorDebt: 0,
        payPriorDebt: false,
        isWalkIn: false,
      }),
    ).toEqual({
      ok: true,
      paymentType: "credit",
      status: "credit",
      totalDebt: 60000,
      priorDebtPaid: 0,
      totalChange: 0,
    });
  });

  it("settles prior debt and computes exact change before saving", () => {
    expect(
      computeCheckoutSettlement({
        totalPrice: 50000,
        paymentAmount: 150000,
        priorDebt: 75000,
        payPriorDebt: true,
        isWalkIn: false,
      }),
    ).toEqual({
      ok: true,
      paymentType: "cash",
      status: "paid",
      totalDebt: 0,
      priorDebtPaid: 75000,
      totalChange: 25000,
    });
  });

  it("rejects prior debt payoff if payment is below combined total", () => {
    const res = computeCheckoutSettlement({
      totalPrice: 50000,
      paymentAmount: 100000,
      priorDebt: 75000,
      payPriorDebt: true,
      isWalkIn: false,
    });
    expect(res.ok).toBe(false);
  });
});

describe("formatInvoiceNumber", () => {
  it("formats Jakarta date + 5-digit zero-padded sequence", () => {
    const date = new Date("2026-12-07T03:00:00Z"); // 10:00 WIB
    expect(formatInvoiceNumber(42, date)).toBe("INV-20261207-00042");
  });
});

export interface TieredPrices {
  salePrice1: number;
  salePrice2: number;
  salePrice3: number;
}

export function resolveTierPrice(product: TieredPrices, priceLevel: number | null | undefined): number {
  if (priceLevel === 2) return product.salePrice2;
  if (priceLevel === 3) return product.salePrice3;
  return product.salePrice1;
}

export interface SettlementInput {
  totalPrice: number;
  paymentAmount: number;
  priorDebt: number;
  payPriorDebt: boolean;
  isWalkIn: boolean;
}

export type SettlementResult =
  | {
      ok: true;
      paymentType: "cash" | "credit";
      status: "paid" | "credit";
      totalDebt: number;
      priorDebtPaid: number;
      totalChange: number;
    }
  | {
      ok: false;
      error: string;
    };

export function computeCheckoutSettlement(input: SettlementInput): SettlementResult {
  const { totalPrice, paymentAmount, priorDebt, payPriorDebt, isWalkIn } = input;

  if (payPriorDebt && priorDebt > 0) {
    const required = totalPrice + priorDebt;
    if (paymentAmount < required) {
      return {
        ok: false,
        error: `Nominal bayar belum cukup untuk melunasi belanja + piutang sebelumnya (minimal Rp${required.toLocaleString("id-ID")}).`,
      };
    }
    return {
      ok: true,
      paymentType: "cash",
      status: "paid",
      totalDebt: 0,
      priorDebtPaid: priorDebt,
      totalChange: paymentAmount - required,
    };
  }

  if (paymentAmount < totalPrice) {
    if (isWalkIn) {
      return {
        ok: false,
        error: "Customer Umum (walk-in) tidak dapat berhutang. Nominal bayar harus lunas.",
      };
    }
    return {
      ok: true,
      paymentType: "credit",
      status: "credit",
      totalDebt: totalPrice - paymentAmount,
      priorDebtPaid: 0,
      totalChange: 0,
    };
  }

  return {
    ok: true,
    paymentType: "cash",
    status: "paid",
    totalDebt: 0,
    priorDebtPaid: 0,
    totalChange: paymentAmount - totalPrice,
  };
}

export function formatInvoiceNumber(seqValue: number, now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);

  const y = parts.find((p) => p.type === "year")?.value ?? "2026";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  const padded = String(seqValue).padStart(5, "0");
  return `INV-${y}${m}${d}-${padded}`;
}

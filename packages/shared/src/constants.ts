export const USER_ROLES = ["admin", "cashier"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const CATEGORY_TYPES = ["customer", "item", "rack"] as const;
export type CategoryType = (typeof CATEGORY_TYPES)[number];

export const PRICE_LEVELS = [1, 2, 3] as const;
export type PriceLevel = (typeof PRICE_LEVELS)[number];

export const PAYMENT_TYPES = ["cash", "credit"] as const;
export type PaymentType = (typeof PAYMENT_TYPES)[number];

export const SALE_STATUSES = ["paid", "credit", "cancelled"] as const;
export type SaleStatus = (typeof SALE_STATUSES)[number];

export const CREDIT_STATUSES = ["unpaid", "paid"] as const;
export type CreditStatus = (typeof CREDIT_STATUSES)[number];

export const STOCK_DIRECTIONS = ["in", "out"] as const;
export type StockDirection = (typeof STOCK_DIRECTIONS)[number];

export const STOCK_LOG_REFERENCES = [
  "sale",
  "sale_edit",
  "sale_cancel",
  "purchase",
  "purchase_edit",
  "purchase_cancel",
  "stock_taken",
  "manual_adjustment",
  "stock_reset",
] as const;
export type StockLogReference = (typeof STOCK_LOG_REFERENCES)[number];

export const RECEIPT_PAPER_WIDTHS = ["58mm", "80mm"] as const;
export type ReceiptPaperWidth = (typeof RECEIPT_PAPER_WIDTHS)[number];

export const PRICE_LEVEL_LABELS: Record<PriceLevel, string> = {
  1: "Harga Jual 1 (Umum)",
  2: "Harga Jual 2 (Grosir)",
  3: "Harga Jual 3 (Gudang)",
};

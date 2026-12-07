const idrFormatter = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const numberFormatter = new Intl.NumberFormat("id-ID", {
  maximumFractionDigits: 0,
});

const dateTimeFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

const dateFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

export function formatIdr(amount: number): string {
  return idrFormatter.format(Math.round(amount));
}

export function formatNumber(value: number): string {
  return numberFormatter.format(Math.round(value));
}

export function formatDateTimeJakarta(value: Date | string): string {
  const date = typeof value === "string" ? new Date(value) : value;
  return dateTimeFormatter.format(date);
}

export function formatDateJakarta(value: Date | string): string {
  const date = typeof value === "string" ? new Date(value) : value;
  return dateFormatter.format(date);
}

/**
 * Computes line-item discount and net total in whole Rupiah.
 * Always derives discount from pre-discount unitPrice so edits never double-discount.
 */
export function calculateLineTotal(
  unitPrice: number,
  quantity: number,
  discountPercent: number,
): {
  grossTotal: number;
  discountAmount: number;
  lineTotal: number;
} {
  const clampedDiscount = Math.min(100, Math.max(0, discountPercent));
  const grossTotal = Math.round(unitPrice * quantity);
  const discountAmount = Math.round((grossTotal * clampedDiscount) / 100);
  const lineTotal = grossTotal - discountAmount;
  return { grossTotal, discountAmount, lineTotal };
}

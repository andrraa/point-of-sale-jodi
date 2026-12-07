import { formatDateTimeJakarta, formatIdr, formatNumber, type ReceiptPaperWidth } from "@pos/shared";
import { Printer } from "lucide-react";
import { useMemo } from "react";
import { encodeCode128B } from "../lib/code128.js";
import { Button, Dialog } from "./m3/index.js";

export interface ReceiptData {
  store: {
    name: string;
    address: string;
    phone: string;
    receiptPaperWidth: ReceiptPaperWidth;
    receiptFooter: string;
  };
  sale: {
    id: number;
    invoice: string;
    customerName: string;
    cashierName: string;
    paymentType: "cash" | "credit";
    subtotal: number;
    discountTotal: number;
    totalPrice: number;
    totalPayment: number;
    totalDebt: number;
    totalChange: number;
    priorDebtPaid: number;
    status: "paid" | "credit" | "cancelled";
    createdAt: string;
  };
  items: {
    id: number;
    productCodeSnapshot: string;
    productNameSnapshot: string;
    unitPrice: number;
    discountPercent: string;
    discountAmount: number;
    quantity: number;
    lineTotal: number;
  }[];
}

export function ReceiptPrintDialog({
  receipt,
  onClose,
}: {
  receipt: ReceiptData | null;
  onClose: () => void;
}) {
  const barcode = useMemo(
    () => (receipt ? encodeCode128B(receipt.sale.invoice) : null),
    [receipt],
  );

  if (!receipt) return null;

  const is80mm = receipt.store.receiptPaperWidth === "80mm";
  const widthClass = is80mm ? "w-[76mm]" : "w-[54mm]";

  const handlePrint = () => {
    window.print();
  };

  return (
    <>
      {/* Printable Thermal Receipt Surface (only visible in @media print) */}
      <div className="hidden print:block print-receipt-root font-mono text-black bg-white">
        <style>{`@media print { @page { size: ${receipt.store.receiptPaperWidth} auto; margin: 2mm; } }`}</style>
        <div className={`${widthClass} mx-auto text-[11px] leading-tight`}>
          <ReceiptBody receipt={receipt} barcode={barcode} />
        </div>
      </div>

      {/* Screen Preview Dialog */}
      <div className="no-print">
        <Dialog
          open={Boolean(receipt)}
          onClose={onClose}
          title={`Struk ${receipt.sale.invoice}`}
          subtitle={`Format thermal ${receipt.store.receiptPaperWidth}`}
          maxWidthClass="max-w-md"
          actions={
            <>
              <Button variant="text" onClick={onClose}>
                Tutup
              </Button>
              <Button icon={<Printer className="h-4 w-4" />} onClick={handlePrint}>
                Cetak Struk
              </Button>
            </>
          }
        >
          <div className="rounded-2xl bg-white text-black p-4 border border-outline-variant font-mono text-xs leading-snug mx-auto max-w-[320px]">
            <ReceiptBody receipt={receipt} barcode={barcode} />
          </div>
        </Dialog>
      </div>
    </>
  );
}

function ReceiptBody({
  receipt,
  barcode,
}: {
  receipt: ReceiptData;
  barcode: { bars: { x: number; width: number }[]; totalWidth: number } | null;
}) {
  const { store, sale, items } = receipt;

  return (
    <div className="space-y-2">
      <div className="text-center border-b border-dashed border-black pb-2">
        <p className="font-bold text-sm uppercase">{store.name}</p>
        {store.address ? <p>{store.address}</p> : null}
        {store.phone ? <p>Telp: {store.phone}</p> : null}
      </div>

      <div className="border-b border-dashed border-black pb-2 space-y-0.5 text-[11px]">
        <div className="flex justify-between">
          <span>Nota</span>
          <span className="font-bold">{sale.invoice}</span>
        </div>
        <div className="flex justify-between">
          <span>Tanggal</span>
          <span>{formatDateTimeJakarta(sale.createdAt)}</span>
        </div>
        <div className="flex justify-between">
          <span>Kasir</span>
          <span>{sale.cashierName}</span>
        </div>
        <div className="flex justify-between">
          <span>Customer</span>
          <span>{sale.customerName}</span>
        </div>
      </div>

      <div className="border-b border-dashed border-black pb-2 space-y-1.5">
        {items.map((item) => (
          <div key={item.id}>
            <p className="font-medium">{item.productNameSnapshot}</p>
            <div className="flex justify-between">
              <span>
                {formatNumber(item.quantity)} x {formatIdr(item.unitPrice)}
                {Number(item.discountPercent) > 0 ? ` (-${Number(item.discountPercent)}%)` : ""}
              </span>
              <span>{formatIdr(item.lineTotal)}</span>
            </div>
          </div>
        ))}
      </div>

      <div className="space-y-0.5 border-b border-dashed border-black pb-2">
        {sale.discountTotal > 0 ? (
          <>
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span>{formatIdr(sale.subtotal)}</span>
            </div>
            <div className="flex justify-between">
              <span>Diskon</span>
              <span>-{formatIdr(sale.discountTotal)}</span>
            </div>
          </>
        ) : null}
        <div className="flex justify-between font-bold text-sm">
          <span>TOTAL</span>
          <span>{formatIdr(sale.totalPrice)}</span>
        </div>
        {sale.priorDebtPaid > 0 ? (
          <div className="flex justify-between">
            <span>Lunas Piutang Lalu</span>
            <span>{formatIdr(sale.priorDebtPaid)}</span>
          </div>
        ) : null}
        <div className="flex justify-between">
          <span>Bayar ({sale.paymentType === "credit" ? "Hutang" : "Tunai"})</span>
          <span>{formatIdr(sale.totalPayment)}</span>
        </div>
        {sale.totalChange > 0 ? (
          <div className="flex justify-between">
            <span>Kembali</span>
            <span>{formatIdr(sale.totalChange)}</span>
          </div>
        ) : null}
        {sale.totalDebt > 0 ? (
          <div className="flex justify-between font-bold">
            <span>Sisa Hutang</span>
            <span>{formatIdr(sale.totalDebt)}</span>
          </div>
        ) : null}
      </div>

      {barcode ? (
        <div className="flex flex-col items-center pt-1">
          <svg
            viewBox={`0 0 ${barcode.totalWidth} 36`}
            className="w-full max-w-[180px] h-9"
            aria-label={`Barcode ${sale.invoice}`}
          >
            {barcode.bars.map((bar, idx) => (
              <rect key={idx} x={bar.x} y={0} width={bar.width} height={36} fill="#000000" />
            ))}
          </svg>
          <p className="text-[10px] mt-0.5">{sale.invoice}</p>
        </div>
      ) : null}

      {store.receiptFooter ? (
        <p className="text-center text-[10px] pt-1">{store.receiptFooter}</p>
      ) : null}
    </div>
  );
}

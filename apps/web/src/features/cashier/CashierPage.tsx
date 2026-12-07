import { calculateLineTotal, formatDateTimeJakarta, formatIdr, formatNumber } from "@pos/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  Barcode,
  CreditCard,
  Maximize2,
  RotateCcw,
  Search,
  ShoppingCart,
  Trash2,
  Wallet,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Dialog,
  TextField,
  useSnackbar,
} from "../../components/m3/index.js";
import { ReceiptPrintDialog, type ReceiptData } from "../../components/ReceiptPrintView.js";
import { ApiError, apiFetch } from "../../lib/api.js";
import { playBeep } from "../../lib/beep.js";

interface CashierCustomer {
  id: number;
  name: string;
  categoryName: string;
  priceLevel: number | null;
  creditLimit: number;
  isWalkIn: boolean;
}

interface CashierProduct {
  id: number;
  code: string;
  name: string;
  categoryName: string;
  unit: string;
  salePrice1: number;
  salePrice2: number;
  salePrice3: number;
  stockTotal: number;
}

interface CartItem {
  product: CashierProduct;
  quantity: number;
  discountPercent: number;
}

interface DebtResponse {
  totalDebt: number;
  count: number;
  items: { id: number; invoice: string; remainingDebt: number; createdAt: string }[];
}

function getTierPrice(product: CashierProduct, priceLevel: number | null | undefined): number {
  if (priceLevel === 2) return product.salePrice2;
  if (priceLevel === 3) return product.salePrice3;
  return product.salePrice1;
}

export function CashierPage() {
  const { showSnackbar } = useSnackbar();
  const barcodeInputRef = useRef<HTMLInputElement>(null);

  const [customerId, setCustomerId] = useState<number | null>(null);
  const [barcode, setBarcode] = useState("");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [flashRow, setFlashRow] = useState<{ id: number; tick: number } | null>(null);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const [debtOpen, setDebtOpen] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  const [payOpen, setPayOpen] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState("");
  const [payPriorDebt, setPayPriorDebt] = useState(false);
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);

  const bootstrapQuery = useQuery<{
    store: { allowNegativeStock: boolean };
    customers: CashierCustomer[];
  }>({
    queryKey: ["cashier-bootstrap"],
    queryFn: () => apiFetch("/api/cashier/bootstrap"),
  });

  const customers = bootstrapQuery.data?.customers ?? [];
  const activeCustomer = useMemo(
    () => customers.find((c) => c.id === customerId) ?? customers[0] ?? null,
    [customers, customerId],
  );

  useEffect(() => {
    if (!customerId && customers[0]) {
      setCustomerId(customers[0].id);
    }
  }, [customerId, customers]);

  const debtQuery = useQuery<DebtResponse>({
    queryKey: ["cashier-debt", activeCustomer?.id],
    queryFn: () => apiFetch(`/api/cashier/customers/${activeCustomer!.id}/debt`),
    enabled: Boolean(activeCustomer && !activeCustomer.isWalkIn),
  });

  const searchProductsQuery = useQuery<{ items: CashierProduct[] }>({
    queryKey: ["cashier-search", searchQuery],
    queryFn: () => apiFetch(`/api/cashier/products?q=${encodeURIComponent(searchQuery)}`),
    enabled: searchOpen,
  });

  const priceLevel = activeCustomer?.priceLevel ?? 1;

  const cartLines = useMemo(() => {
    return cart.map((entry) => {
      const unitPrice = getTierPrice(entry.product, priceLevel);
      const calc = calculateLineTotal(unitPrice, entry.quantity, entry.discountPercent);
      return { ...entry, unitPrice, ...calc };
    });
  }, [cart, priceLevel]);

  const totals = useMemo(() => {
    let subtotal = 0;
    let discountTotal = 0;
    let netTotal = 0;
    for (const line of cartLines) {
      subtotal += line.grossTotal;
      discountTotal += line.discountAmount;
      netTotal += line.lineTotal;
    }
    return { subtotal, discountTotal, netTotal };
  }, [cartLines]);

  const priorDebt = activeCustomer?.isWalkIn ? 0 : (debtQuery.data?.totalDebt ?? 0);

  const addProductToCart = useCallback(
    (product: CashierProduct) => {
      setCart((prev) => {
        const idx = prev.findIndex((i) => i.product.id === product.id);
        if (idx >= 0) {
          return prev.map((item, i) =>
            i === idx ? { ...item, product, quantity: item.quantity + 1 } : item,
          );
        }
        return [...prev, { product, quantity: 1, discountPercent: 0 }];
      });
      setFlashRow((prev) => ({ id: product.id, tick: (prev?.tick ?? 0) + 1 }));
      playBeep("success");
    },
    [],
  );

  const handleBarcodeSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const code = barcode.trim();
    if (!code) {
      setSearchOpen(true);
      return;
    }
    try {
      const res = await apiFetch<{ item: CashierProduct }>(
        `/api/cashier/products?code=${encodeURIComponent(code)}`,
      );
      addProductToCart(res.item);
      setBarcode("");
      barcodeInputRef.current?.focus();
    } catch (err) {
      playBeep("error");
      showSnackbar(err instanceof ApiError ? err.message : "Barang tidak ditemukan.", "error");
      barcodeInputRef.current?.select();
    }
  };

  const openPayDialog = useCallback(() => {
    if (cart.length === 0) {
      showSnackbar("Keranjang masih kosong.", "error");
      return;
    }
    setPayPriorDebt(false);
    setPaymentAmount(String(totals.netTotal));
    setPayOpen(true);
  }, [cart.length, totals.netTotal, showSnackbar]);

  // Keyboard shortcuts matching legacy POS (F1-F6, Ctrl+Enter)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F1") {
        e.preventDefault();
        if (!document.fullscreenElement) {
          void document.documentElement.requestFullscreen?.();
        } else {
          void document.exitFullscreen?.();
        }
      } else if (e.key === "F2") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (e.key === "F3") {
        e.preventDefault();
        barcodeInputRef.current?.focus();
      } else if (e.key === "F4") {
        e.preventDefault();
        if (activeCustomer && !activeCustomer.isWalkIn) {
          setDebtOpen(true);
        } else {
          showSnackbar("Customer Umum tidak memiliki catatan piutang.");
        }
      } else if (e.key === "F5") {
        e.preventDefault();
        if (cart.length > 0) setResetConfirmOpen(true);
      } else if (e.key === "F6" || (e.ctrlKey && e.key === "Enter")) {
        e.preventDefault();
        openPayDialog();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeCustomer, cart.length, openPayDialog, showSnackbar]);

  const checkoutMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ receipt: ReceiptData }>("/api/cashier/checkout", {
        method: "POST",
        body: {
          customerId: activeCustomer!.id,
          items: cart.map((item) => ({
            productId: item.product.id,
            quantity: item.quantity,
            discountPercent: item.discountPercent,
          })),
          paymentAmount: Number(paymentAmount) || 0,
          payPriorDebt,
        },
      }),
    onSuccess: (data) => {
      playBeep("success");
      setPayOpen(false);
      setCart([]);
      setReceipt(data.receipt);
      void debtQuery.refetch();
      showSnackbar(`Transaksi ${data.receipt.sale.invoice} berhasil disimpan.`);
    },
    onError: (err) => {
      playBeep("error");
      showSnackbar(err instanceof ApiError ? err.message : "Checkout gagal diproses.", "error");
    },
  });

  const payNum = Number(paymentAmount) || 0;
  const targetDue = payPriorDebt ? totals.netTotal + priorDebt : totals.netTotal;
  const previewChange = Math.max(0, payNum - targetDue);
  const previewDebt = Math.max(0, targetDue - payNum);

  return (
    <div className="space-y-4">
      {/* Shortcut Bar & Customer Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs font-medium text-on-surface-variant" htmlFor="cashier-customer">
            Customer:
          </label>
          <select
            id="cashier-customer"
            value={activeCustomer?.id ?? ""}
            onChange={(e) => setCustomerId(Number(e.target.value))}
            className="h-10 rounded-full border border-outline-variant bg-surface-container-lowest px-4 text-sm font-medium text-on-surface"
          >
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.categoryName})
              </option>
            ))}
          </select>
          <Badge tone="primary">Tier Harga {priceLevel}</Badge>
          {priorDebt > 0 ? (
            <button
              type="button"
              onClick={() => setDebtOpen(true)}
              className="cursor-pointer"
              title="Lihat detail piutang (F4)"
            >
              <Badge tone="warning">Piutang: {formatIdr(priorDebt)}</Badge>
            </button>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <Button
            variant="outlined"
            size="sm"
            icon={<Search className="h-3.5 w-3.5" />}
            onClick={() => setSearchOpen(true)}
          >
            Cari (F2)
          </Button>
          {activeCustomer && !activeCustomer.isWalkIn ? (
            <Button
              variant="outlined"
              size="sm"
              icon={<Wallet className="h-3.5 w-3.5" />}
              onClick={() => setDebtOpen(true)}
            >
              Piutang (F4)
            </Button>
          ) : null}
          <Button
            variant="outlined"
            size="sm"
            icon={<RotateCcw className="h-3.5 w-3.5" />}
            disabled={cart.length === 0}
            onClick={() => setResetConfirmOpen(true)}
          >
            Reset (F5)
          </Button>
          <Button
            variant="text"
            size="sm"
            icon={<Maximize2 className="h-3.5 w-3.5" />}
            onClick={() => {
              if (!document.fullscreenElement) void document.documentElement.requestFullscreen?.();
              else void document.exitFullscreen?.();
            }}
          >
            F1
          </Button>
        </div>
      </div>

      {/* Main 2-column POS Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start no-print">
        {/* Left: Barcode Scan + Cart Table */}
        <div className="xl:col-span-8 space-y-3">
          <Card variant="outlined" className="p-3">
            <form onSubmit={handleBarcodeSubmit} className="flex items-center gap-2">
              <div className="relative flex-1">
                <Barcode className="h-5 w-5 text-primary absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  ref={barcodeInputRef}
                  type="text"
                  autoFocus
                  value={barcode}
                  onChange={(e) => setBarcode(e.target.value)}
                  placeholder="Scan barcode lalu Enter (kosong + Enter untuk cari barang)..."
                  className="h-12 w-full rounded-xl border border-outline-variant bg-surface-container-lowest pl-11 pr-4 text-sm font-mono focus:border-primary focus:outline-none"
                />
              </div>
              <Button type="submit" size="lg">
                Tambah
              </Button>
            </form>
          </Card>

          <Card variant="outlined" className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="bg-surface-container-low border-b border-outline-variant/70 text-left text-xs font-medium text-on-surface-variant">
                    <th className="px-4 py-3">Barang</th>
                    <th className="px-3 py-3 text-right">Harga</th>
                    <th className="px-3 py-3 text-center w-24">Qty</th>
                    <th className="px-3 py-3 text-center w-24">Diskon %</th>
                    <th className="px-4 py-3 text-right">Subtotal</th>
                    <th className="px-2 py-3 w-12" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/50">
                  {cartLines.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-6 py-16 text-center text-on-surface-variant">
                        <ShoppingCart className="h-8 w-8 mx-auto mb-2 opacity-40" />
                        <p className="text-sm font-medium text-on-surface">Keranjang kosong</p>
                        <p className="text-xs mt-1">
                          Scan barcode di atas atau tekan <kbd className="font-mono">F2</kbd> untuk
                          mencari barang.
                        </p>
                      </td>
                    </tr>
                  ) : (
                    cartLines.map((line) => (
                      <tr
                        key={
                          flashRow?.id === line.product.id
                            ? `${line.product.id}-${flashRow.tick}`
                            : line.product.id
                        }
                        className={`hover:bg-surface-container-low/60 transition-colors duration-150 ${
                          flashRow?.id === line.product.id ? "m3-row-flash" : ""
                        }`}
                      >
                        <td className="px-4 py-3">
                          <p className="font-medium text-on-surface">{line.product.name}</p>
                          <p className="font-mono text-xs text-on-surface-variant">
                            {line.product.code} &middot; Stok: {line.product.stockTotal}
                          </p>
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums">
                          {formatIdr(line.unitPrice)}
                        </td>
                        <td className="px-3 py-3 text-center">
                          <input
                            type="number"
                            min={1}
                            aria-label={`Qty ${line.product.name}`}
                            value={line.quantity}
                            onChange={(e) => {
                              const nextQty = Math.max(1, Number(e.target.value) || 1);
                              setCart((prev) =>
                                prev.map((i) =>
                                  i.product.id === line.product.id ? { ...i, quantity: nextQty } : i,
                                ),
                              );
                            }}
                            className="h-9 w-20 rounded-lg border border-outline-variant bg-surface-container-lowest px-2 text-center tabular-nums"
                          />
                        </td>
                        <td className="px-3 py-3 text-center">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            step="0.5"
                            aria-label={`Diskon ${line.product.name}`}
                            value={line.discountPercent}
                            onChange={(e) => {
                              const nextDisc = Math.min(100, Math.max(0, Number(e.target.value) || 0));
                              setCart((prev) =>
                                prev.map((i) =>
                                  i.product.id === line.product.id
                                    ? { ...i, discountPercent: nextDisc }
                                    : i,
                                ),
                              );
                            }}
                            className="h-9 w-20 rounded-lg border border-outline-variant bg-surface-container-lowest px-2 text-center tabular-nums"
                          />
                        </td>
                        <td className="px-4 py-3 text-right font-medium tabular-nums">
                          {formatIdr(line.lineTotal)}
                        </td>
                        <td className="px-2 py-3 text-center">
                          <button
                            type="button"
                            aria-label={`Hapus ${line.product.name}`}
                            onClick={() =>
                              setCart((prev) => prev.filter((i) => i.product.id !== line.product.id))
                            }
                            className="flex h-8 w-8 items-center justify-center rounded-full text-error hover:bg-error/10 cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>

        {/* Right: Order Summary & Pay CTA */}
        <Card variant="elevated" className="xl:col-span-4 p-5 space-y-5 sticky top-20">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-on-surface-variant">
              Ringkasan Belanja
            </p>
            <p className="mt-2 text-3xl font-bold text-primary tabular-nums">
              {formatIdr(totals.netTotal)}
            </p>
          </div>

          <div className="space-y-2 text-sm border-y border-outline-variant/60 py-4">
            <div className="flex justify-between">
              <span className="text-on-surface-variant">Jumlah Item</span>
              <span className="tabular-nums font-medium">
                {formatNumber(cart.reduce((s, i) => s + i.quantity, 0))} pcs ({cart.length} SKU)
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-on-surface-variant">Subtotal</span>
              <span className="tabular-nums">{formatIdr(totals.subtotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-on-surface-variant">Total Diskon</span>
              <span className="tabular-nums text-success">-{formatIdr(totals.discountTotal)}</span>
            </div>
            {priorDebt > 0 ? (
              <div className="flex justify-between text-warning font-medium">
                <span>Piutang Sebelumnya</span>
                <span className="tabular-nums">{formatIdr(priorDebt)}</span>
              </div>
            ) : null}
          </div>

          <Button
            size="lg"
            className="w-full"
            disabled={cart.length === 0}
            icon={<CreditCard className="h-5 w-5" />}
            onClick={openPayDialog}
          >
            Bayar Sekarang (F6 / Ctrl+Enter)
          </Button>
        </Card>
      </div>

      {/* Product Search Modal (F2) */}
      <Dialog
        open={searchOpen}
        onClose={() => {
          setSearchOpen(false);
          barcodeInputRef.current?.focus();
        }}
        title="Cari Barang"
        subtitle="Klik barang untuk menambahkan ke keranjang kasir."
        maxWidthClass="max-w-2xl"
      >
        <div className="space-y-3">
          <input
            type="search"
            autoFocus
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Ketik kode barcode atau nama barang..."
            className="h-11 w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-4 text-sm focus:border-primary focus:outline-none"
          />

          <div className="divide-y divide-outline-variant/50 rounded-2xl border border-outline-variant overflow-hidden max-h-80 overflow-y-auto">
            {(searchProductsQuery.data?.items ?? []).length === 0 ? (
              <p className="p-6 text-center text-sm text-on-surface-variant">
                {searchProductsQuery.isLoading ? "Mencari barang..." : "Barang tidak ditemukan."}
              </p>
            ) : (
              (searchProductsQuery.data?.items ?? []).map((prod) => (
                <button
                  key={prod.id}
                  type="button"
                  onClick={() => {
                    addProductToCart(prod);
                    setSearchOpen(false);
                    barcodeInputRef.current?.focus();
                  }}
                  className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left bg-surface-container-lowest hover:bg-surface-container-low cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-on-surface truncate">{prod.name}</p>
                    <p className="font-mono text-xs text-on-surface-variant">
                      {prod.code} &middot; {prod.categoryName} &middot; Stok: {prod.stockTotal}
                    </p>
                  </div>
                  <span className="font-medium text-sm text-primary tabular-nums shrink-0">
                    {formatIdr(getTierPrice(prod, priceLevel))}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      </Dialog>

      {/* Customer Debt Modal (F4) */}
      <Dialog
        open={debtOpen}
        onClose={() => setDebtOpen(false)}
        title={`Piutang ${activeCustomer?.name ?? ""}`}
        maxWidthClass="max-w-lg"
      >
        {(debtQuery.data?.items ?? []).length === 0 ? (
          <p className="text-sm text-on-surface-variant">Tidak ada piutang yang belum lunas.</p>
        ) : (
          <div className="space-y-2">
            {(debtQuery.data?.items ?? []).map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between rounded-xl bg-surface-container-low px-4 py-3 text-sm"
              >
                <div>
                  <p className="font-mono font-medium">{item.invoice}</p>
                  <p className="text-xs text-on-surface-variant">{formatDateTimeJakarta(item.createdAt)}</p>
                </div>
                <span className="font-medium text-warning tabular-nums">
                  {formatIdr(item.remainingDebt)}
                </span>
              </div>
            ))}
            <div className="flex justify-between pt-3 border-t border-outline-variant/60 font-medium text-sm">
              <span>Total Piutang Belum Lunas</span>
              <span className="tabular-nums text-warning">{formatIdr(priorDebt)}</span>
            </div>
          </div>
        )}
      </Dialog>

      {/* Checkout / Payment Dialog (F6) */}
      <Dialog
        open={payOpen}
        onClose={() => setPayOpen(false)}
        title="Pembayaran Transaksi"
        subtitle={`Customer: ${activeCustomer?.name ?? "-"}`}
        maxWidthClass="max-w-md"
        actions={
          <>
            <Button variant="text" onClick={() => setPayOpen(false)}>
              Batal
            </Button>
            <Button
              type="submit"
              form="checkout-pay-form"
              loading={checkoutMutation.isPending}
            >
              Selesaikan & Cetak Struk
            </Button>
          </>
        }
      >
        <form
          id="checkout-pay-form"
          onSubmit={(e) => {
            e.preventDefault();
            checkoutMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="rounded-2xl bg-primary-container/50 p-4 flex items-center justify-between">
            <span className="text-sm font-medium text-on-primary-container">Total Tagihan</span>
            <span className="text-2xl font-bold text-on-primary-container tabular-nums">
              {formatIdr(targetDue)}
            </span>
          </div>

          {priorDebt > 0 ? (
            <label className="flex items-start gap-2.5 rounded-xl bg-warning-container/60 p-3 text-xs text-on-warning-container cursor-pointer">
              <input
                type="checkbox"
                checked={payPriorDebt}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setPayPriorDebt(checked);
                  setPaymentAmount(String(checked ? totals.netTotal + priorDebt : totals.netTotal));
                }}
                className="mt-0.5 accent-primary"
              />
              <span>
                Sekalian lunasi piutang sebelumnya sebesar{" "}
                <strong>{formatIdr(priorDebt)}</strong> (total bayar minimal{" "}
                <strong>{formatIdr(totals.netTotal + priorDebt)}</strong>).
              </span>
            </label>
          ) : null}

          <TextField
            label="Nominal Bayar (Rp)"
            type="number"
            min={0}
            required
            autoFocus
            value={paymentAmount}
            onChange={(e) => setPaymentAmount(e.target.value)}
          />

          <div className="flex flex-wrap gap-1.5">
            {[targetDue, 50000, 100000, 200000].map((preset, idx) => (
              <Button
                key={idx}
                size="sm"
                variant="tonal"
                onClick={() => setPaymentAmount(String(preset))}
              >
                {idx === 0 ? "Uang Pas" : formatIdr(preset)}
              </Button>
            ))}
          </div>

          <div className="rounded-xl bg-surface-container-low p-3.5 text-sm space-y-1">
            {previewDebt > 0 ? (
              <div className="flex justify-between font-medium text-warning">
                <span>Dicatat sebagai Hutang</span>
                <span className="tabular-nums">{formatIdr(previewDebt)}</span>
              </div>
            ) : (
              <div className="flex justify-between font-medium text-success">
                <span>Kembalian</span>
                <span className="tabular-nums">{formatIdr(previewChange)}</span>
              </div>
            )}
          </div>
        </form>
      </Dialog>

      <ConfirmDialog
        open={resetConfirmOpen}
        onClose={() => setResetConfirmOpen(false)}
        onConfirm={() => {
          setCart([]);
          setResetConfirmOpen(false);
          barcodeInputRef.current?.focus();
        }}
        confirmLabel="Kosongkan Keranjang"
        title="Reset Keranjang?"
        description="Semua barang di keranjang saat ini akan dihapus."
      />

      <ReceiptPrintDialog
        receipt={receipt}
        onClose={() => {
          setReceipt(null);
          barcodeInputRef.current?.focus();
        }}
      />
    </div>
  );
}

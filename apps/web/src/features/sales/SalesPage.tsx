import { formatDateTimeJakarta, formatIdr, formatNumber } from "@pos/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, Eye, Printer, Search, Trash2 } from "lucide-react";
import { useState } from "react";
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  DataTable,
  Dialog,
  useSnackbar,
} from "../../components/m3/index.js";
import { ReceiptPrintDialog, type ReceiptData } from "../../components/ReceiptPrintView.js";
import { ApiError, apiFetch } from "../../lib/api.js";

interface SaleRow {
  id: number;
  invoice: string;
  customerName: string;
  cashierName: string;
  paymentType: "cash" | "credit";
  totalPrice: number;
  totalPayment: number;
  totalDebt: number;
  status: "paid" | "credit" | "cancelled";
  createdAt: string;
}

interface SalesResponse {
  items: SaleRow[];
  total: number;
  summary: { totalCount: number; totalRevenue: number; totalDebt: number };
}

export function SalesPage() {
  const queryClient = useQueryClient();
  const { showSnackbar } = useSnackbar();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [status, setStatus] = useState("");

  const [receipt, setReceipt] = useState<ReceiptData | null>(null);
  const [editSaleId, setEditSaleId] = useState<number | null>(null);
  const [cancelTarget, setCancelTarget] = useState<SaleRow | null>(null);

  const params = new URLSearchParams({ page: String(page), pageSize: "15" });
  if (search) params.set("search", search);
  if (from) params.set("from", from);
  if (to) params.set("to", to);
  if (status) params.set("status", status);

  const listQuery = useQuery<SalesResponse>({
    queryKey: ["sales", params.toString()],
    queryFn: () => apiFetch(`/api/sales?${params.toString()}`),
  });

  const detailQuery = useQuery<{ receipt: ReceiptData }>({
    queryKey: ["sale-receipt", editSaleId],
    queryFn: () => apiFetch(`/api/sales/${editSaleId}/receipt`),
    enabled: Boolean(editSaleId),
  });

  const openReceipt = async (id: number) => {
    try {
      const res = await apiFetch<{ receipt: ReceiptData }>(`/api/sales/${id}/receipt`);
      setReceipt(res.receipt);
    } catch (err) {
      showSnackbar(err instanceof ApiError ? err.message : "Gagal memuat struk.", "error");
    }
  };

  const updateItemMutation = useMutation({
    mutationFn: ({
      saleId,
      itemId,
      quantity,
      discountPercent,
    }: {
      saleId: number;
      itemId: number;
      quantity: number;
      discountPercent: number;
    }) =>
      apiFetch(`/api/sales/${saleId}/items/${itemId}`, {
        method: "PATCH",
        body: { quantity, discountPercent },
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["sale-receipt", editSaleId] });
      await queryClient.invalidateQueries({ queryKey: ["sales"] });
      await queryClient.invalidateQueries({ queryKey: ["products"] });
      showSnackbar("Item penjualan diperbarui dan stok disesuaikan.");
    },
    onError: (err) => {
      showSnackbar(err instanceof ApiError ? err.message : "Gagal memperbarui item.", "error");
    },
  });

  const deleteItemMutation = useMutation({
    mutationFn: ({ saleId, itemId }: { saleId: number; itemId: number }) =>
      apiFetch(`/api/sales/${saleId}/items/${itemId}`, { method: "DELETE" }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["sale-receipt", editSaleId] });
      await queryClient.invalidateQueries({ queryKey: ["sales"] });
      await queryClient.invalidateQueries({ queryKey: ["products"] });
      showSnackbar("Item dihapus dan stok dikembalikan.");
    },
    onError: (err) => {
      showSnackbar(err instanceof ApiError ? err.message : "Gagal menghapus item.", "error");
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/sales/${id}/cancel`, { method: "POST" }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["sales"] });
      await queryClient.invalidateQueries({ queryKey: ["products"] });
      await queryClient.invalidateQueries({ queryKey: ["customers"] });
      setCancelTarget(null);
      showSnackbar("Transaksi dibatalkan dan seluruh stok dikembalikan.");
    },
    onError: (err) => {
      showSnackbar(err instanceof ApiError ? err.message : "Gagal membatalkan transaksi.", "error");
    },
  });

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 no-print">
        <Card variant="filled" className="p-4">
          <p className="text-xs text-on-surface-variant">Jumlah Transaksi</p>
          <p className="mt-1 text-xl font-medium tabular-nums">
            {formatNumber(listQuery.data?.summary.totalCount ?? 0)}
          </p>
        </Card>
        <Card variant="filled" className="p-4">
          <p className="text-xs text-on-surface-variant">Total Omzet (Aktif)</p>
          <p className="mt-1 text-xl font-medium tabular-nums text-primary">
            {formatIdr(listQuery.data?.summary.totalRevenue ?? 0)}
          </p>
        </Card>
        <Card variant="filled" className="p-4">
          <p className="text-xs text-on-surface-variant">Total Piutang Belum Lunas</p>
          <p className="mt-1 text-xl font-medium tabular-nums text-warning">
            {formatIdr(listQuery.data?.summary.totalDebt ?? 0)}
          </p>
        </Card>
      </div>

      <div className="flex flex-wrap items-center gap-2 no-print">
        <div className="relative w-full sm:w-64">
          <Search className="h-4 w-4 text-on-surface-variant absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Cari no. nota atau customer..."
            className="h-10 w-full rounded-full border border-outline-variant bg-surface-container-lowest pl-10 pr-4 text-sm focus:border-primary focus:outline-none"
          />
        </div>
        <select
          aria-label="Filter status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
          className="h-10 rounded-full border border-outline-variant bg-surface-container-lowest px-3.5 text-xs"
        >
          <option value="">Semua Status</option>
          <option value="paid">Lunas</option>
          <option value="credit">Hutang</option>
          <option value="cancelled">Dibatalkan</option>
        </select>
        <input
          type="date"
          aria-label="Dari tanggal"
          value={from}
          onChange={(e) => {
            setFrom(e.target.value);
            setPage(1);
          }}
          className="h-10 rounded-full border border-outline-variant bg-surface-container-lowest px-3.5 text-xs"
        />
        <input
          type="date"
          aria-label="Sampai tanggal"
          value={to}
          onChange={(e) => {
            setTo(e.target.value);
            setPage(1);
          }}
          className="h-10 rounded-full border border-outline-variant bg-surface-container-lowest px-3.5 text-xs"
        />
      </div>

      <div className="no-print">
        <DataTable
          loading={listQuery.isLoading}
          rows={listQuery.data?.items ?? []}
          rowKey={(r) => r.id}
          page={page}
          pageSize={15}
          total={listQuery.data?.total ?? 0}
          onPageChange={setPage}
          emptyTitle="Belum ada transaksi penjualan"
          columns={[
            {
              key: "date",
              header: "Waktu",
              render: (r) => <span className="text-xs whitespace-nowrap">{formatDateTimeJakarta(r.createdAt)}</span>,
            },
            { key: "invoice", header: "No. Nota", render: (r) => <span className="font-mono text-xs font-medium">{r.invoice}</span> },
            { key: "customer", header: "Customer", render: (r) => r.customerName },
            { key: "cashier", header: "Kasir", render: (r) => r.cashierName },
            { key: "total", header: "Total", align: "right", render: (r) => <span className="font-medium">{formatIdr(r.totalPrice)}</span> },
            {
              key: "status",
              header: "Status",
              render: (r) => (
                <Badge
                  tone={
                    r.status === "paid" ? "success" : r.status === "credit" ? "warning" : "error"
                  }
                >
                  {r.status === "paid"
                    ? "Lunas"
                    : r.status === "credit"
                      ? `Hutang (${formatIdr(r.totalDebt)})`
                      : "Batal"}
                </Badge>
              ),
            },
            {
              key: "actions",
              header: "Aksi",
              align: "right",
              render: (r) => (
                <div className="inline-flex gap-1">
                  <Button
                    variant="text"
                    size="sm"
                    onClick={() => void openReceipt(r.id)}
                    icon={<Printer className="h-3.5 w-3.5" />}
                  >
                    Struk
                  </Button>
                  {r.status !== "cancelled" ? (
                    <>
                      <Button
                        variant="text"
                        size="sm"
                        onClick={() => setEditSaleId(r.id)}
                        icon={<Eye className="h-3.5 w-3.5" />}
                      >
                        Ubah
                      </Button>
                      <Button
                        variant="text"
                        size="sm"
                        className="text-error hover:bg-error/10"
                        onClick={() => setCancelTarget(r)}
                        icon={<Ban className="h-3.5 w-3.5" />}
                      >
                        Batal
                      </Button>
                    </>
                  ) : null}
                </div>
              ),
            },
          ]}
        />
      </div>

      {/* Edit Sale Items Dialog */}
      <Dialog
        open={Boolean(editSaleId)}
        onClose={() => setEditSaleId(null)}
        title={`Edit Item Nota ${detailQuery.data?.receipt.sale.invoice ?? ""}`}
        maxWidthClass="max-w-3xl"
      >
        {detailQuery.isLoading ? (
          <div className="h-32 rounded-xl bg-surface-container animate-pulse" />
        ) : (
          <div className="space-y-3">
            {(detailQuery.data?.receipt.items ?? []).map((item) => (
              <SaleItemEditorRow
                key={item.id}
                item={item}
                busy={updateItemMutation.isPending || deleteItemMutation.isPending}
                onSave={(quantity, discountPercent) =>
                  editSaleId &&
                  updateItemMutation.mutate({ saleId: editSaleId, itemId: item.id, quantity, discountPercent })
                }
                onDelete={() =>
                  editSaleId && deleteItemMutation.mutate({ saleId: editSaleId, itemId: item.id })
                }
              />
            ))}
            <div className="flex justify-between pt-3 border-t border-outline-variant/60 text-sm font-medium">
              <span>Total Nota</span>
              <span className="tabular-nums">
                {formatIdr(detailQuery.data?.receipt.sale.totalPrice ?? 0)}
              </span>
            </div>
          </div>
        )}
      </Dialog>

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        onConfirm={() => cancelTarget && cancelMutation.mutate(cancelTarget.id)}
        loading={cancelMutation.isPending}
        confirmLabel="Batalkan Transaksi"
        title="Batalkan Transaksi Penjualan?"
        description={`Nota "${cancelTarget?.invoice ?? ""}" akan dibatalkan, seluruh stok barang dikembalikan, dan piutang terkait dihapus.`}
      />

      <ReceiptPrintDialog receipt={receipt} onClose={() => setReceipt(null)} />
    </div>
  );
}

function SaleItemEditorRow({
  item,
  busy,
  onSave,
  onDelete,
}: {
  item: ReceiptData["items"][number];
  busy: boolean;
  onSave: (quantity: number, discountPercent: number) => void;
  onDelete: () => void;
}) {
  const [qty, setQty] = useState(String(item.quantity));
  const [disc, setDisc] = useState(String(Number(item.discountPercent)));
  const dirty = Number(qty) !== item.quantity || Number(disc) !== Number(item.discountPercent);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-surface-container-low p-3">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium truncate">{item.productNameSnapshot}</p>
        <p className="text-xs text-on-surface-variant tabular-nums">
          {formatIdr(item.unitPrice)} / pcs &middot; Subtotal: {formatIdr(item.lineTotal)}
        </p>
      </div>
      <div className="flex items-center gap-2">
        <input
          type="number"
          min={1}
          aria-label="Qty"
          value={qty}
          onChange={(e) => setQty(e.target.value)}
          className="h-9 w-20 rounded-lg border border-outline-variant bg-surface-container-lowest px-2 text-right text-sm tabular-nums"
        />
        <input
          type="number"
          min={0}
          max={100}
          step="0.5"
          aria-label="Diskon %"
          value={disc}
          onChange={(e) => setDisc(e.target.value)}
          className="h-9 w-20 rounded-lg border border-outline-variant bg-surface-container-lowest px-2 text-right text-sm tabular-nums"
        />
        {dirty ? (
          <Button
            size="sm"
            variant="tonal"
            disabled={busy}
            onClick={() => onSave(Number(qty) || 1, Number(disc) || 0)}
          >
            Simpan
          </Button>
        ) : null}
        <button
          type="button"
          disabled={busy}
          onClick={onDelete}
          aria-label="Hapus item"
          className="flex h-9 w-9 items-center justify-center rounded-full text-error hover:bg-error/10 cursor-pointer"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

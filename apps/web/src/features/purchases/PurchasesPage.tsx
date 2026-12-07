import { formatDateTimeJakarta, formatIdr, formatNumber } from "@pos/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, Plus, Search, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import {
  Button,
  Card,
  ConfirmDialog,
  DataTable,
  Dialog,
  SelectField,
  TextField,
  useSnackbar,
} from "../../components/m3/index.js";
import { ApiError, apiFetch } from "../../lib/api.js";

interface PurchaseRow {
  id: number;
  invoice: string;
  supplierId: number;
  supplierName: string;
  regionName: string | null;
  userName: string;
  totalAmount: number;
  description: string;
  createdAt: string;
}

interface PurchaseItemRow {
  id: number;
  productId: number;
  productCodeSnapshot: string;
  productNameSnapshot: string;
  costPrice: number;
  quantity: number;
  lineTotal: number;
}

interface PurchaseListResponse {
  items: PurchaseRow[];
  total: number;
  summary: { totalCount: number; totalAmount: number };
}

interface SupplierOption {
  id: number;
  name: string;
  regionId: number | null;
}

interface ProductOption {
  id: number;
  code: string;
  name: string;
  purchasePrice: number;
  stockTotal: number;
}

interface DraftLine {
  productId: string;
  quantity: string;
  costPrice: string;
}

export function PurchasesPage() {
  const queryClient = useQueryClient();
  const { showSnackbar } = useSnackbar();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const [createOpen, setCreateOpen] = useState(false);
  const [invoice, setInvoice] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const [regionId, setRegionId] = useState<number | null>(null);
  const [description, setDescription] = useState("");
  const [lines, setLines] = useState<DraftLine[]>([{ productId: "", quantity: "1", costPrice: "0" }]);

  const [detailId, setDetailId] = useState<number | null>(null);
  const [cancelTarget, setCancelTarget] = useState<PurchaseRow | null>(null);

  const params = new URLSearchParams({ page: String(page), pageSize: "15" });
  if (search) params.set("search", search);
  if (from) params.set("from", from);
  if (to) params.set("to", to);

  const listQuery = useQuery<PurchaseListResponse>({
    queryKey: ["purchases", params.toString()],
    queryFn: () => apiFetch(`/api/purchases?${params.toString()}`),
  });

  const suppliersQuery = useQuery<{ items: SupplierOption[] }>({
    queryKey: ["suppliers", "all"],
    queryFn: () => apiFetch("/api/suppliers?all=true"),
    enabled: createOpen,
  });

  const productsQuery = useQuery<{ items: ProductOption[] }>({
    queryKey: ["products", "purchase-picker"],
    queryFn: () => apiFetch("/api/products?page=1&pageSize=100"),
    enabled: createOpen,
  });

  const detailQuery = useQuery<{ item: PurchaseRow; items: PurchaseItemRow[] }>({
    queryKey: ["purchase-detail", detailId],
    queryFn: () => apiFetch(`/api/purchases/${detailId}`),
    enabled: Boolean(detailId),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch("/api/purchases", {
        method: "POST",
        body: {
          invoice: invoice.trim(),
          supplierId: Number(supplierId),
          regionId,
          description: description.trim(),
          items: lines
            .filter((l) => l.productId)
            .map((l) => ({
              productId: Number(l.productId),
              quantity: Number(l.quantity) || 1,
              costPrice: Number(l.costPrice) || 0,
            })),
        },
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["purchases"] });
      await queryClient.invalidateQueries({ queryKey: ["products"] });
      await queryClient.invalidateQueries({ queryKey: ["stock-logs"] });
      setCreateOpen(false);
      setInvoice("");
      setSupplierId("");
      setRegionId(null);
      setDescription("");
      setLines([{ productId: "", quantity: "1", costPrice: "0" }]);
      showSnackbar("Faktur pembelian disimpan dan stok otomatis bertambah.");
    },
    onError: (err) => {
      showSnackbar(err instanceof ApiError ? err.message : "Gagal menyimpan pembelian.", "error");
    },
  });

  const updateLineMutation = useMutation({
    mutationFn: ({ purchaseId, itemId, quantity, costPrice }: { purchaseId: number; itemId: number; quantity: number; costPrice: number }) =>
      apiFetch(`/api/purchases/${purchaseId}/items/${itemId}`, {
        method: "PATCH",
        body: { quantity, costPrice },
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["purchase-detail", detailId] });
      await queryClient.invalidateQueries({ queryKey: ["purchases"] });
      await queryClient.invalidateQueries({ queryKey: ["products"] });
      showSnackbar("Item pembelian diperbarui.");
    },
    onError: (err) => {
      showSnackbar(err instanceof ApiError ? err.message : "Gagal memperbarui item.", "error");
    },
  });

  const deleteLineMutation = useMutation({
    mutationFn: ({ purchaseId, itemId }: { purchaseId: number; itemId: number }) =>
      apiFetch(`/api/purchases/${purchaseId}/items/${itemId}`, { method: "DELETE" }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["purchase-detail", detailId] });
      await queryClient.invalidateQueries({ queryKey: ["purchases"] });
      await queryClient.invalidateQueries({ queryKey: ["products"] });
      showSnackbar("Item dihapus dan stok disesuaikan.");
    },
    onError: (err) => {
      showSnackbar(err instanceof ApiError ? err.message : "Gagal menghapus item.", "error");
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/purchases/${id}`, { method: "DELETE" }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["purchases"] });
      await queryClient.invalidateQueries({ queryKey: ["products"] });
      await queryClient.invalidateQueries({ queryKey: ["stock-logs"] });
      setCancelTarget(null);
      if (detailId === cancelTarget?.id) setDetailId(null);
      showSnackbar("Faktur pembelian dibatalkan dan stok dikembalikan.");
    },
    onError: (err) => {
      showSnackbar(err instanceof ApiError ? err.message : "Gagal membatalkan pembelian.", "error");
    },
  });

  const handleSelectProduct = (index: number, nextProductId: string) => {
    const product = productsQuery.data?.items.find((p) => String(p.id) === nextProductId);
    setLines((prev) =>
      prev.map((line, i) =>
        i === index
          ? {
              ...line,
              productId: nextProductId,
              costPrice: product ? String(product.purchasePrice) : line.costPrice,
            }
          : line,
      ),
    );
  };

  const draftTotal = lines.reduce(
    (sum, l) => sum + (Number(l.quantity) || 0) * (Number(l.costPrice) || 0),
    0,
  );

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    createMutation.mutate();
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card variant="filled" className="p-4">
          <p className="text-xs text-on-surface-variant">Total Faktur</p>
          <p className="mt-1 text-xl font-medium tabular-nums">
            {formatNumber(listQuery.data?.summary.totalCount ?? 0)}
          </p>
        </Card>
        <Card variant="filled" className="p-4">
          <p className="text-xs text-on-surface-variant">Total Nilai Pembelian</p>
          <p className="mt-1 text-xl font-medium tabular-nums">
            {formatIdr(listQuery.data?.summary.totalAmount ?? 0)}
          </p>
        </Card>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-64">
            <Search className="h-4 w-4 text-on-surface-variant absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Cari faktur atau supplier..."
              className="h-10 w-full rounded-full border border-outline-variant bg-surface-container-lowest pl-10 pr-4 text-sm focus:border-primary focus:outline-none"
            />
          </div>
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

        <Button icon={<Plus className="h-4 w-4" />} onClick={() => setCreateOpen(true)}>
          Input Pembelian
        </Button>
      </div>

      <DataTable
        loading={listQuery.isLoading}
        rows={listQuery.data?.items ?? []}
        rowKey={(r) => r.id}
        page={page}
        pageSize={15}
        total={listQuery.data?.total ?? 0}
        onPageChange={setPage}
        emptyTitle="Belum ada transaksi pembelian"
        columns={[
          {
            key: "date",
            header: "Tanggal",
            render: (r) => <span className="text-xs whitespace-nowrap">{formatDateTimeJakarta(r.createdAt)}</span>,
          },
          { key: "invoice", header: "No. Faktur", render: (r) => <span className="font-mono text-xs font-medium">{r.invoice}</span> },
          { key: "supplier", header: "Supplier", render: (r) => r.supplierName },
          { key: "total", header: "Total", align: "right", render: (r) => <span className="font-medium">{formatIdr(r.totalAmount)}</span> },
          { key: "user", header: "Petugas", render: (r) => r.userName },
          {
            key: "actions",
            header: "Aksi",
            align: "right",
            render: (r) => (
              <div className="inline-flex gap-1">
                <Button variant="text" size="sm" onClick={() => setDetailId(r.id)} icon={<Eye className="h-3.5 w-3.5" />}>
                  Detail
                </Button>
                <Button
                  variant="text"
                  size="sm"
                  className="text-error hover:bg-error/10"
                  onClick={() => setCancelTarget(r)}
                  icon={<Trash2 className="h-3.5 w-3.5" />}
                >
                  Batal
                </Button>
              </div>
            ),
          },
        ]}
      />

      {/* Create Purchase Dialog */}
      <Dialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Input Faktur Pembelian"
        maxWidthClass="max-w-3xl"
        actions={
          <>
            <Button variant="text" onClick={() => setCreateOpen(false)}>
              Batal
            </Button>
            <Button type="submit" form="purchase-form" loading={createMutation.isPending}>
              Simpan Pembelian ({formatIdr(draftTotal)})
            </Button>
          </>
        }
      >
        <form id="purchase-form" onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <TextField
              label="Nomor Faktur"
              required
              placeholder="Contoh: PO-2026-001"
              value={invoice}
              onChange={(e) => setInvoice(e.target.value)}
            />
            <SelectField
              label="Supplier"
              required
              placeholder="Pilih supplier"
              value={supplierId}
              onChange={(e) => {
                setSupplierId(e.target.value);
                const selected = suppliersQuery.data?.items.find((s) => String(s.id) === e.target.value);
                setRegionId(selected?.regionId ?? null);
              }}
              options={(suppliersQuery.data?.items ?? []).map((s) => ({ value: s.id, label: s.name }))}
            />
          </div>

          <TextField
            label="Keterangan"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Catatan faktur (opsional)"
          />

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-on-surface-variant">Daftar Barang</p>
              <Button
                variant="tonal"
                size="sm"
                icon={<Plus className="h-3.5 w-3.5" />}
                onClick={() => setLines((prev) => [...prev, { productId: "", quantity: "1", costPrice: "0" }])}
              >
                Tambah Baris
              </Button>
            </div>

            {lines.map((line, idx) => (
              <div
                key={idx}
                className="grid grid-cols-12 gap-2 items-end rounded-xl bg-surface-container-low p-3"
              >
                <div className="col-span-12 sm:col-span-6">
                  <SelectField
                    label="Barang"
                    required
                    placeholder="Pilih barang"
                    value={line.productId}
                    onChange={(e) => handleSelectProduct(idx, e.target.value)}
                    options={(productsQuery.data?.items ?? []).map((p) => ({
                      value: p.id,
                      label: `${p.code} - ${p.name}`,
                    }))}
                  />
                </div>
                <div className="col-span-5 sm:col-span-2">
                  <TextField
                    label="Qty"
                    type="number"
                    min={1}
                    required
                    value={line.quantity}
                    onChange={(e) =>
                      setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, quantity: e.target.value } : l)))
                    }
                  />
                </div>
                <div className="col-span-5 sm:col-span-3">
                  <TextField
                    label="Harga Beli"
                    type="number"
                    min={0}
                    required
                    value={line.costPrice}
                    onChange={(e) =>
                      setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, costPrice: e.target.value } : l)))
                    }
                  />
                </div>
                <div className="col-span-2 sm:col-span-1 flex justify-end">
                  {lines.length > 1 ? (
                    <button
                      type="button"
                      onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label="Hapus baris"
                      className="flex h-11 w-10 items-center justify-center rounded-xl text-error hover:bg-error/10 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </form>
      </Dialog>

      {/* Purchase Detail Dialog */}
      <Dialog
        open={Boolean(detailId)}
        onClose={() => setDetailId(null)}
        title={`Faktur ${detailQuery.data?.item.invoice ?? ""}`}
        subtitle={
          detailQuery.data?.item
            ? `${detailQuery.data.item.supplierName} - ${formatDateTimeJakarta(detailQuery.data.item.createdAt)}`
            : undefined
        }
        maxWidthClass="max-w-3xl"
      >
        {detailQuery.isLoading ? (
          <div className="h-32 rounded-xl bg-surface-container animate-pulse" />
        ) : (
          <div className="space-y-3">
            {(detailQuery.data?.items ?? []).map((item) => (
              <PurchaseDetailLineRow
                key={item.id}
                item={item}
                busy={updateLineMutation.isPending || deleteLineMutation.isPending}
                onSave={(quantity, costPrice) =>
                  detailId &&
                  updateLineMutation.mutate({ purchaseId: detailId, itemId: item.id, quantity, costPrice })
                }
                onDelete={() =>
                  detailId && deleteLineMutation.mutate({ purchaseId: detailId, itemId: item.id })
                }
              />
            ))}
            <div className="flex justify-between items-center pt-3 border-t border-outline-variant/60 text-sm font-medium">
              <span>Total Faktur</span>
              <span className="tabular-nums">{formatIdr(detailQuery.data?.item.totalAmount ?? 0)}</span>
            </div>
          </div>
        )}
      </Dialog>

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        onConfirm={() => cancelTarget && cancelMutation.mutate(cancelTarget.id)}
        loading={cancelMutation.isPending}
        confirmLabel="Batalkan Faktur"
        title="Batalkan Faktur Pembelian?"
        description={`Faktur "${cancelTarget?.invoice ?? ""}" akan dibatalkan dan seluruh stok masuk dari faktur ini akan dikurangi kembali.`}
      />
    </div>
  );
}

function PurchaseDetailLineRow({
  item,
  busy,
  onSave,
  onDelete,
}: {
  item: PurchaseItemRow;
  busy: boolean;
  onSave: (quantity: number, costPrice: number) => void;
  onDelete: () => void;
}) {
  const [qty, setQty] = useState(String(item.quantity));
  const [cost, setCost] = useState(String(item.costPrice));
  const dirty = Number(qty) !== item.quantity || Number(cost) !== item.costPrice;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-surface-container-low p-3">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium truncate">{item.productNameSnapshot}</p>
        <p className="font-mono text-xs text-on-surface-variant">{item.productCodeSnapshot}</p>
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
          aria-label="Harga beli"
          value={cost}
          onChange={(e) => setCost(e.target.value)}
          className="h-9 w-28 rounded-lg border border-outline-variant bg-surface-container-lowest px-2 text-right text-sm tabular-nums"
        />
        {dirty ? (
          <Button
            size="sm"
            variant="tonal"
            disabled={busy}
            onClick={() => onSave(Number(qty) || 1, Number(cost) || 0)}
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

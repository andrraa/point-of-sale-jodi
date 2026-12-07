import { formatIdr, formatNumber } from "@pos/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, RotateCcw, Search, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import {
  Badge,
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

interface ProductRow {
  id: number;
  code: string;
  name: string;
  categoryId: number;
  categoryName: string;
  rackId: number | null;
  rackName: string | null;
  supplierId: number | null;
  supplierName: string | null;
  unit: string;
  purchasePrice: number;
  salePrice1: number;
  salePrice2: number;
  salePrice3: number;
  stockTotal: number;
  stockIn: number;
  stockOut: number;
}

interface ProductsResponse {
  items: ProductRow[];
  total: number;
  summary: {
    totalSkus: number;
    totalUnits: number;
    totalStockValue: number;
    lowStockCount: number;
  };
}

interface LookupItem {
  id: number;
  name: string;
}

const EMPTY_FORM = {
  code: "",
  name: "",
  categoryId: "",
  rackId: "",
  supplierId: "",
  unit: "PCS",
  purchasePrice: "0",
  salePrice1: "0",
  salePrice2: "0",
  salePrice3: "0",
  stockTotal: "0",
};

export function ProductsPage() {
  const queryClient = useQueryClient();
  const { showSnackbar } = useSnackbar();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [rackFilter, setRackFilter] = useState("");
  const [supplierFilter, setSupplierFilter] = useState("");
  const [lowStockOnly, setLowStockOnly] = useState(false);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [unlockStockEdit, setUnlockStockEdit] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);

  const [deleteTarget, setDeleteTarget] = useState<ProductRow | null>(null);
  const [resetTarget, setResetTarget] = useState<ProductRow | "all" | null>(null);

  const params = new URLSearchParams({
    page: String(page),
    pageSize: "15",
  });
  if (search) params.set("search", search);
  if (categoryFilter) params.set("categoryId", categoryFilter);
  if (rackFilter) params.set("rackId", rackFilter);
  if (supplierFilter) params.set("supplierId", supplierFilter);
  if (lowStockOnly) params.set("lowStock", "true");

  const listQuery = useQuery<ProductsResponse>({
    queryKey: ["products", params.toString()],
    queryFn: () => apiFetch(`/api/products?${params.toString()}`),
  });

  const itemCategories = useQuery<{ items: LookupItem[] }>({
    queryKey: ["categories", "item"],
    queryFn: () => apiFetch("/api/categories?type=item"),
  });
  const racks = useQuery<{ items: LookupItem[] }>({
    queryKey: ["categories", "rack"],
    queryFn: () => apiFetch("/api/categories?type=rack"),
  });
  const suppliers = useQuery<{ items: LookupItem[] }>({
    queryKey: ["suppliers", "all"],
    queryFn: () => apiFetch("/api/suppliers?all=true"),
  });

  const openCreate = () => {
    setEditingId(null);
    setUnlockStockEdit(true);
    setForm({
      ...EMPTY_FORM,
      categoryId: itemCategories.data?.items[0]?.id ? String(itemCategories.data.items[0].id) : "",
    });
    setDialogOpen(true);
  };

  const openEdit = (row: ProductRow) => {
    setEditingId(row.id);
    setUnlockStockEdit(false);
    setForm({
      code: row.code,
      name: row.name,
      categoryId: String(row.categoryId),
      rackId: row.rackId ? String(row.rackId) : "",
      supplierId: row.supplierId ? String(row.supplierId) : "",
      unit: row.unit,
      purchasePrice: String(row.purchasePrice),
      salePrice1: String(row.salePrice1),
      salePrice2: String(row.salePrice2),
      salePrice3: String(row.salePrice3),
      stockTotal: String(row.stockTotal),
    });
    setDialogOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload: Record<string, unknown> = {
        code: form.code.trim(),
        name: form.name.trim(),
        categoryId: Number(form.categoryId),
        rackId: form.rackId ? Number(form.rackId) : null,
        supplierId: form.supplierId ? Number(form.supplierId) : null,
        unit: form.unit.trim() || "PCS",
        purchasePrice: Number(form.purchasePrice) || 0,
        salePrice1: Number(form.salePrice1) || 0,
        salePrice2: Number(form.salePrice2) || 0,
        salePrice3: Number(form.salePrice3) || 0,
      };
      if (!editingId || unlockStockEdit) {
        payload.stockTotal = Number(form.stockTotal) || 0;
      }
      return apiFetch(editingId ? `/api/products/${editingId}` : "/api/products", {
        method: editingId ? "PATCH" : "POST",
        body: payload,
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["products"] });
      setDialogOpen(false);
      showSnackbar(editingId ? "Barang diperbarui." : "Barang ditambahkan.");
    },
    onError: (err) => {
      showSnackbar(err instanceof ApiError ? err.message : "Gagal menyimpan barang.", "error");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/products/${id}`, { method: "DELETE" }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["products"] });
      setDeleteTarget(null);
      showSnackbar("Barang dihapus.");
    },
    onError: (err) => {
      showSnackbar(err instanceof ApiError ? err.message : "Gagal menghapus barang.", "error");
    },
  });

  const resetMutation = useMutation({
    mutationFn: (target: ProductRow | "all") =>
      apiFetch(
        target === "all" ? "/api/products/reset-all-stock" : `/api/products/${target.id}/reset-stock`,
        { method: "POST" },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["products"] });
      await queryClient.invalidateQueries({ queryKey: ["stock-logs"] });
      setResetTarget(null);
      showSnackbar("Reset stok selesai dan tercatat di riwayat stok.");
    },
    onError: (err) => {
      showSnackbar(err instanceof ApiError ? err.message : "Gagal mereset stok.", "error");
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    saveMutation.mutate();
  };

  const summary = listQuery.data?.summary;

  return (
    <div className="space-y-4">
      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card variant="filled" className="p-4">
          <p className="text-xs text-on-surface-variant">Total SKU</p>
          <p className="mt-1 text-xl font-medium tabular-nums">
            {formatNumber(summary?.totalSkus ?? 0)}
          </p>
        </Card>
        <Card variant="filled" className="p-4">
          <p className="text-xs text-on-surface-variant">Total Unit Stok</p>
          <p className="mt-1 text-xl font-medium tabular-nums">
            {formatNumber(summary?.totalUnits ?? 0)}
          </p>
        </Card>
        <Card variant="filled" className="p-4">
          <p className="text-xs text-on-surface-variant">Nilai Aset Stok (Modal)</p>
          <p className="mt-1 text-xl font-medium tabular-nums">
            {formatIdr(summary?.totalStockValue ?? 0)}
          </p>
        </Card>
        <Card variant="filled" className="p-4">
          <p className="text-xs text-on-surface-variant">Stok Menipis (&le; 5)</p>
          <p className="mt-1 text-xl font-medium tabular-nums text-error">
            {formatNumber(summary?.lowStockCount ?? 0)}
          </p>
        </Card>
      </div>

      {/* Filter & Actions Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative w-full sm:w-64">
            <Search className="h-4 w-4 text-on-surface-variant absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Cari kode / nama barang..."
              className="h-10 w-full rounded-full border border-outline-variant bg-surface-container-lowest pl-10 pr-4 text-sm focus:border-primary focus:outline-none"
            />
          </div>

          <select
            aria-label="Filter kategori"
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            className="h-10 rounded-full border border-outline-variant bg-surface-container-lowest px-3.5 text-xs text-on-surface"
          >
            <option value="">Semua Kategori</option>
            {(itemCategories.data?.items ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter rak"
            value={rackFilter}
            onChange={(e) => {
              setRackFilter(e.target.value);
              setPage(1);
            }}
            className="h-10 rounded-full border border-outline-variant bg-surface-container-lowest px-3.5 text-xs text-on-surface"
          >
            <option value="">Semua Rak</option>
            {(racks.data?.items ?? []).map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter supplier"
            value={supplierFilter}
            onChange={(e) => {
              setSupplierFilter(e.target.value);
              setPage(1);
            }}
            className="h-10 rounded-full border border-outline-variant bg-surface-container-lowest px-3.5 text-xs text-on-surface"
          >
            <option value="">Semua Supplier</option>
            {(suppliers.data?.items ?? []).map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <label className="inline-flex items-center gap-2 rounded-full border border-outline-variant px-3.5 h-10 text-xs cursor-pointer select-none">
            <input
              type="checkbox"
              checked={lowStockOnly}
              onChange={(e) => {
                setLowStockOnly(e.target.checked);
                setPage(1);
              }}
              className="accent-primary"
            />
            Stok menipis
          </label>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outlined"
            size="sm"
            icon={<RotateCcw className="h-3.5 w-3.5" />}
            onClick={() => setResetTarget("all")}
          >
            Reset Semua Stok
          </Button>
          <Button icon={<Plus className="h-4 w-4" />} onClick={openCreate}>
            Tambah Barang
          </Button>
        </div>
      </div>

      <DataTable
        loading={listQuery.isLoading}
        rows={listQuery.data?.items ?? []}
        rowKey={(r) => r.id}
        page={page}
        pageSize={15}
        total={listQuery.data?.total ?? 0}
        onPageChange={setPage}
        emptyTitle="Belum ada barang"
        columns={[
          {
            key: "product",
            header: "Kode & Nama Barang",
            render: (r) => (
              <div>
                <p className="font-medium">{r.name}</p>
                <p className="font-mono text-xs text-on-surface-variant">{r.code}</p>
              </div>
            ),
          },
          {
            key: "meta",
            header: "Kategori / Rak",
            render: (r) => (
              <div className="text-xs">
                <p>{r.categoryName}</p>
                <p className="text-on-surface-variant">
                  {r.rackName ?? "-"} {r.supplierName ? `/ ${r.supplierName}` : ""}
                </p>
              </div>
            ),
          },
          { key: "cost", header: "Harga Beli", align: "right", render: (r) => formatIdr(r.purchasePrice) },
          {
            key: "prices",
            header: "Harga Jual (1 / 2 / 3)",
            align: "right",
            render: (r) => (
              <div className="text-xs space-y-0.5 tabular-nums">
                <p className="font-medium">{formatIdr(r.salePrice1)}</p>
                <p className="text-on-surface-variant">
                  {formatIdr(r.salePrice2)} / {formatIdr(r.salePrice3)}
                </p>
              </div>
            ),
          },
          {
            key: "stock",
            header: "Stok",
            align: "right",
            render: (r) => (
              <Badge tone={r.stockTotal <= 5 ? "error" : "success"}>
                {formatNumber(r.stockTotal)} {r.unit}
              </Badge>
            ),
          },
          {
            key: "actions",
            header: "Aksi",
            align: "right",
            render: (r) => (
              <div className="inline-flex gap-1">
                <Button variant="text" size="sm" onClick={() => openEdit(r)} icon={<Pencil className="h-3.5 w-3.5" />}>
                  Ubah
                </Button>
                <Button
                  variant="text"
                  size="sm"
                  onClick={() => setResetTarget(r)}
                  title="Reset stok ke 0"
                  icon={<RotateCcw className="h-3.5 w-3.5" />}
                >
                  Reset
                </Button>
                <Button
                  variant="text"
                  size="sm"
                  className="text-error hover:bg-error/10"
                  onClick={() => setDeleteTarget(r)}
                  icon={<Trash2 className="h-3.5 w-3.5" />}
                >
                  Hapus
                </Button>
              </div>
            ),
          },
        ]}
      />

      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title={editingId ? "Ubah Barang" : "Tambah Barang"}
        maxWidthClass="max-w-2xl"
        actions={
          <>
            <Button variant="text" onClick={() => setDialogOpen(false)}>
              Batal
            </Button>
            <Button type="submit" form="product-form" loading={saveMutation.isPending}>
              Simpan
            </Button>
          </>
        }
      >
        <form id="product-form" onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <TextField
              label="Kode / Barcode"
              required
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value })}
            />
            <TextField
              label="Nama Barang"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <SelectField
              label="Kategori Barang"
              required
              placeholder="Pilih kategori"
              value={form.categoryId}
              onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
              options={(itemCategories.data?.items ?? []).map((c) => ({ value: c.id, label: c.name }))}
            />
            <SelectField
              label="Rak"
              placeholder="Pilih rak (opsional)"
              value={form.rackId}
              onChange={(e) => setForm({ ...form, rackId: e.target.value })}
              options={(racks.data?.items ?? []).map((r) => ({ value: r.id, label: r.name }))}
            />
            <TextField
              label="Satuan"
              required
              value={form.unit}
              onChange={(e) => setForm({ ...form, unit: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <SelectField
              label="Supplier Default"
              placeholder="Pilih supplier (opsional)"
              value={form.supplierId}
              onChange={(e) => setForm({ ...form, supplierId: e.target.value })}
              options={(suppliers.data?.items ?? []).map((s) => ({ value: s.id, label: s.name }))}
            />
            <TextField
              label="Harga Pokok / Beli (Rp)"
              type="number"
              min={0}
              required
              value={form.purchasePrice}
              onChange={(e) => setForm({ ...form, purchasePrice: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <TextField
              label="Harga Jual 1 (Umum)"
              type="number"
              min={0}
              required
              value={form.salePrice1}
              onChange={(e) => setForm({ ...form, salePrice1: e.target.value })}
            />
            <TextField
              label="Harga Jual 2 (Grosir)"
              type="number"
              min={0}
              required
              value={form.salePrice2}
              onChange={(e) => setForm({ ...form, salePrice2: e.target.value })}
            />
            <TextField
              label="Harga Jual 3 (Gudang)"
              type="number"
              min={0}
              required
              value={form.salePrice3}
              onChange={(e) => setForm({ ...form, salePrice3: e.target.value })}
            />
          </div>

          <div className="rounded-2xl bg-surface-container-low p-4 space-y-3">
            {editingId ? (
              <label className="flex items-center gap-2 text-xs font-medium text-on-surface cursor-pointer">
                <input
                  type="checkbox"
                  checked={unlockStockEdit}
                  onChange={(e) => setUnlockStockEdit(e.target.checked)}
                  className="accent-primary"
                />
                Aktifkan penyesuaian manual stok (otomatis dicatat di Riwayat Stok)
              </label>
            ) : null}
            <TextField
              label="Stok Total"
              type="number"
              disabled={Boolean(editingId) && !unlockStockEdit}
              value={form.stockTotal}
              onChange={(e) => setForm({ ...form, stockTotal: e.target.value })}
            />
          </div>
        </form>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
        loading={deleteMutation.isPending}
        title="Hapus Barang?"
        description={`Barang "${deleteTarget?.name ?? ""}" akan dihapus dari katalog aktif.`}
      />

      <ConfirmDialog
        open={Boolean(resetTarget)}
        onClose={() => setResetTarget(null)}
        onConfirm={() => resetTarget && resetMutation.mutate(resetTarget)}
        loading={resetMutation.isPending}
        confirmLabel="Reset ke 0"
        title={resetTarget === "all" ? "Reset Semua Stok?" : "Reset Stok Barang?"}
        description={
          resetTarget === "all"
            ? "Semua barang aktif akan diset ke stok 0 dan perubahannya dicatat ke Riwayat Stok."
            : `Stok "${resetTarget?.name ?? ""}" akan diset ke 0 dan dicatat ke Riwayat Stok.`
        }
      />
    </div>
  );
}

import { formatDateTimeJakarta, formatIdr, formatNumber } from "@pos/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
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

interface StockTakenRow {
  id: number;
  productCode: string;
  productName: string;
  categoryName: string;
  userName: string;
  unitPrice: number;
  quantity: number;
  description: string;
  createdAt: string;
}

interface StockTakenResponse {
  items: StockTakenRow[];
  total: number;
  summary: { totalQuantity: number; totalValue: number };
}

interface ProductOption {
  id: number;
  code: string;
  name: string;
  stockTotal: number;
}

export function StockTakensPage() {
  const queryClient = useQueryClient();
  const { showSnackbar } = useSnackbar();

  const [page, setPage] = useState(1);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [productId, setProductId] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [description, setDescription] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<StockTakenRow | null>(null);

  const listQuery = useQuery<StockTakenResponse>({
    queryKey: ["stock-takens", page],
    queryFn: () => apiFetch(`/api/stock-takens?page=${page}&pageSize=15`),
  });

  const productsQuery = useQuery<{ items: ProductOption[] }>({
    queryKey: ["products", "picker"],
    queryFn: () => apiFetch("/api/products?page=1&pageSize=100"),
    enabled: dialogOpen,
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch("/api/stock-takens", {
        method: "POST",
        body: {
          productId: Number(productId),
          quantity: Number(quantity),
          description: description.trim(),
        },
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["stock-takens"] });
      await queryClient.invalidateQueries({ queryKey: ["products"] });
      await queryClient.invalidateQueries({ queryKey: ["stock-logs"] });
      setDialogOpen(false);
      setProductId("");
      setQuantity("1");
      setDescription("");
      showSnackbar("Pengambilan stok dicatat dan stok barang dikurangi.");
    },
    onError: (err) => {
      showSnackbar(err instanceof ApiError ? err.message : "Gagal mencatat pengambilan stok.", "error");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/stock-takens/${id}`, { method: "DELETE" }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["stock-takens"] });
      await queryClient.invalidateQueries({ queryKey: ["products"] });
      await queryClient.invalidateQueries({ queryKey: ["stock-logs"] });
      setDeleteTarget(null);
      showSnackbar("Pengambilan stok dibatalkan dan stok dikembalikan.");
    },
    onError: (err) => {
      showSnackbar(err instanceof ApiError ? err.message : "Gagal membatalkan data.", "error");
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    createMutation.mutate();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-3">
          <Card variant="filled" className="px-4 py-3">
            <p className="text-xs text-on-surface-variant">Total Unit Diambil</p>
            <p className="text-lg font-medium tabular-nums">
              {formatNumber(listQuery.data?.summary.totalQuantity ?? 0)}
            </p>
          </Card>
          <Card variant="filled" className="px-4 py-3">
            <p className="text-xs text-on-surface-variant">Total Nilai (Harga Beli)</p>
            <p className="text-lg font-medium tabular-nums">
              {formatIdr(listQuery.data?.summary.totalValue ?? 0)}
            </p>
          </Card>
        </div>

        <Button icon={<Plus className="h-4 w-4" />} onClick={() => setDialogOpen(true)}>
          Catat Ambil Stok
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
        emptyTitle="Belum ada pengambilan stok"
        columns={[
          {
            key: "date",
            header: "Waktu",
            render: (r) => <span className="text-xs whitespace-nowrap">{formatDateTimeJakarta(r.createdAt)}</span>,
          },
          {
            key: "product",
            header: "Barang",
            render: (r) => (
              <div>
                <p className="font-medium">{r.productName}</p>
                <p className="font-mono text-xs text-on-surface-variant">{r.productCode}</p>
              </div>
            ),
          },
          { key: "qty", header: "Qty", align: "right", render: (r) => formatNumber(r.quantity) },
          {
            key: "value",
            header: "Nilai",
            align: "right",
            render: (r) => formatIdr(r.unitPrice * r.quantity),
          },
          { key: "desc", header: "Keterangan", render: (r) => r.description || "-" },
          { key: "user", header: "Petugas", render: (r) => r.userName },
          {
            key: "actions",
            header: "Aksi",
            align: "right",
            render: (r) => (
              <Button
                variant="text"
                size="sm"
                className="text-error hover:bg-error/10"
                onClick={() => setDeleteTarget(r)}
                icon={<Trash2 className="h-3.5 w-3.5" />}
              >
                Batalkan
              </Button>
            ),
          },
        ]}
      />

      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title="Catat Pengambilan Stok"
        maxWidthClass="max-w-md"
        actions={
          <>
            <Button variant="text" onClick={() => setDialogOpen(false)}>
              Batal
            </Button>
            <Button type="submit" form="stock-taken-form" loading={createMutation.isPending}>
              Simpan
            </Button>
          </>
        }
      >
        <form id="stock-taken-form" onSubmit={handleSubmit} className="space-y-4">
          <SelectField
            label="Barang"
            required
            placeholder="Pilih barang"
            value={productId}
            onChange={(e) => setProductId(e.target.value)}
            options={(productsQuery.data?.items ?? []).map((p) => ({
              value: p.id,
              label: `${p.code} - ${p.name} (Stok: ${p.stockTotal})`,
            }))}
          />
          <TextField
            label="Jumlah Diambil"
            type="number"
            min={1}
            required
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
          />
          <TextField
            label="Keterangan"
            placeholder="Keperluan internal / rusak / sampel"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </form>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
        loading={deleteMutation.isPending}
        confirmLabel="Batalkan & Kembalikan Stok"
        title="Batalkan Pengambilan Stok?"
        description={`Qty ${deleteTarget?.quantity ?? 0} untuk "${deleteTarget?.productName ?? ""}" akan dikembalikan ke stok barang.`}
      />
    </div>
  );
}

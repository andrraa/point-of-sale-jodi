import { formatDateTimeJakarta, formatIdr } from "@pos/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Pencil, Plus, Search, Trash2, Wallet } from "lucide-react";
import { useState, type FormEvent } from "react";
import {
  Badge,
  Button,
  ConfirmDialog,
  DataTable,
  Dialog,
  SelectField,
  TextField,
  useSnackbar,
} from "../../components/m3/index.js";
import { ApiError, apiFetch } from "../../lib/api.js";

interface CustomerRow {
  id: number;
  categoryId: number;
  categoryName: string;
  priceLevel: number | null;
  regionId: number | null;
  regionName: string | null;
  name: string;
  address: string;
  phone: string;
  npwp: string;
  creditLimit: number;
  isWalkIn: boolean;
  isActive: boolean;
  unpaidDebt: number;
}

interface LookupOption {
  id: number;
  name: string;
  priceLevel?: number | null;
}

interface CreditRow {
  id: number;
  invoice: string;
  totalPurchase: number;
  totalPaid: number;
  remainingDebt: number;
  status: "unpaid" | "paid";
  createdAt: string;
  paidAt: string | null;
}

const EMPTY_FORM = {
  categoryId: "",
  regionId: "",
  name: "",
  address: "",
  phone: "",
  npwp: "",
  creditLimit: "0",
  isActive: true,
};

export function CustomersPage() {
  const queryClient = useQueryClient();
  const { showSnackbar } = useSnackbar();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [deleteTarget, setDeleteTarget] = useState<CustomerRow | null>(null);
  const [creditsCustomer, setCreditsCustomer] = useState<CustomerRow | null>(null);

  const creditsQuery = useQuery<{ item: CustomerRow; credits: CreditRow[] }>({
    queryKey: ["customer-credits", creditsCustomer?.id],
    queryFn: () => apiFetch(`/api/customers/${creditsCustomer!.id}`),
    enabled: Boolean(creditsCustomer),
  });

  const payCreditMutation = useMutation({
    mutationFn: ({ customerId, creditId }: { customerId: number; creditId: number }) =>
      apiFetch(`/api/customers/${customerId}/credits/${creditId}/pay`, { method: "POST" }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["customer-credits", creditsCustomer?.id] });
      await queryClient.invalidateQueries({ queryKey: ["customers"] });
      await queryClient.invalidateQueries({ queryKey: ["sales"] });
      showSnackbar("Piutang berhasil dilunasi.");
    },
    onError: (err) => {
      showSnackbar(err instanceof ApiError ? err.message : "Gagal melunasi piutang.", "error");
    },
  });

  const listQuery = useQuery<{ items: CustomerRow[]; total: number }>({
    queryKey: ["customers", page, search],
    queryFn: () =>
      apiFetch(`/api/customers?page=${page}&pageSize=15&search=${encodeURIComponent(search)}`),
  });

  const categoriesQuery = useQuery<{ items: LookupOption[] }>({
    queryKey: ["categories", "customer"],
    queryFn: () => apiFetch("/api/categories?type=customer"),
  });

  const regionsQuery = useQuery<{ items: LookupOption[] }>({
    queryKey: ["regions"],
    queryFn: () => apiFetch("/api/regions"),
  });

  const openCreate = () => {
    const defaultCat = categoriesQuery.data?.items[0]?.id;
    setEditingId(null);
    setForm({ ...EMPTY_FORM, categoryId: defaultCat ? String(defaultCat) : "" });
    setDialogOpen(true);
  };

  const openEdit = (row: CustomerRow) => {
    setEditingId(row.id);
    setForm({
      categoryId: String(row.categoryId),
      regionId: row.regionId ? String(row.regionId) : "",
      name: row.name,
      address: row.address,
      phone: row.phone,
      npwp: row.npwp,
      creditLimit: String(row.creditLimit),
      isActive: row.isActive,
    });
    setDialogOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: () =>
      apiFetch(editingId ? `/api/customers/${editingId}` : "/api/customers", {
        method: editingId ? "PATCH" : "POST",
        body: {
          categoryId: Number(form.categoryId),
          regionId: form.regionId ? Number(form.regionId) : null,
          name: form.name.trim(),
          address: form.address.trim(),
          phone: form.phone.trim(),
          npwp: form.npwp.trim(),
          creditLimit: Number(form.creditLimit) || 0,
          isActive: form.isActive,
        },
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["customers"] });
      setDialogOpen(false);
      showSnackbar(editingId ? "Customer diperbarui." : "Customer ditambahkan.");
    },
    onError: (err) => {
      showSnackbar(err instanceof ApiError ? err.message : "Gagal menyimpan customer.", "error");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/customers/${id}`, { method: "DELETE" }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["customers"] });
      setDeleteTarget(null);
      showSnackbar("Customer dihapus.");
    },
    onError: (err) => {
      showSnackbar(err instanceof ApiError ? err.message : "Gagal menghapus customer.", "error");
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    saveMutation.mutate();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="h-4 w-4 text-on-surface-variant absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Cari nama, telepon, atau alamat customer..."
            className="h-10 w-full rounded-full border border-outline-variant bg-surface-container-lowest pl-10 pr-4 text-sm focus:border-primary focus:outline-none"
          />
        </div>

        <Button icon={<Plus className="h-4 w-4" />} onClick={openCreate}>
          Tambah Customer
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
        emptyTitle="Belum ada customer"
        columns={[
          {
            key: "name",
            header: "Customer",
            render: (r) => (
              <div className="flex items-center gap-2">
                <span className="font-medium">{r.name}</span>
                {r.isWalkIn ? <Badge tone="primary">Walk-in</Badge> : null}
              </div>
            ),
          },
          {
            key: "category",
            header: "Kategori / Tier",
            render: (r) => (
              <Badge tone="neutral">
                {r.categoryName} (Harga {r.priceLevel ?? 1})
              </Badge>
            ),
          },
          { key: "region", header: "Wilayah", render: (r) => r.regionName ?? "-" },
          { key: "phone", header: "Telepon", render: (r) => r.phone || "-" },
          {
            key: "debt",
            header: "Piutang Aktif",
            align: "right",
            render: (r) =>
              Number(r.unpaidDebt) > 0 ? (
                <Badge tone="warning">{formatIdr(Number(r.unpaidDebt))}</Badge>
              ) : (
                <span className="text-on-surface-variant">Rp0</span>
              ),
          },
          {
            key: "actions",
            header: "Aksi",
            align: "right",
            render: (r) => (
              <div className="inline-flex gap-1">
                {!r.isWalkIn ? (
                  <Button
                    variant="text"
                    size="sm"
                    onClick={() => setCreditsCustomer(r)}
                    icon={<Wallet className="h-3.5 w-3.5" />}
                  >
                    Piutang
                  </Button>
                ) : null}
                <Button variant="text" size="sm" onClick={() => openEdit(r)} icon={<Pencil className="h-3.5 w-3.5" />}>
                  Ubah
                </Button>
                {!r.isWalkIn ? (
                  <Button
                    variant="text"
                    size="sm"
                    className="text-error hover:bg-error/10"
                    onClick={() => setDeleteTarget(r)}
                    icon={<Trash2 className="h-3.5 w-3.5" />}
                  >
                    Hapus
                  </Button>
                ) : null}
              </div>
            ),
          },
        ]}
      />

      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title={editingId ? "Ubah Customer" : "Tambah Customer"}
        actions={
          <>
            <Button variant="text" onClick={() => setDialogOpen(false)}>
              Batal
            </Button>
            <Button type="submit" form="customer-form" loading={saveMutation.isPending}>
              Simpan
            </Button>
          </>
        }
      >
        <form id="customer-form" onSubmit={handleSubmit} className="space-y-4">
          <TextField
            label="Nama Customer"
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <SelectField
              label="Kategori Customer"
              required
              placeholder="Pilih kategori"
              value={form.categoryId}
              onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
              options={(categoriesQuery.data?.items ?? []).map((c) => ({
                value: c.id,
                label: `${c.name} (Harga ${c.priceLevel ?? 1})`,
              }))}
            />
            <SelectField
              label="Wilayah"
              placeholder="Pilih wilayah (opsional)"
              value={form.regionId}
              onChange={(e) => setForm({ ...form, regionId: e.target.value })}
              options={(regionsQuery.data?.items ?? []).map((r) => ({ value: r.id, label: r.name }))}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <TextField
              label="Telepon"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
            <TextField
              label="Limit Kredit (Rp)"
              type="number"
              min={0}
              value={form.creditLimit}
              onChange={(e) => setForm({ ...form, creditLimit: e.target.value })}
            />
          </div>
          <TextField
            label="NPWP"
            value={form.npwp}
            onChange={(e) => setForm({ ...form, npwp: e.target.value })}
          />
          <TextField
            label="Alamat"
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
          />
        </form>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
        loading={deleteMutation.isPending}
        title="Hapus Customer?"
        description={`Customer "${deleteTarget?.name ?? ""}" akan dihapus dari daftar aktif.`}
      />

      <Dialog
        open={Boolean(creditsCustomer)}
        onClose={() => setCreditsCustomer(null)}
        title={`Daftar Piutang - ${creditsCustomer?.name ?? ""}`}
        maxWidthClass="max-w-2xl"
      >
        {creditsQuery.isLoading ? (
          <div className="h-28 rounded-xl bg-surface-container animate-pulse" />
        ) : (creditsQuery.data?.credits ?? []).length === 0 ? (
          <p className="text-sm text-on-surface-variant">Belum ada riwayat piutang untuk customer ini.</p>
        ) : (
          <div className="space-y-2.5">
            {(creditsQuery.data?.credits ?? []).map((cr) => (
              <div
                key={cr.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-surface-container-low p-3.5 text-sm"
              >
                <div>
                  <p className="font-mono font-medium">{cr.invoice}</p>
                  <p className="text-xs text-on-surface-variant">
                    {formatDateTimeJakarta(cr.createdAt)} &middot; Total Belanja:{" "}
                    {formatIdr(cr.totalPurchase)}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  {cr.status === "paid" ? (
                    <Badge tone="success">Lunas</Badge>
                  ) : (
                    <>
                      <span className="font-medium text-warning tabular-nums">
                        Sisa {formatIdr(cr.remainingDebt)}
                      </span>
                      <Button
                        size="sm"
                        variant="tonal"
                        loading={payCreditMutation.isPending}
                        icon={<CheckCircle2 className="h-3.5 w-3.5" />}
                        onClick={() =>
                          creditsCustomer &&
                          payCreditMutation.mutate({
                            customerId: creditsCustomer.id,
                            creditId: cr.id,
                          })
                        }
                      >
                        Lunasi
                      </Button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Dialog>
    </div>
  );
}

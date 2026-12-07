import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Search, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import {
  Button,
  ConfirmDialog,
  DataTable,
  Dialog,
  SelectField,
  TextField,
  useSnackbar,
} from "../../components/m3/index.js";
import { ApiError, apiFetch } from "../../lib/api.js";

interface SupplierRow {
  id: number;
  code: string;
  name: string;
  address: string;
  regionId: number | null;
  regionName: string | null;
  contactPerson: string;
  phone: string;
  npwp: string;
  description: string;
}

interface RegionItem {
  id: number;
  name: string;
}

const EMPTY_FORM = {
  code: "",
  name: "",
  address: "",
  regionId: "",
  contactPerson: "",
  phone: "",
  npwp: "",
  description: "",
};

export function SuppliersPage() {
  const queryClient = useQueryClient();
  const { showSnackbar } = useSnackbar();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [deleteTarget, setDeleteTarget] = useState<SupplierRow | null>(null);

  const listQuery = useQuery<{ items: SupplierRow[]; total: number; page: number; pageSize: number }>({
    queryKey: ["suppliers", page, search],
    queryFn: () =>
      apiFetch(`/api/suppliers?page=${page}&pageSize=15&search=${encodeURIComponent(search)}`),
  });

  const regionsQuery = useQuery<{ items: RegionItem[] }>({
    queryKey: ["regions"],
    queryFn: () => apiFetch("/api/regions"),
  });

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setDialogOpen(true);
  };

  const openEdit = (row: SupplierRow) => {
    setEditingId(row.id);
    setForm({
      code: row.code,
      name: row.name,
      address: row.address,
      regionId: row.regionId ? String(row.regionId) : "",
      contactPerson: row.contactPerson,
      phone: row.phone,
      npwp: row.npwp,
      description: row.description,
    });
    setDialogOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: () =>
      apiFetch(editingId ? `/api/suppliers/${editingId}` : "/api/suppliers", {
        method: editingId ? "PATCH" : "POST",
        body: {
          ...form,
          regionId: form.regionId ? Number(form.regionId) : null,
        },
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["suppliers"] });
      setDialogOpen(false);
      showSnackbar(editingId ? "Supplier diperbarui." : "Supplier ditambahkan.");
    },
    onError: (err) => {
      showSnackbar(err instanceof ApiError ? err.message : "Gagal menyimpan supplier.", "error");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/suppliers/${id}`, { method: "DELETE" }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["suppliers"] });
      setDeleteTarget(null);
      showSnackbar("Supplier dihapus.");
    },
    onError: (err) => {
      showSnackbar(err instanceof ApiError ? err.message : "Gagal menghapus supplier.", "error");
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
            placeholder="Cari kode, nama, atau telepon supplier..."
            className="h-10 w-full rounded-full border border-outline-variant bg-surface-container-lowest pl-10 pr-4 text-sm focus:border-primary focus:outline-none"
          />
        </div>

        <Button icon={<Plus className="h-4 w-4" />} onClick={openCreate}>
          Tambah Supplier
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
        emptyTitle="Belum ada supplier"
        columns={[
          { key: "code", header: "Kode", render: (r) => <span className="font-mono text-xs">{r.code}</span> },
          {
            key: "name",
            header: "Supplier",
            render: (r) => (
              <div>
                <p className="font-medium">{r.name}</p>
                {r.contactPerson ? (
                  <p className="text-xs text-on-surface-variant">PIC: {r.contactPerson}</p>
                ) : null}
              </div>
            ),
          },
          { key: "region", header: "Wilayah", render: (r) => r.regionName ?? "-" },
          { key: "phone", header: "Telepon", render: (r) => r.phone || "-" },
          { key: "address", header: "Alamat", render: (r) => <span className="line-clamp-1 max-w-xs">{r.address || "-"}</span> },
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
        title={editingId ? "Ubah Supplier" : "Tambah Supplier"}
        actions={
          <>
            <Button variant="text" onClick={() => setDialogOpen(false)}>
              Batal
            </Button>
            <Button type="submit" form="supplier-form" loading={saveMutation.isPending}>
              Simpan
            </Button>
          </>
        }
      >
        <form id="supplier-form" onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <TextField
              label="Kode Supplier"
              required
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value })}
            />
            <TextField
              label="Nama Supplier"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <TextField
              label="Kontak / PIC"
              value={form.contactPerson}
              onChange={(e) => setForm({ ...form, contactPerson: e.target.value })}
            />
            <TextField
              label="Telepon"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <SelectField
              label="Wilayah"
              value={form.regionId}
              placeholder="Pilih wilayah (opsional)"
              onChange={(e) => setForm({ ...form, regionId: e.target.value })}
              options={(regionsQuery.data?.items ?? []).map((r) => ({ value: r.id, label: r.name }))}
            />
            <TextField
              label="NPWP"
              value={form.npwp}
              onChange={(e) => setForm({ ...form, npwp: e.target.value })}
            />
          </div>
          <TextField
            label="Alamat"
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
          />
          <TextField
            label="Keterangan"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
          />
        </form>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
        loading={deleteMutation.isPending}
        title="Hapus Supplier?"
        description={`Supplier "${deleteTarget?.name ?? ""}" akan dihapus dari daftar aktif.`}
      />
    </div>
  );
}

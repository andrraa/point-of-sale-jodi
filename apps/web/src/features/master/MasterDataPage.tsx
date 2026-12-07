import { PRICE_LEVEL_LABELS, type CategoryType, type PriceLevel } from "@pos/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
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

type TabKey = "item" | "customer" | "rack" | "region";

interface CategoryRow {
  id: number;
  code: string;
  name: string;
  type: CategoryType;
  priceLevel: PriceLevel | null;
}

interface RegionRow {
  id: number;
  code: string;
  name: string;
}

const TABS: { key: TabKey; label: string }[] = [
  { key: "item", label: "Kategori Barang" },
  { key: "customer", label: "Kategori Customer" },
  { key: "rack", label: "Rak" },
  { key: "region", label: "Wilayah" },
];

export function MasterDataPage() {
  const queryClient = useQueryClient();
  const { showSnackbar } = useSnackbar();
  const [tab, setTab] = useState<TabKey>("item");

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [priceLevel, setPriceLevel] = useState<string>("1");
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string } | null>(null);

  const isRegion = tab === "region";

  const categoriesQuery = useQuery<{ items: CategoryRow[] }>({
    queryKey: ["categories", tab],
    queryFn: () => apiFetch(`/api/categories?type=${tab}`),
    enabled: !isRegion,
  });

  const regionsQuery = useQuery<{ items: RegionRow[] }>({
    queryKey: ["regions"],
    queryFn: () => apiFetch("/api/regions"),
    enabled: isRegion,
  });

  const openCreate = () => {
    setEditingId(null);
    setCode("");
    setName("");
    setPriceLevel("1");
    setDialogOpen(true);
  };

  const openEditCategory = (row: CategoryRow) => {
    setEditingId(row.id);
    setCode(row.code);
    setName(row.name);
    setPriceLevel(String(row.priceLevel ?? 1));
    setDialogOpen(true);
  };

  const openEditRegion = (row: RegionRow) => {
    setEditingId(row.id);
    setCode(row.code);
    setName(row.name);
    setDialogOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: () => {
      if (isRegion) {
        const url = editingId ? `/api/regions/${editingId}` : "/api/regions";
        return apiFetch(url, {
          method: editingId ? "PATCH" : "POST",
          body: { code: code.trim(), name: name.trim() },
        });
      }
      const url = editingId ? `/api/categories/${editingId}` : "/api/categories";
      return apiFetch(url, {
        method: editingId ? "PATCH" : "POST",
        body: {
          code: code.trim(),
          name: name.trim(),
          type: tab,
          priceLevel: tab === "customer" ? Number(priceLevel) : null,
        },
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: isRegion ? ["regions"] : ["categories"] });
      setDialogOpen(false);
      showSnackbar(editingId ? "Data berhasil diperbarui." : "Data berhasil ditambahkan.");
    },
    onError: (err) => {
      showSnackbar(err instanceof ApiError ? err.message : "Gagal menyimpan data.", "error");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) =>
      apiFetch(isRegion ? `/api/regions/${id}` : `/api/categories/${id}`, {
        method: "DELETE",
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: isRegion ? ["regions"] : ["categories"] });
      setDeleteTarget(null);
      showSnackbar("Data berhasil dihapus.");
    },
    onError: (err) => {
      showSnackbar(err instanceof ApiError ? err.message : "Gagal menghapus data.", "error");
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    saveMutation.mutate();
  };

  const activeTabLabel = TABS.find((t) => t.key === tab)?.label ?? "";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap gap-1 rounded-full bg-surface-container p-1">
          {TABS.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`rounded-full px-4 py-2 text-xs font-medium transition-colors cursor-pointer ${
                tab === item.key
                  ? "bg-primary text-on-primary"
                  : "text-on-surface-variant hover:text-on-surface"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <Button icon={<Plus className="h-4 w-4" />} onClick={openCreate}>
          Tambah {activeTabLabel}
        </Button>
      </div>

      {isRegion ? (
        <DataTable
          loading={regionsQuery.isLoading}
          rows={regionsQuery.data?.items ?? []}
          rowKey={(r) => r.id}
          emptyTitle="Belum ada data wilayah"
          columns={[
            { key: "code", header: "Kode", render: (r) => <span className="font-mono text-xs">{r.code}</span> },
            { key: "name", header: "Nama Wilayah", render: (r) => <span className="font-medium">{r.name}</span> },
            {
              key: "actions",
              header: "Aksi",
              align: "right",
              render: (r) => (
                <div className="inline-flex gap-1">
                  <Button variant="text" size="sm" onClick={() => openEditRegion(r)} icon={<Pencil className="h-3.5 w-3.5" />}>
                    Ubah
                  </Button>
                  <Button
                    variant="text"
                    size="sm"
                    className="text-error hover:bg-error/10"
                    onClick={() => setDeleteTarget({ id: r.id, name: r.name })}
                    icon={<Trash2 className="h-3.5 w-3.5" />}
                  >
                    Hapus
                  </Button>
                </div>
              ),
            },
          ]}
        />
      ) : (
        <DataTable
          loading={categoriesQuery.isLoading}
          rows={categoriesQuery.data?.items ?? []}
          rowKey={(r) => r.id}
          emptyTitle={`Belum ada ${activeTabLabel.toLowerCase()}`}
          columns={[
            { key: "code", header: "Kode", render: (r) => <span className="font-mono text-xs">{r.code}</span> },
            { key: "name", header: "Nama", render: (r) => <span className="font-medium">{r.name}</span> },
            ...(tab === "customer"
              ? [
                  {
                    key: "priceLevel",
                    header: "Tier Harga",
                    render: (r: CategoryRow) => (
                      <Badge tone="primary">
                        {r.priceLevel ? PRICE_LEVEL_LABELS[r.priceLevel] : "-"}
                      </Badge>
                    ),
                  },
                ]
              : []),
            {
              key: "actions",
              header: "Aksi",
              align: "right",
              render: (r) => (
                <div className="inline-flex gap-1">
                  <Button variant="text" size="sm" onClick={() => openEditCategory(r)} icon={<Pencil className="h-3.5 w-3.5" />}>
                    Ubah
                  </Button>
                  <Button
                    variant="text"
                    size="sm"
                    className="text-error hover:bg-error/10"
                    onClick={() => setDeleteTarget({ id: r.id, name: r.name })}
                    icon={<Trash2 className="h-3.5 w-3.5" />}
                  >
                    Hapus
                  </Button>
                </div>
              ),
            },
          ]}
        />
      )}

      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title={`${editingId ? "Ubah" : "Tambah"} ${activeTabLabel}`}
        maxWidthClass="max-w-md"
        actions={
          <>
            <Button variant="text" onClick={() => setDialogOpen(false)}>
              Batal
            </Button>
            <Button type="submit" form="master-form" loading={saveMutation.isPending}>
              Simpan
            </Button>
          </>
        }
      >
        <form id="master-form" onSubmit={handleSubmit} className="space-y-4">
          <TextField label="Kode" required value={code} onChange={(e) => setCode(e.target.value)} />
          <TextField label="Nama" required value={name} onChange={(e) => setName(e.target.value)} />
          {tab === "customer" ? (
            <SelectField
              label="Level Harga Jual"
              required
              value={priceLevel}
              onChange={(e) => setPriceLevel(e.target.value)}
              options={[
                { value: "1", label: PRICE_LEVEL_LABELS[1] },
                { value: "2", label: PRICE_LEVEL_LABELS[2] },
                { value: "3", label: PRICE_LEVEL_LABELS[3] },
              ]}
            />
          ) : null}
        </form>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
        loading={deleteMutation.isPending}
        title={`Hapus ${activeTabLabel}?`}
        description={`Data "${deleteTarget?.name ?? ""}" akan dihapus dari daftar aktif.`}
      />
    </div>
  );
}

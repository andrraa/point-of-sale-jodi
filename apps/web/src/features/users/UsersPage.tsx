import type { UserRole } from "@pos/shared";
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
import { useAuth } from "../../lib/auth.js";

interface UserRow {
  id: number;
  fullName: string;
  username: string;
  role: UserRole;
  isActive: boolean;
}

export function UsersPage() {
  const { user: currentUser } = useAuth();
  const queryClient = useQueryClient();
  const { showSnackbar } = useSnackbar();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<UserRole>("cashier");
  const [isActive, setIsActive] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState<UserRow | null>(null);

  const query = useQuery<{ items: UserRow[] }>({
    queryKey: ["users"],
    queryFn: () => apiFetch("/api/users"),
  });

  const openCreate = () => {
    setEditingId(null);
    setFullName("");
    setUsername("");
    setPassword("");
    setRole("cashier");
    setIsActive(true);
    setDialogOpen(true);
  };

  const openEdit = (row: UserRow) => {
    setEditingId(row.id);
    setFullName(row.fullName);
    setUsername(row.username);
    setPassword("");
    setRole(row.role);
    setIsActive(row.isActive);
    setDialogOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: () => {
      const body: Record<string, unknown> = {
        fullName: fullName.trim(),
        username: username.trim(),
        role,
        isActive,
      };
      if (password) body.password = password;
      return apiFetch(editingId ? `/api/users/${editingId}` : "/api/users", {
        method: editingId ? "PATCH" : "POST",
        body,
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["users"] });
      setDialogOpen(false);
      showSnackbar(editingId ? "Pengguna diperbarui." : "Pengguna ditambahkan.");
    },
    onError: (err) => {
      showSnackbar(err instanceof ApiError ? err.message : "Gagal menyimpan pengguna.", "error");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiFetch(`/api/users/${id}`, { method: "DELETE" }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["users"] });
      setDeleteTarget(null);
      showSnackbar("Pengguna dihapus.");
    },
    onError: (err) => {
      showSnackbar(err instanceof ApiError ? err.message : "Gagal menghapus pengguna.", "error");
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    saveMutation.mutate();
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button icon={<Plus className="h-4 w-4" />} onClick={openCreate}>
          Tambah Pengguna
        </Button>
      </div>

      <DataTable
        loading={query.isLoading}
        rows={query.data?.items ?? []}
        rowKey={(r) => r.id}
        columns={[
          { key: "fullName", header: "Nama Lengkap", render: (r) => <span className="font-medium">{r.fullName}</span> },
          { key: "username", header: "Username", render: (r) => <span className="font-mono text-xs">{r.username}</span> },
          {
            key: "role",
            header: "Role",
            render: (r) => (
              <Badge tone={r.role === "admin" ? "primary" : "neutral"}>
                {r.role === "admin" ? "Admin" : "Kasir"}
              </Badge>
            ),
          },
          {
            key: "status",
            header: "Status",
            render: (r) => (
              <Badge tone={r.isActive ? "success" : "error"}>
                {r.isActive ? "Aktif" : "Nonaktif"}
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
                {r.id !== currentUser?.id ? (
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
        title={editingId ? "Ubah Pengguna" : "Tambah Pengguna"}
        maxWidthClass="max-w-md"
        actions={
          <>
            <Button variant="text" onClick={() => setDialogOpen(false)}>
              Batal
            </Button>
            <Button type="submit" form="user-form" loading={saveMutation.isPending}>
              Simpan
            </Button>
          </>
        }
      >
        <form id="user-form" onSubmit={handleSubmit} className="space-y-4">
          <TextField label="Nama Lengkap" required value={fullName} onChange={(e) => setFullName(e.target.value)} />
          <TextField label="Username" required value={username} onChange={(e) => setUsername(e.target.value)} />
          <TextField
            label={editingId ? "Password Baru (kosongkan jika tetap)" : "Password"}
            type="password"
            required={!editingId}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            helperText="Minimal 6 karakter."
          />
          <SelectField
            label="Role"
            value={role}
            onChange={(e) => setRole(e.target.value as UserRole)}
            options={[
              { value: "cashier", label: "Kasir" },
              { value: "admin", label: "Admin" },
            ]}
          />
          <label className="flex items-center gap-2.5 text-sm text-on-surface cursor-pointer">
            <input
              type="checkbox"
              checked={isActive}
              disabled={editingId === currentUser?.id}
              onChange={(e) => setIsActive(e.target.checked)}
              className="h-4 w-4 accent-primary"
            />
            Akun aktif (dapat login)
          </label>
        </form>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
        loading={deleteMutation.isPending}
        title="Hapus Pengguna?"
        description={`Akun "${deleteTarget?.username ?? ""}" akan dinonaktifkan dan sesi loginnya langsung dicabut.`}
      />
    </div>
  );
}

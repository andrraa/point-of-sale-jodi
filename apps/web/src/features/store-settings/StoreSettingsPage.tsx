import type { ReceiptPaperWidth } from "@pos/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Save } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import {
  Button,
  Card,
  SelectField,
  TextField,
  useSnackbar,
} from "../../components/m3/index.js";
import { ApiError, apiFetch } from "../../lib/api.js";
import { useAuth, type StoreInfo } from "../../lib/auth.js";

interface StoreResponse {
  store: StoreInfo;
}

export function StoreSettingsPage() {
  const { refreshSession } = useAuth();
  const { showSnackbar } = useSnackbar();

  const { data, isLoading, isError } = useQuery<StoreResponse>({
    queryKey: ["store-settings"],
    queryFn: () => apiFetch<StoreResponse>("/api/store-settings"),
  });

  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [receiptPaperWidth, setReceiptPaperWidth] = useState<ReceiptPaperWidth>("58mm");
  const [allowNegativeStock, setAllowNegativeStock] = useState(false);
  const [receiptFooter, setReceiptFooter] = useState("");

  useEffect(() => {
    if (!data?.store) return;
    setName(data.store.name);
    setAddress(data.store.address);
    setPhone(data.store.phone);
    setReceiptPaperWidth(data.store.receiptPaperWidth);
    setAllowNegativeStock(data.store.allowNegativeStock);
    setReceiptFooter(data.store.receiptFooter);
  }, [data]);

  const mutation = useMutation({
    mutationFn: () =>
      apiFetch<StoreResponse>("/api/store-settings", {
        method: "PATCH",
        body: {
          name: name.trim(),
          address: address.trim(),
          phone: phone.trim(),
          receiptPaperWidth,
          allowNegativeStock,
          receiptFooter: receiptFooter.trim(),
        },
      }),
    onSuccess: async () => {
      await refreshSession();
      showSnackbar("Pengaturan toko berhasil disimpan.");
    },
    onError: (err) => {
      showSnackbar(
        err instanceof ApiError ? err.message : "Gagal menyimpan pengaturan toko.",
        "error",
      );
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    mutation.mutate();
  };

  if (isLoading) {
    return (
      <div className="max-w-2xl space-y-4">
        <div className="h-8 w-56 rounded-xl bg-surface-container animate-pulse" />
        <div className="h-72 rounded-2xl bg-surface-container animate-pulse" />
      </div>
    );
  }

  if (isError) {
    return (
      <Card variant="outlined" className="max-w-2xl p-6 text-sm text-error">
        Gagal memuat pengaturan toko. Coba muat ulang halaman.
      </Card>
    );
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h2 className="text-xl font-medium text-on-surface">Identitas & Preferensi Toko</h2>
        <p className="mt-1 text-sm text-on-surface-variant">
          Informasi ini ditampilkan pada header aplikasi, struk belanja, dan aturan stok kasir.
        </p>
      </div>

      <Card variant="outlined" className="p-6">
        <form onSubmit={handleSubmit} className="space-y-5">
          <TextField
            label="Nama Toko"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Contoh: Toko Sumber Makmur"
          />

          <TextField
            label="Alamat Toko"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Alamat lengkap untuk header struk"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <TextField
              label="Nomor Telepon"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="0812xxxxxxxx"
            />

            <SelectField
              label="Ukuran Kertas Struk Thermal"
              value={receiptPaperWidth}
              onChange={(e) => setReceiptPaperWidth(e.target.value as ReceiptPaperWidth)}
              options={[
                { value: "58mm", label: "58 mm (Thermal Kecil)" },
                { value: "80mm", label: "80 mm (Thermal Lebar)" },
              ]}
            />
          </div>

          <TextField
            label="Catatan Footer Struk"
            value={receiptFooter}
            onChange={(e) => setReceiptFooter(e.target.value)}
            placeholder="Terima kasih atas kunjungan Anda"
          />

          <div className="flex items-start justify-between gap-4 rounded-2xl bg-surface-container-low p-4">
            <div>
              <p className="text-sm font-medium text-on-surface">Izinkan Stok Minus saat Checkout</p>
              <p className="mt-0.5 text-xs text-on-surface-variant">
                Jika nonaktif, kasir diblokir saat qty melebihi stok tersedia. Aktifkan hanya jika
                toko sering menjual barang sebelum faktur pembelian diinput.
              </p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer shrink-0 mt-0.5">
              <input
                type="checkbox"
                checked={allowNegativeStock}
                onChange={(e) => setAllowNegativeStock(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-12 h-7 rounded-full bg-surface-container-highest border border-outline peer-checked:bg-primary peer-checked:border-primary transition-colors after:content-[''] after:absolute after:top-1 after:left-1 after:h-5 after:w-5 after:rounded-full after:bg-outline peer-checked:after:bg-on-primary peer-checked:after:translate-x-5 after:transition-transform" />
            </label>
          </div>

          <div className="flex justify-end pt-2">
            <Button
              type="submit"
              loading={mutation.isPending}
              icon={<Save className="h-4 w-4" />}
            >
              Simpan Pengaturan
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}

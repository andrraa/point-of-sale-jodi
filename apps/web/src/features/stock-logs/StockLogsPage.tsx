import { formatDateTimeJakarta, formatNumber } from "@pos/shared";
import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { useState } from "react";
import { Badge, DataTable } from "../../components/m3/index.js";
import { apiFetch } from "../../lib/api.js";

interface StockLogRow {
  id: number;
  productCode: string;
  productName: string;
  userName: string;
  quantity: number;
  direction: "in" | "out";
  referenceType: string;
  description: string;
  createdAt: string;
}

const REF_LABELS: Record<string, string> = {
  sale: "Penjualan",
  sale_edit: "Ubah Penjualan",
  sale_cancel: "Batal Penjualan",
  purchase: "Pembelian",
  purchase_edit: "Ubah Pembelian",
  purchase_cancel: "Batal Pembelian",
  stock_taken: "Ambil Stok",
  manual_adjustment: "Penyesuaian",
  stock_reset: "Reset Stok",
};

export function StockLogsPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [direction, setDirection] = useState("");

  const params = new URLSearchParams({ page: String(page), pageSize: "20" });
  if (search) params.set("search", search);
  if (direction) params.set("direction", direction);

  const query = useQuery<{ items: StockLogRow[]; total: number }>({
    queryKey: ["stock-logs", params.toString()],
    queryFn: () => apiFetch(`/api/stock-logs?${params.toString()}`),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="h-4 w-4 text-on-surface-variant absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Cari kode barang, nama, atau keterangan..."
            className="h-10 w-full rounded-full border border-outline-variant bg-surface-container-lowest pl-10 pr-4 text-sm focus:border-primary focus:outline-none"
          />
        </div>

        <select
          aria-label="Filter arah stok"
          value={direction}
          onChange={(e) => {
            setDirection(e.target.value);
            setPage(1);
          }}
          className="h-10 rounded-full border border-outline-variant bg-surface-container-lowest px-3.5 text-xs text-on-surface"
        >
          <option value="">Semua Pergerakan</option>
          <option value="in">Stok Masuk (IN)</option>
          <option value="out">Stok Keluar (OUT)</option>
        </select>
      </div>

      <DataTable
        loading={query.isLoading}
        rows={query.data?.items ?? []}
        rowKey={(r) => r.id}
        page={page}
        pageSize={20}
        total={query.data?.total ?? 0}
        onPageChange={setPage}
        emptyTitle="Belum ada riwayat pergerakan stok"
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
          {
            key: "direction",
            header: "Arah",
            render: (r) => (
              <Badge tone={r.direction === "in" ? "success" : "warning"}>
                {r.direction === "in" ? "MASUK" : "KELUAR"}
              </Badge>
            ),
          },
          {
            key: "qty",
            header: "Qty",
            align: "right",
            render: (r) => (
              <span className="font-medium">
                {r.direction === "in" ? "+" : "-"}
                {formatNumber(r.quantity)}
              </span>
            ),
          },
          {
            key: "ref",
            header: "Sumber",
            render: (r) => <Badge tone="neutral">{REF_LABELS[r.referenceType] ?? r.referenceType}</Badge>,
          },
          { key: "desc", header: "Keterangan", render: (r) => r.description || "-" },
          { key: "user", header: "User", render: (r) => r.userName },
        ]}
      />
    </div>
  );
}

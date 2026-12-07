import { formatDateTimeJakarta, formatIdr, formatNumber } from "@pos/shared";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Boxes, ReceiptText, ShoppingCart, Wallet } from "lucide-react";
import { useNavigate } from "react-router";
import { Badge, Button, Card } from "../../components/m3/index.js";
import { apiFetch } from "../../lib/api.js";

interface DashboardResponse {
  kpi: {
    todaySalesCount: number;
    todayRevenue: number;
    unpaidDebtTotal: number;
    unpaidDebtCount: number;
    totalStockUnits: number;
    totalSkus: number;
    lowStockCount: number;
  };
  topProducts: {
    id: number;
    code: string;
    name: string;
    stockOut: number;
    stockTotal: number;
    unit: string;
  }[];
  recentSales: {
    id: number;
    invoice: string;
    customerName: string;
    cashierName: string;
    totalPrice: number;
    status: "paid" | "credit" | "cancelled";
    createdAt: string;
  }[];
  lowStockItems: {
    id: number;
    code: string;
    name: string;
    stockTotal: number;
    unit: string;
  }[];
}

export function DashboardPage() {
  const navigate = useNavigate();

  const { data, isLoading, isError } = useQuery<DashboardResponse>({
    queryKey: ["dashboard-summary"],
    queryFn: () => apiFetch("/api/dashboard/summary"),
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-28 rounded-2xl bg-surface-container animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="h-72 rounded-2xl bg-surface-container animate-pulse" />
          <div className="h-72 rounded-2xl bg-surface-container animate-pulse" />
        </div>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <Card variant="outlined" className="p-6 text-sm text-error">
        Gagal memuat ringkasan dashboard. Coba muat ulang halaman.
      </Card>
    );
  }

  const { kpi, topProducts, recentSales, lowStockItems } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-medium text-on-surface">Ringkasan Operasional</h2>
          <p className="text-xs text-on-surface-variant">
            Pantau omzet harian, piutang aktif, dan kesehatan stok toko.
          </p>
        </div>
        <Button icon={<ShoppingCart className="h-4 w-4" />} onClick={() => navigate("/cashier")}>
          Buka Kasir POS
        </Button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <Card variant="filled" className="p-5 space-y-2">
          <div className="flex items-center justify-between text-on-surface-variant">
            <span className="text-xs font-medium">Omzet Hari Ini</span>
            <ReceiptText className="h-4 w-4 text-primary" />
          </div>
          <p className="text-2xl font-medium tabular-nums text-primary">
            {formatIdr(kpi.todayRevenue)}
          </p>
          <p className="text-xs text-on-surface-variant tabular-nums">
            {formatNumber(kpi.todaySalesCount)} transaksi aktif
          </p>
        </Card>

        <Card variant="filled" className="p-5 space-y-2">
          <div className="flex items-center justify-between text-on-surface-variant">
            <span className="text-xs font-medium">Piutang Belum Lunas</span>
            <Wallet className="h-4 w-4 text-warning" />
          </div>
          <p className="text-2xl font-medium tabular-nums text-warning">
            {formatIdr(kpi.unpaidDebtTotal)}
          </p>
          <p className="text-xs text-on-surface-variant tabular-nums">
            {formatNumber(kpi.unpaidDebtCount)} nota belum lunas
          </p>
        </Card>

        <Card variant="filled" className="p-5 space-y-2">
          <div className="flex items-center justify-between text-on-surface-variant">
            <span className="text-xs font-medium">Total Unit Stok</span>
            <Boxes className="h-4 w-4 text-primary" />
          </div>
          <p className="text-2xl font-medium tabular-nums">{formatNumber(kpi.totalStockUnits)}</p>
          <p className="text-xs text-on-surface-variant tabular-nums">
            Dari {formatNumber(kpi.totalSkus)} SKU aktif
          </p>
        </Card>

        <Card variant="filled" className="p-5 space-y-2">
          <div className="flex items-center justify-between text-on-surface-variant">
            <span className="text-xs font-medium">Stok Menipis (&le; 5)</span>
            <AlertTriangle className="h-4 w-4 text-error" />
          </div>
          <p className="text-2xl font-medium tabular-nums text-error">
            {formatNumber(kpi.lowStockCount)}
          </p>
          <p className="text-xs text-on-surface-variant">SKU perlu restock</p>
        </Card>
      </div>

      {/* Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card variant="outlined" className="overflow-hidden">
          <div className="px-5 py-4 border-b border-outline-variant/60 flex items-center justify-between">
            <h3 className="text-sm font-medium">10 Transaksi Terakhir</h3>
          </div>
          {recentSales.length === 0 ? (
            <p className="p-6 text-sm text-on-surface-variant text-center">
              Belum ada transaksi penjualan.
            </p>
          ) : (
            <div className="divide-y divide-outline-variant/50">
              {recentSales.map((sale) => (
                <div key={sale.id} className="px-5 py-3 flex items-center justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-mono text-xs font-medium">{sale.invoice}</p>
                    <p className="text-xs text-on-surface-variant truncate">
                      {sale.customerName} &middot; {sale.cashierName} &middot;{" "}
                      {formatDateTimeJakarta(sale.createdAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Badge tone={sale.status === "paid" ? "success" : "warning"}>
                      {sale.status === "paid" ? "Lunas" : "Hutang"}
                    </Badge>
                    <span className="font-medium tabular-nums">{formatIdr(sale.totalPrice)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card variant="outlined" className="overflow-hidden">
          <div className="px-5 py-4 border-b border-outline-variant/60">
            <h3 className="text-sm font-medium">10 Barang Paling Banyak Keluar</h3>
          </div>
          {topProducts.length === 0 ? (
            <p className="p-6 text-sm text-on-surface-variant text-center">
              Belum ada data barang keluar.
            </p>
          ) : (
            <div className="divide-y divide-outline-variant/50">
              {topProducts.map((prod) => (
                <div key={prod.id} className="px-5 py-3 flex items-center justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium truncate">{prod.name}</p>
                    <p className="font-mono text-xs text-on-surface-variant">{prod.code}</p>
                  </div>
                  <div className="text-right shrink-0 tabular-nums">
                    <p className="font-medium text-primary">
                      {formatNumber(prod.stockOut)} {prod.unit} keluar
                    </p>
                    <p className="text-xs text-on-surface-variant">Sisa: {formatNumber(prod.stockTotal)}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {lowStockItems.length > 0 ? (
        <Card variant="outlined" className="overflow-hidden">
          <div className="px-5 py-4 border-b border-outline-variant/60">
            <h3 className="text-sm font-medium text-error">Daftar Barang Stok Menipis (&le; 5)</h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 divide-y sm:divide-y-0 sm:gap-2 p-3">
            {lowStockItems.map((item) => (
              <div
                key={item.id}
                className="rounded-xl bg-surface-container-low px-3.5 py-2.5 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-medium truncate">{item.name}</p>
                  <p className="font-mono text-[11px] text-on-surface-variant">{item.code}</p>
                </div>
                <Badge tone="error">
                  {item.stockTotal} {item.unit}
                </Badge>
              </div>
            ))}
          </div>
        </Card>
      ) : null}
    </div>
  );
}

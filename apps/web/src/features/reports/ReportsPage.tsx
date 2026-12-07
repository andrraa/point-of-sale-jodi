import { formatDateJakarta, formatIdr, formatNumber } from "@pos/shared";
import { useQuery } from "@tanstack/react-query";
import { Download, Printer } from "lucide-react";
import { useState } from "react";
import { Button, Card, DataTable } from "../../components/m3/index.js";
import { apiFetch } from "../../lib/api.js";
import { useAuth } from "../../lib/auth.js";
import { downloadReportPdf, type PdfColumn } from "../../lib/pdf-report.js";

type ReportTab = "sales-detail" | "sales-monthly" | "stocks" | "purchases" | "stock-takens";

const ALL_TABS: { key: ReportTab; label: string; adminOnly?: boolean }[] = [
  { key: "sales-detail", label: "Penjualan Detail" },
  { key: "sales-monthly", label: "Penjualan Bulanan" },
  { key: "stocks", label: "Stok Barang", adminOnly: true },
  { key: "purchases", label: "Pembelian", adminOnly: true },
  { key: "stock-takens", label: "Ambil Stok", adminOnly: true },
];

function getDefaultMonthRange(): { from: string; to: string } {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const lastDay = new Date(y, now.getMonth() + 1, 0).getDate();
  return { from: `${y}-${m}-01`, to: `${y}-${m}-${String(lastDay).padStart(2, "0")}` };
}

export function ReportsPage() {
  const { user, store } = useAuth();
  const defaults = getDefaultMonthRange();

  const visibleTabs = ALL_TABS.filter((t) => !t.adminOnly || user?.role === "admin");
  const [tab, setTab] = useState<ReportTab>("sales-detail");
  const [from, setFrom] = useState(defaults.from);
  const [to, setTo] = useState(defaults.to);
  const [lowStockOnly, setLowStockOnly] = useState(false);

  const queryStr = new URLSearchParams();
  if (tab !== "stocks") {
    if (from) queryStr.set("from", from);
    if (to) queryStr.set("to", to);
  } else if (lowStockOnly) {
    queryStr.set("lowStock", "true");
  }

  const reportQuery = useQuery<Record<string, unknown>>({
    queryKey: ["report", tab, queryStr.toString()],
    queryFn: () => apiFetch(`/api/reports/${tab}?${queryStr.toString()}`),
  });

  const storeName = store?.name ?? "Toko POS";
  const periodLabel = tab === "stocks" ? (lowStockOnly ? "Filter: Stok Menipis (<= 5)" : "Semua Barang Aktif") : `Periode: ${from} s/d ${to}`;

  const handleDownloadPdf = () => {
    const data = reportQuery.data;
    if (!data) return;

    if (tab === "sales-detail") {
      const rows = (data.rows as Record<string, unknown>[]) ?? [];
      const summary = data.summary as Record<string, number>;
      const columns: PdfColumn[] = [
        { label: "Tanggal", width: 1.3 },
        { label: "Nota", width: 1.7 },
        { label: "Customer", width: 1.6 },
        { label: "Barang", width: 2.4 },
        { label: "Qty", width: 0.7, align: "right" },
        { label: "Harga", width: 1.3, align: "right" },
        { label: "Diskon", width: 1.1, align: "right" },
        { label: "Total", width: 1.4, align: "right" },
      ];
      downloadReportPdf({
        fileName: `laporan-penjualan-detail-${from}-${to}.pdf`,
        storeName,
        title: "LAPORAN PENJUALAN DETAIL",
        subtitle: periodLabel,
        landscape: true,
        columns,
        rows: rows.map((r) => [
          formatDateJakarta(String(r.createdAt)),
          String(r.invoice),
          String(r.customerName),
          String(r.productName),
          formatNumber(Number(r.quantity)),
          formatIdr(Number(r.unitPrice)),
          formatIdr(Number(r.discountAmount)),
          formatIdr(Number(r.lineTotal)),
        ]),
        summaryLines: [
          `Total Qty: ${formatNumber(summary.totalQty ?? 0)} | Omzet: ${formatIdr(summary.totalRevenue ?? 0)} | Estimasi Laba Kotor: ${formatIdr(summary.grossProfit ?? 0)}`,
        ],
      });
    } else if (tab === "sales-monthly") {
      const rows = (data.rows as Record<string, unknown>[]) ?? [];
      const summary = data.summary as Record<string, number>;
      downloadReportPdf({
        fileName: `laporan-penjualan-bulanan-${from}-${to}.pdf`,
        storeName,
        title: "LAPORAN PENJUALAN BULANAN",
        subtitle: periodLabel,
        columns: [
          { label: "Bulan", width: 1.2 },
          { label: "Jumlah Nota", width: 1.2, align: "right" },
          { label: "Total Diskon", width: 1.5, align: "right" },
          { label: "Total Piutang", width: 1.5, align: "right" },
          { label: "Total Omzet", width: 1.8, align: "right" },
        ],
        rows: rows.map((r) => [
          String(r.month),
          formatNumber(Number(r.saleCount)),
          formatIdr(Number(r.totalDiscount)),
          formatIdr(Number(r.totalDebt)),
          formatIdr(Number(r.totalRevenue)),
        ]),
        summaryLines: [
          `Total Nota: ${formatNumber(summary.totalSales ?? 0)} | Total Omzet: ${formatIdr(summary.totalRevenue ?? 0)} | Total Piutang: ${formatIdr(summary.totalDebt ?? 0)}`,
        ],
      });
    } else if (tab === "stocks") {
      const rows = (data.rows as Record<string, unknown>[]) ?? [];
      const summary = data.summary as Record<string, number>;
      downloadReportPdf({
        fileName: `laporan-stok-barang.pdf`,
        storeName,
        title: "LAPORAN STOK BARANG",
        subtitle: periodLabel,
        landscape: true,
        columns: [
          { label: "Kode", width: 1.4 },
          { label: "Nama Barang", width: 2.5 },
          { label: "Kategori", width: 1.3 },
          { label: "Supplier", width: 1.4 },
          { label: "Stok", width: 0.8, align: "right" },
          { label: "Harga Beli", width: 1.3, align: "right" },
          { label: "Nilai Stok", width: 1.5, align: "right" },
        ],
        rows: rows.map((r) => [
          String(r.code),
          String(r.name),
          String(r.categoryName),
          String(r.supplierName ?? "-"),
          `${formatNumber(Number(r.stockTotal))} ${String(r.unit)}`,
          formatIdr(Number(r.purchasePrice)),
          formatIdr(Number(r.stockTotal) * Number(r.purchasePrice)),
        ]),
        summaryLines: [
          `Total SKU: ${formatNumber(summary.totalSkus ?? 0)} | Total Unit: ${formatNumber(summary.totalUnits ?? 0)} | Total Nilai Stok: ${formatIdr(summary.totalAssetValue ?? 0)}`,
        ],
      });
    } else if (tab === "purchases") {
      const rows = (data.rows as Record<string, unknown>[]) ?? [];
      const summary = data.summary as Record<string, number>;
      downloadReportPdf({
        fileName: `laporan-pembelian-${from}-${to}.pdf`,
        storeName,
        title: "LAPORAN PEMBELIAN",
        subtitle: periodLabel,
        columns: [
          { label: "Tanggal", width: 1.2 },
          { label: "No. Faktur", width: 1.6 },
          { label: "Supplier", width: 2 },
          { label: "Petugas", width: 1.4 },
          { label: "Total", width: 1.5, align: "right" },
        ],
        rows: rows.map((r) => [
          formatDateJakarta(String(r.createdAt)),
          String(r.invoice),
          String(r.supplierName),
          String(r.userName),
          formatIdr(Number(r.totalAmount)),
        ]),
        summaryLines: [
          `Total Faktur: ${formatNumber(summary.totalInvoices ?? 0)} | Total Pembelian: ${formatIdr(summary.totalAmount ?? 0)}`,
        ],
      });
    } else if (tab === "stock-takens") {
      const rows = (data.rows as Record<string, unknown>[]) ?? [];
      const summary = data.summary as Record<string, number>;
      downloadReportPdf({
        fileName: `laporan-ambil-stok-${from}-${to}.pdf`,
        storeName,
        title: "LAPORAN PENGAMBILAN STOK INTERNAL",
        subtitle: periodLabel,
        columns: [
          { label: "Tanggal", width: 1.2 },
          { label: "Barang", width: 2.3 },
          { label: "Qty", width: 0.8, align: "right" },
          { label: "Nilai", width: 1.4, align: "right" },
          { label: "Keterangan", width: 2 },
        ],
        rows: rows.map((r) => [
          formatDateJakarta(String(r.createdAt)),
          String(r.productName),
          formatNumber(Number(r.quantity)),
          formatIdr(Number(r.unitPrice) * Number(r.quantity)),
          String(r.description || "-"),
        ]),
        summaryLines: [
          `Total Unit: ${formatNumber(summary.totalQuantity ?? 0)} | Total Nilai: ${formatIdr(summary.totalValue ?? 0)}`,
        ],
      });
    }
  };

  const rows = (reportQuery.data?.rows as Record<string, unknown>[] | undefined) ?? [];
  const summary = (reportQuery.data?.summary as Record<string, number> | undefined) ?? {};

  return (
    <div className="space-y-4">
      {/* Header visible on A4 print */}
      <div className="hidden print:block mb-4 border-b border-black pb-2">
        <p className="text-base font-bold">{storeName}</p>
        <p className="text-sm font-semibold">
          Laporan {visibleTabs.find((t) => t.key === tab)?.label}
        </p>
        <p className="text-xs">{periodLabel}</p>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="inline-flex flex-wrap gap-1 rounded-full bg-surface-container p-1">
          {visibleTabs.map((item) => (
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

        <div className="flex flex-wrap items-center gap-2">
          {tab !== "stocks" ? (
            <>
              <input
                type="date"
                aria-label="Dari tanggal"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                className="h-10 rounded-full border border-outline-variant bg-surface-container-lowest px-3.5 text-xs"
              />
              <input
                type="date"
                aria-label="Sampai tanggal"
                value={to}
                onChange={(e) => setTo(e.target.value)}
                className="h-10 rounded-full border border-outline-variant bg-surface-container-lowest px-3.5 text-xs"
              />
            </>
          ) : (
            <label className="inline-flex items-center gap-2 rounded-full border border-outline-variant px-3.5 h-10 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={lowStockOnly}
                onChange={(e) => setLowStockOnly(e.target.checked)}
                className="accent-primary"
              />
              Hanya stok menipis (&le; 5)
            </label>
          )}

          <Button
            variant="outlined"
            size="sm"
            icon={<Printer className="h-4 w-4" />}
            onClick={() => window.print()}
          >
            Cetak A4
          </Button>
          <Button
            size="sm"
            disabled={reportQuery.isLoading}
            icon={<Download className="h-4 w-4" />}
            onClick={handleDownloadPdf}
          >
            Download PDF
          </Button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {tab === "sales-detail" ? (
          <>
            <SummaryCard label="Baris Item" value={formatNumber(summary.rowCount ?? 0)} />
            <SummaryCard label="Total Qty Terjual" value={formatNumber(summary.totalQty ?? 0)} />
            <SummaryCard label="Total Omzet" value={formatIdr(summary.totalRevenue ?? 0)} />
            <SummaryCard label="Estimasi Laba Kotor" value={formatIdr(summary.grossProfit ?? 0)} />
          </>
        ) : null}
        {tab === "sales-monthly" ? (
          <>
            <SummaryCard label="Total Nota" value={formatNumber(summary.totalSales ?? 0)} />
            <SummaryCard label="Total Omzet" value={formatIdr(summary.totalRevenue ?? 0)} />
            <SummaryCard label="Total Diskon" value={formatIdr(summary.totalDiscount ?? 0)} />
            <SummaryCard label="Total Piutang" value={formatIdr(summary.totalDebt ?? 0)} />
          </>
        ) : null}
        {tab === "stocks" ? (
          <>
            <SummaryCard label="Total SKU" value={formatNumber(summary.totalSkus ?? 0)} />
            <SummaryCard label="Total Unit" value={formatNumber(summary.totalUnits ?? 0)} />
            <SummaryCard label="Nilai Aset Stok" value={formatIdr(summary.totalAssetValue ?? 0)} />
          </>
        ) : null}
        {tab === "purchases" ? (
          <>
            <SummaryCard label="Total Faktur" value={formatNumber(summary.totalInvoices ?? 0)} />
            <SummaryCard label="Total Pembelian" value={formatIdr(summary.totalAmount ?? 0)} />
          </>
        ) : null}
        {tab === "stock-takens" ? (
          <>
            <SummaryCard label="Jumlah Catatan" value={formatNumber(summary.totalCount ?? 0)} />
            <SummaryCard label="Total Unit Diambil" value={formatNumber(summary.totalQuantity ?? 0)} />
            <SummaryCard label="Total Nilai" value={formatIdr(summary.totalValue ?? 0)} />
          </>
        ) : null}
      </div>

      {/* Report Table */}
      {tab === "sales-detail" ? (
        <DataTable
          loading={reportQuery.isLoading}
          rows={rows}
          rowKey={(r) => Number(r.id)}
          emptyTitle="Tidak ada penjualan pada periode ini"
          columns={[
            { key: "date", header: "Tanggal", render: (r) => formatDateJakarta(String(r.createdAt)) },
            { key: "invoice", header: "Nota", render: (r) => <span className="font-mono text-xs">{String(r.invoice)}</span> },
            { key: "customer", header: "Customer", render: (r) => String(r.customerName) },
            { key: "product", header: "Barang", render: (r) => String(r.productName) },
            { key: "qty", header: "Qty", align: "right", render: (r) => formatNumber(Number(r.quantity)) },
            { key: "price", header: "Harga", align: "right", render: (r) => formatIdr(Number(r.unitPrice)) },
            { key: "disc", header: "Diskon", align: "right", render: (r) => formatIdr(Number(r.discountAmount)) },
            { key: "total", header: "Total", align: "right", render: (r) => <span className="font-medium">{formatIdr(Number(r.lineTotal))}</span> },
          ]}
        />
      ) : null}

      {tab === "sales-monthly" ? (
        <DataTable
          loading={reportQuery.isLoading}
          rows={rows}
          rowKey={(r) => String(r.month)}
          emptyTitle="Tidak ada penjualan bulanan pada periode ini"
          columns={[
            { key: "month", header: "Bulan", render: (r) => <span className="font-mono font-medium">{String(r.month)}</span> },
            { key: "count", header: "Jumlah Nota", align: "right", render: (r) => formatNumber(Number(r.saleCount)) },
            { key: "disc", header: "Total Diskon", align: "right", render: (r) => formatIdr(Number(r.totalDiscount)) },
            { key: "debt", header: "Total Piutang", align: "right", render: (r) => formatIdr(Number(r.totalDebt)) },
            { key: "rev", header: "Total Omzet", align: "right", render: (r) => <span className="font-medium">{formatIdr(Number(r.totalRevenue))}</span> },
          ]}
        />
      ) : null}

      {tab === "stocks" ? (
        <DataTable
          loading={reportQuery.isLoading}
          rows={rows}
          rowKey={(r) => Number(r.id)}
          emptyTitle="Tidak ada data stok"
          columns={[
            { key: "code", header: "Kode", render: (r) => <span className="font-mono text-xs">{String(r.code)}</span> },
            { key: "name", header: "Nama Barang", render: (r) => String(r.name) },
            { key: "cat", header: "Kategori", render: (r) => String(r.categoryName) },
            { key: "sup", header: "Supplier", render: (r) => String(r.supplierName ?? "-") },
            { key: "qty", header: "Stok", align: "right", render: (r) => `${formatNumber(Number(r.stockTotal))} ${String(r.unit)}` },
            { key: "cost", header: "Harga Beli", align: "right", render: (r) => formatIdr(Number(r.purchasePrice)) },
            {
              key: "val",
              header: "Nilai Stok",
              align: "right",
              render: (r) => <span className="font-medium">{formatIdr(Number(r.stockTotal) * Number(r.purchasePrice))}</span>,
            },
          ]}
        />
      ) : null}

      {tab === "purchases" ? (
        <DataTable
          loading={reportQuery.isLoading}
          rows={rows}
          rowKey={(r) => Number(r.id)}
          emptyTitle="Tidak ada pembelian pada periode ini"
          columns={[
            { key: "date", header: "Tanggal", render: (r) => formatDateJakarta(String(r.createdAt)) },
            { key: "inv", header: "Faktur", render: (r) => <span className="font-mono text-xs">{String(r.invoice)}</span> },
            { key: "sup", header: "Supplier", render: (r) => String(r.supplierName) },
            { key: "user", header: "Petugas", render: (r) => String(r.userName) },
            { key: "total", header: "Total", align: "right", render: (r) => <span className="font-medium">{formatIdr(Number(r.totalAmount))}</span> },
          ]}
        />
      ) : null}

      {tab === "stock-takens" ? (
        <DataTable
          loading={reportQuery.isLoading}
          rows={rows}
          rowKey={(r) => Number(r.id)}
          emptyTitle="Tidak ada pengambilan stok pada periode ini"
          columns={[
            { key: "date", header: "Tanggal", render: (r) => formatDateJakarta(String(r.createdAt)) },
            { key: "prod", header: "Barang", render: (r) => String(r.productName) },
            { key: "qty", header: "Qty", align: "right", render: (r) => formatNumber(Number(r.quantity)) },
            { key: "val", header: "Nilai", align: "right", render: (r) => formatIdr(Number(r.unitPrice) * Number(r.quantity)) },
            { key: "desc", header: "Keterangan", render: (r) => String(r.description || "-") },
          ]}
        />
      ) : null}
    </div>
  );
}

function SummaryCard({ label, value }: { label: string; value: string }) {
  return (
    <Card variant="filled" className="p-4">
      <p className="text-xs text-on-surface-variant">{label}</p>
      <p className="mt-1 text-lg font-medium tabular-nums">{value}</p>
    </Card>
  );
}

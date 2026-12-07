import { ChevronLeft, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "./Button.js";

export interface Column<T> {
  key: string;
  header: string;
  align?: "left" | "right" | "center";
  render: (row: T) => ReactNode;
}

interface DataTableProps<T> {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string | number;
  loading?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  page?: number;
  pageSize?: number;
  total?: number;
  onPageChange?: (page: number) => void;
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  loading = false,
  emptyTitle = "Belum ada data",
  emptyDescription = "Data akan muncul di sini setelah ditambahkan.",
  page,
  pageSize,
  total,
  onPageChange,
}: DataTableProps<T>) {
  const totalPages =
    page && pageSize && total !== undefined ? Math.max(1, Math.ceil(total / pageSize)) : 1;

  const hasPagination =
    page !== undefined && pageSize !== undefined && total !== undefined && onPageChange !== undefined;

  const actionCol = columns.find((c) => c.key === "actions");
  const dataCols = columns.filter((c) => c.key !== "actions");
  const primaryCol = dataCols[0];
  const detailCols = dataCols.slice(1);

  const renderPagination = (standalone: boolean) => {
    if (!hasPagination) return null;
    return (
      <div
        className={`flex items-center justify-between gap-2 px-3 sm:px-4 py-2.5 text-xs text-on-surface-variant ${
          standalone
            ? "rounded-2xl border border-outline-variant bg-surface-container-low/60"
            : "border-t border-outline-variant/60 bg-surface-container-low/50"
        }`}
      >
        <span className="tabular-nums whitespace-nowrap">
          <span className="sm:hidden">
            {total} data &middot; Hal. {page}/{totalPages}
          </span>
          <span className="hidden sm:inline">
            Total {total} data (Hal. {page} dari {totalPages})
          </span>
        </span>
        <div className="flex items-center gap-1 shrink-0">
          <Button
            variant="text"
            size="sm"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
            aria-label="Halaman sebelumnya"
            className="px-2 sm:px-3.5"
            icon={<ChevronLeft className="h-4 w-4" />}
          >
            <span className="hidden sm:inline">Sebelumnya</span>
          </Button>
          <Button
            variant="text"
            size="sm"
            disabled={page >= totalPages}
            onClick={() => onPageChange(page + 1)}
            aria-label="Halaman berikutnya"
            className="px-2 sm:px-3.5"
          >
            <span className="hidden sm:inline">Berikutnya</span>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Mobile (< md): Automatic Material 3 Card List — zero horizontal scroll */}
      <div className="md:hidden print:hidden space-y-2.5">
        {loading ? (
          Array.from({ length: 3 }).map((_, idx) => (
            <div
              key={idx}
              className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-4 space-y-3"
            >
              <div className="h-5 w-40 rounded bg-surface-container animate-pulse" />
              <div className="space-y-2">
                <div className="h-4 w-full rounded bg-surface-container animate-pulse" />
                <div className="h-4 w-3/4 rounded bg-surface-container animate-pulse" />
              </div>
            </div>
          ))
        ) : rows.length === 0 ? (
          <div className="rounded-2xl border border-outline-variant bg-surface-container-lowest px-6 py-12 text-center">
            <p className="text-sm font-medium text-on-surface">{emptyTitle}</p>
            <p className="mt-1 text-xs text-on-surface-variant">{emptyDescription}</p>
          </div>
        ) : (
          rows.map((row) => (
            <div
              key={rowKey(row)}
              className="rounded-2xl border border-outline-variant bg-surface-container-lowest p-4 transition-colors duration-150"
            >
              {primaryCol ? (
                <div className="text-sm text-on-surface pb-2.5 border-b border-outline-variant/40">
                  {primaryCol.render(row)}
                </div>
              ) : null}

              {detailCols.length > 0 ? (
                <dl className="mt-2.5 space-y-2">
                  {detailCols.map((col) => (
                    <div
                      key={col.key}
                      className="flex items-start justify-between gap-3 text-xs"
                    >
                      <dt className="text-on-surface-variant shrink-0 pt-0.5">{col.header}</dt>
                      <dd className="text-right text-sm text-on-surface tabular-nums min-w-0">
                        {col.render(row)}
                      </dd>
                    </div>
                  ))}
                </dl>
              ) : null}

              {actionCol ? (
                <div className="mt-3 pt-2.5 border-t border-outline-variant/40 flex flex-wrap items-center justify-end gap-1">
                  {actionCol.render(row)}
                </div>
              ) : null}
            </div>
          ))
        )}

        {renderPagination(true)}
      </div>

      {/* Desktop / Tablet (md+): Full Material 3 Data Table */}
      <div className="hidden md:block print:block rounded-2xl border border-outline-variant bg-surface-container-lowest overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="bg-surface-container-low border-b border-outline-variant/70 text-left">
                {columns.map((col) => (
                  <th
                    key={col.key}
                    className={`px-4 py-3 text-xs font-medium text-on-surface-variant whitespace-nowrap ${
                      col.align === "right"
                        ? "text-right"
                        : col.align === "center"
                          ? "text-center"
                          : "text-left"
                    }`}
                  >
                    {col.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant/50">
              {loading ? (
                Array.from({ length: 5 }).map((_, idx) => (
                  <tr key={idx}>
                    {columns.map((col) => (
                      <td key={col.key} className="px-4 py-3.5">
                        <div className="h-4 w-24 rounded bg-surface-container animate-pulse" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={columns.length} className="px-6 py-12 text-center">
                    <p className="text-sm font-medium text-on-surface">{emptyTitle}</p>
                    <p className="mt-1 text-xs text-on-surface-variant">{emptyDescription}</p>
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr
                    key={rowKey(row)}
                    className="hover:bg-surface-container-low/70 transition-colors duration-150"
                  >
                    {columns.map((col) => (
                      <td
                        key={col.key}
                        className={`px-4 py-3 text-on-surface align-middle ${
                          col.align === "right"
                            ? "text-right tabular-nums"
                            : col.align === "center"
                              ? "text-center"
                              : "text-left"
                        }`}
                      >
                        {col.render(row)}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {renderPagination(false)}
      </div>
    </>
  );
}

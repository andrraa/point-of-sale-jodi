import { ChevronLeft, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "./Button.js";

export interface Column<T> {
  key: string;
  header: string;
  align?: "left" | "right" | "center";
  stickyRight?: boolean;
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

  const isStickyAction = (col: Column<T>) => col.stickyRight ?? col.key === "actions";

  return (
    <div className="rounded-2xl border border-outline-variant bg-surface-container-lowest overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="bg-surface-container-low border-b border-outline-variant/70 text-left">
              {columns.map((col) => {
                const sticky = isStickyAction(col);
                return (
                  <th
                    key={col.key}
                    className={`px-4 py-3 text-xs font-medium text-on-surface-variant whitespace-nowrap ${
                      col.align === "right"
                        ? "text-right"
                        : col.align === "center"
                          ? "text-center"
                          : "text-left"
                    } ${
                      sticky
                        ? "sticky right-0 z-10 bg-surface-container-low border-l border-outline-variant/50 shadow-[-6px_0_12px_-8px_rgba(0,0,0,0.35)] lg:static lg:border-l-0 lg:shadow-none"
                        : ""
                    }`}
                  >
                    {col.header}
                  </th>
                );
              })}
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
                  className="group hover:bg-surface-container-low/70 transition-colors duration-150"
                >
                  {columns.map((col) => {
                    const sticky = isStickyAction(col);
                    return (
                      <td
                        key={col.key}
                        className={`px-4 py-3 text-on-surface align-middle ${
                          col.align === "right"
                            ? "text-right tabular-nums"
                            : col.align === "center"
                              ? "text-center"
                              : "text-left"
                        } ${
                          sticky
                            ? "sticky right-0 z-10 whitespace-nowrap bg-surface-container-lowest group-hover:bg-surface-container-low border-l border-outline-variant/40 shadow-[-6px_0_12px_-8px_rgba(0,0,0,0.35)] transition-colors duration-150 lg:static lg:bg-transparent lg:border-l-0 lg:shadow-none"
                            : ""
                        }`}
                      >
                        {col.render(row)}
                      </td>
                    );
                  })}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {page !== undefined && pageSize !== undefined && total !== undefined && onPageChange ? (
        <div className="flex items-center justify-between gap-2 border-t border-outline-variant/60 bg-surface-container-low/50 px-3 sm:px-4 py-2.5 text-xs text-on-surface-variant">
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
      ) : null}
    </div>
  );
}

import { X } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { useAnimatedPresence } from "../../lib/useAnimatedPresence.js";

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  actions?: ReactNode;
  maxWidthClass?: string;
}

export function Dialog({
  open,
  onClose,
  title,
  subtitle,
  children,
  actions,
  maxWidthClass = "max-w-lg",
}: DialogProps) {
  const { mounted, visible } = useAnimatedPresence(open, 160);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!mounted) return null;

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center p-4 transition-[background-color,opacity] ${
        visible
          ? "bg-black/50 opacity-100 duration-200 m3-ease-enter"
          : "bg-black/0 opacity-0 duration-150 m3-ease-exit pointer-events-none"
      }`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="m3-dialog-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full ${maxWidthClass} rounded-[28px] bg-surface-container-high p-6 shadow-xl border border-outline-variant/40 max-h-[90vh] flex flex-col transition-[opacity,transform] ${
          visible
            ? "opacity-100 scale-100 translate-y-0 duration-200 m3-ease-enter"
            : "opacity-0 scale-95 translate-y-2 duration-150 m3-ease-exit"
        }`}
      >
        <div className="flex items-start justify-between gap-4 pb-4">
          <div className="min-w-0">
            <h2 id="m3-dialog-title" className="text-lg font-medium text-on-surface">
              {title}
            </h2>
            {subtitle ? <p className="mt-1 text-sm text-on-surface-variant">{subtitle}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-on-surface-variant hover:bg-on-surface/8 active:scale-95 transition-[background-color,transform] duration-150 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-y-auto flex-1">{children}</div>

        {actions ? <div className="mt-6 flex items-center justify-end gap-2">{actions}</div> : null}
      </div>
    </div>
  );
}

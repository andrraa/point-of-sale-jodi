import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";

type SnackbarTone = "default" | "success" | "error" | "info";

interface ToastItem {
  id: number;
  text: string;
  tone: SnackbarTone;
  exiting: boolean;
}

interface SnackbarContextValue {
  showSnackbar: (text: string, tone?: SnackbarTone) => void;
}

const MAX_TOASTS = 3;
const AUTO_DISMISS_MS = 3800;
const EXIT_ANIM_MS = 160;

const SnackbarContext = createContext<SnackbarContextValue | null>(null);

export function SnackbarProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<number, number>>(new Map());

  const dismissToast = useCallback((id: number) => {
    const existingTimer = timersRef.current.get(id);
    if (existingTimer) {
      window.clearTimeout(existingTimer);
      timersRef.current.delete(id);
    }

    setToasts((prev) => prev.map((t) => (t.id === id ? { ...t, exiting: true } : t)));
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, EXIT_ANIM_MS);
  }, []);

  const showSnackbar = useCallback(
    (text: string, tone: SnackbarTone = "default") => {
      const id = Date.now() + Math.floor(Math.random() * 1000);

      setToasts((prev) => {
        const next = [...prev, { id, text, tone, exiting: false }];
        if (next.length > MAX_TOASTS) {
          const overflow = next.slice(0, next.length - MAX_TOASTS);
          for (const item of overflow) {
            const timer = timersRef.current.get(item.id);
            if (timer) {
              window.clearTimeout(timer);
              timersRef.current.delete(item.id);
            }
          }
          return next.slice(-MAX_TOASTS);
        }
        return next;
      });

      const timer = window.setTimeout(() => dismissToast(id), AUTO_DISMISS_MS);
      timersRef.current.set(id, timer);
    },
    [dismissToast],
  );

  return (
    <SnackbarContext.Provider value={{ showSnackbar }}>
      {children}
      {toasts.length > 0 ? (
        <div
          aria-live="polite"
          className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-5 sm:bottom-5 z-50 flex flex-col items-center sm:items-end gap-2 pointer-events-none no-print"
        >
          {toasts.map((toast) => {
            const isError = toast.tone === "error";
            const isInfo = toast.tone === "info";
            return (
              <div
                key={toast.id}
                role={isError ? "alert" : "status"}
                className={`pointer-events-auto flex items-center gap-3 w-full sm:w-auto sm:min-w-[300px] sm:max-w-md rounded-2xl px-4 py-3 text-sm font-medium shadow-lg border ${
                  toast.exiting ? "m3-toast-exit" : "m3-toast-enter"
                } ${
                  isError
                    ? "bg-error-container text-on-error-container border-error/25"
                    : "bg-inverse-surface text-inverse-on-surface border-outline-variant/20"
                }`}
              >
                {isError ? (
                  <AlertCircle className="h-4 w-4 shrink-0 text-error" />
                ) : isInfo ? (
                  <Info className="h-4 w-4 shrink-0 text-primary-container" />
                ) : (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
                )}

                <span className="flex-1 leading-snug">{toast.text}</span>

                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  aria-label="Tutup notifikasi"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full opacity-75 hover:opacity-100 hover:bg-current/10 active:scale-95 transition-[opacity,background-color,transform] duration-150 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            );
          })}
        </div>
      ) : null}
    </SnackbarContext.Provider>
  );
}

export function useSnackbar(): SnackbarContextValue {
  const ctx = useContext(SnackbarContext);
  if (!ctx) {
    throw new Error("useSnackbar must be used within SnackbarProvider");
  }
  return ctx;
}

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";

type SnackbarTone = "default" | "error";

interface SnackbarMessage {
  id: number;
  text: string;
  tone: SnackbarTone;
}

interface SnackbarContextValue {
  showSnackbar: (text: string, tone?: SnackbarTone) => void;
}

const SnackbarContext = createContext<SnackbarContextValue | null>(null);

export function SnackbarProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<SnackbarMessage | null>(null);

  const showSnackbar = useCallback((text: string, tone: SnackbarTone = "default") => {
    const id = Date.now();
    setMessage({ id, text, tone });
    window.setTimeout(() => {
      setMessage((prev) => (prev?.id === id ? null : prev));
    }, 3500);
  }, []);

  return (
    <SnackbarContext.Provider value={{ showSnackbar }}>
      {children}
      {message ? (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-xl px-4 py-3 text-sm font-medium shadow-lg no-print ${
            message.tone === "error"
              ? "bg-error-container text-on-error-container"
              : "bg-inverse-surface text-inverse-on-surface"
          }`}
        >
          {message.text}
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

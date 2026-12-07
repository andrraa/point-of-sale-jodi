import type { ReceiptPaperWidth, UserRole } from "@pos/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useContext, type ReactNode } from "react";
import { ApiError, apiFetch } from "./api.js";

export interface AuthUser {
  id: number;
  fullName: string;
  username: string;
  role: UserRole;
}

export interface StoreInfo {
  id: number;
  name: string;
  address: string;
  phone: string;
  receiptPaperWidth: ReceiptPaperWidth;
  allowNegativeStock: boolean;
  receiptFooter: string;
}

interface MeResponse {
  user: AuthUser;
  store: StoreInfo | null;
}

interface AuthContextValue {
  user: AuthUser | null;
  store: StoreInfo | null;
  isLoading: boolean;
  setSessionData: (data: MeResponse) => void;
  refreshSession: () => Promise<void>;
  logout: () => Promise<void>;
}

const AUTH_QUERY_KEY = ["auth", "me"] as const;

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery<MeResponse | null>({
    queryKey: AUTH_QUERY_KEY,
    queryFn: async () => {
      try {
        return await apiFetch<MeResponse>("/api/auth/me");
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          return null;
        }
        throw err;
      }
    },
    staleTime: 60_000,
    retry: false,
  });

  const setSessionData = (next: MeResponse) => {
    queryClient.setQueryData(AUTH_QUERY_KEY, next);
  };

  const refreshSession = async () => {
    await queryClient.invalidateQueries({ queryKey: AUTH_QUERY_KEY });
  };

  const logout = async () => {
    try {
      await apiFetch("/api/auth/logout", { method: "POST" });
    } finally {
      queryClient.setQueryData(AUTH_QUERY_KEY, null);
      queryClient.clear();
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user: data?.user ?? null,
        store: data?.store ?? null,
        isLoading,
        setSessionData,
        refreshSession,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return ctx;
}

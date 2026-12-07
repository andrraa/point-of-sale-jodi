import type { ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router";
import { AppShell } from "./components/AppShell.js";
import { SnackbarProvider } from "./components/m3/index.js";
import { LoginPage } from "./features/auth/LoginPage.js";
import { CustomersPage } from "./features/customers/CustomersPage.js";
import { MasterDataPage } from "./features/master/MasterDataPage.js";
import { PlaceholderPage } from "./features/placeholder/PlaceholderPage.js";
import { ProductsPage } from "./features/products/ProductsPage.js";
import { StockLogsPage } from "./features/stock-logs/StockLogsPage.js";
import { StockTakensPage } from "./features/stock-takens/StockTakensPage.js";
import { StoreSettingsPage } from "./features/store-settings/StoreSettingsPage.js";
import { SuppliersPage } from "./features/suppliers/SuppliersPage.js";
import { UsersPage } from "./features/users/UsersPage.js";
import { AuthProvider, useAuth } from "./lib/auth.js";
import { ThemeProvider } from "./lib/theme.js";

function FullscreenLoader() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-surface text-on-surface-variant">
      <div className="h-8 w-8 animate-spin rounded-full border-3 border-primary border-t-transparent" />
      <p className="text-sm">Memuat sesi...</p>
    </div>
  );
}

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, isLoading } = useAuth();
  if (isLoading) return <FullscreenLoader />;
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

function RequireAdmin({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  if (user?.role !== "admin") return <Navigate to="/cashier" replace />;
  return children;
}

function GuestOnly({ children }: { children: ReactNode }) {
  const { user, isLoading } = useAuth();
  if (isLoading) return <FullscreenLoader />;
  if (user) {
    return <Navigate to={user.role === "cashier" ? "/cashier" : "/"} replace />;
  }
  return children;
}

export function App() {
  return (
    <ThemeProvider>
      <SnackbarProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              <Route
                path="/login"
                element={
                  <GuestOnly>
                    <LoginPage />
                  </GuestOnly>
                }
              />

              <Route
                element={
                  <RequireAuth>
                    <AppShell />
                  </RequireAuth>
                }
              >
                <Route
                  path="/"
                  element={
                    <PlaceholderPage
                      title="Dashboard Ringkasan Toko"
                      phase="Phase 5"
                      description="Ringkasan omzet harian, piutang belum lunas, stok menipis, dan 10 barang terlaris."
                    />
                  }
                />
                <Route
                  path="/cashier"
                  element={
                    <PlaceholderPage
                      title="Kasir POS"
                      phase="Phase 4"
                      description="Layar kasir keyboard-driven (F1-F6), scan barcode HID, 3 tier harga otomatis, dan cetak struk thermal."
                    />
                  }
                />
                <Route
                  path="/reports"
                  element={
                    <PlaceholderPage
                      title="Laporan"
                      phase="Phase 5"
                      description="Laporan Penjualan Detail, Bulanan, Stok, Pembelian, dan Pengambilan Stok dengan print A4 dan download PDF."
                    />
                  }
                />

                <Route
                  path="/sales"
                  element={
                    <RequireAdmin>
                      <PlaceholderPage
                        title="Riwayat Penjualan"
                        phase="Phase 4"
                        description="Daftar penjualan, cetak ulang struk, ubah qty item, dan pembatalan transaksi atomik."
                      />
                    </RequireAdmin>
                  }
                />
                <Route
                  path="/products"
                  element={
                    <RequireAdmin>
                      <ProductsPage />
                    </RequireAdmin>
                  }
                />
                <Route
                  path="/purchases"
                  element={
                    <RequireAdmin>
                      <PlaceholderPage
                        title="Pembelian"
                        phase="Phase 3"
                        description="Input faktur pembelian supplier dengan penambahan stok otomatis dan audit log."
                      />
                    </RequireAdmin>
                  }
                />
                <Route
                  path="/stock-logs"
                  element={
                    <RequireAdmin>
                      <StockLogsPage />
                    </RequireAdmin>
                  }
                />
                <Route
                  path="/stock-takens"
                  element={
                    <RequireAdmin>
                      <StockTakensPage />
                    </RequireAdmin>
                  }
                />
                <Route
                  path="/customers"
                  element={
                    <RequireAdmin>
                      <CustomersPage />
                    </RequireAdmin>
                  }
                />
                <Route
                  path="/suppliers"
                  element={
                    <RequireAdmin>
                      <SuppliersPage />
                    </RequireAdmin>
                  }
                />
                <Route
                  path="/master"
                  element={
                    <RequireAdmin>
                      <MasterDataPage />
                    </RequireAdmin>
                  }
                />
                <Route
                  path="/users"
                  element={
                    <RequireAdmin>
                      <UsersPage />
                    </RequireAdmin>
                  }
                />
                <Route
                  path="/settings"
                  element={
                    <RequireAdmin>
                      <StoreSettingsPage />
                    </RequireAdmin>
                  }
                />
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </SnackbarProvider>
    </ThemeProvider>
  );
}

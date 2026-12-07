import type { UserRole } from "@pos/shared";
import {
  ArrowDownToLine,
  BarChart3,
  Boxes,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PackageMinus,
  ReceiptText,
  Settings,
  ShoppingCart,
  SlidersHorizontal,
  Store,
  Sun,
  Truck,
  UserCog,
  Users,
  X,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router";
import { useAuth } from "../lib/auth.js";
import { useTheme } from "../lib/theme.js";
import { Badge } from "./m3/index.js";

interface NavItem {
  to: string;
  label: string;
  icon: ReactNode;
  roles: UserRole[];
  section: "Utama" | "Inventori" | "Master" | "Sistem";
}

const NAV_ITEMS: NavItem[] = [
  {
    to: "/",
    label: "Dashboard",
    icon: <LayoutDashboard className="h-5 w-5" />,
    roles: ["admin", "cashier"],
    section: "Utama",
  },
  {
    to: "/cashier",
    label: "Kasir POS",
    icon: <ShoppingCart className="h-5 w-5" />,
    roles: ["admin", "cashier"],
    section: "Utama",
  },
  {
    to: "/sales",
    label: "Penjualan",
    icon: <ReceiptText className="h-5 w-5" />,
    roles: ["admin"],
    section: "Utama",
  },
  {
    to: "/products",
    label: "Stok Barang",
    icon: <Boxes className="h-5 w-5" />,
    roles: ["admin"],
    section: "Inventori",
  },
  {
    to: "/purchases",
    label: "Pembelian",
    icon: <ArrowDownToLine className="h-5 w-5" />,
    roles: ["admin"],
    section: "Inventori",
  },
  {
    to: "/stock-logs",
    label: "Riwayat Stok",
    icon: <History className="h-5 w-5" />,
    roles: ["admin"],
    section: "Inventori",
  },
  {
    to: "/stock-takens",
    label: "Ambil Stok",
    icon: <PackageMinus className="h-5 w-5" />,
    roles: ["admin"],
    section: "Inventori",
  },
  {
    to: "/customers",
    label: "Customer & Piutang",
    icon: <Users className="h-5 w-5" />,
    roles: ["admin"],
    section: "Master",
  },
  {
    to: "/suppliers",
    label: "Supplier",
    icon: <Truck className="h-5 w-5" />,
    roles: ["admin"],
    section: "Master",
  },
  {
    to: "/master",
    label: "Kategori, Rak & Wilayah",
    icon: <SlidersHorizontal className="h-5 w-5" />,
    roles: ["admin"],
    section: "Master",
  },
  {
    to: "/reports",
    label: "Laporan",
    icon: <BarChart3 className="h-5 w-5" />,
    roles: ["admin", "cashier"],
    section: "Sistem",
  },
  {
    to: "/users",
    label: "Pengguna",
    icon: <UserCog className="h-5 w-5" />,
    roles: ["admin"],
    section: "Sistem",
  },
  {
    to: "/settings",
    label: "Pengaturan Toko",
    icon: <Settings className="h-5 w-5" />,
    roles: ["admin"],
    section: "Sistem",
  },
];

const SECTIONS: NavItem["section"][] = ["Utama", "Inventori", "Master", "Sistem"];

export function AppShell() {
  const { user, store, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  if (!user) return null;

  const visibleItems = NAV_ITEMS.filter((item) => item.roles.includes(user.role));
  const currentItem =
    visibleItems.find((item) =>
      item.to === "/" ? location.pathname === "/" : location.pathname.startsWith(item.to),
    ) ?? visibleItems[0];

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  const renderNav = (onSelect?: () => void) => (
    <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Menu utama">
      {SECTIONS.map((section) => {
        const items = visibleItems.filter((item) => item.section === section);
        if (items.length === 0) return null;
        return (
          <div key={section} className="space-y-1">
            <p className="px-3 pb-1 text-[11px] font-medium uppercase tracking-wider text-on-surface-variant">
              {section}
            </p>
            {items.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === "/"}
                onClick={onSelect}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-full px-4 py-2.5 text-sm font-medium transition-colors duration-150 ${
                    isActive
                      ? "bg-secondary-container text-on-secondary-container"
                      : "text-on-surface-variant hover:bg-on-surface/8 hover:text-on-surface"
                  }`
                }
              >
                {item.icon}
                <span className="truncate">{item.label}</span>
              </NavLink>
            ))}
          </div>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen flex bg-surface text-on-surface">
      {/* Desktop M3 Navigation Drawer */}
      <aside className="hidden lg:flex lg:w-68 lg:flex-col bg-surface-container-low border-r border-outline-variant/60 shrink-0 no-print">
        <div className="h-16 px-5 flex items-center gap-3 border-b border-outline-variant/50">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-primary-container text-on-primary-container">
            <Store className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-medium text-on-surface truncate">{store?.name ?? "Toko POS"}</p>
            <p className="text-xs text-on-surface-variant">Point of Sale</p>
          </div>
        </div>
        {renderNav()}
      </aside>

      {/* Mobile Modal Navigation Drawer */}
      {drawerOpen ? (
        <div
          className="fixed inset-0 z-40 flex lg:hidden bg-black/45 no-print"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setDrawerOpen(false);
          }}
        >
          <aside className="w-72 max-w-[82vw] h-full bg-surface-container-low flex flex-col rounded-r-3xl shadow-xl">
            <div className="h-16 px-5 flex items-center justify-between border-b border-outline-variant/50">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary-container text-on-primary-container">
                  <Store className="h-5 w-5" />
                </div>
                <p className="text-sm font-medium truncate">{store?.name ?? "Toko POS"}</p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Tutup menu"
                className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-on-surface/8 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderNav(() => setDrawerOpen(false))}
          </aside>
        </div>
      ) : null}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 px-4 lg:px-6 flex items-center justify-between gap-4 bg-surface border-b border-outline-variant/60 sticky top-0 z-20 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Buka menu navigasi"
              className="lg:hidden flex h-10 w-10 items-center justify-center rounded-full hover:bg-on-surface/8 cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="text-lg font-medium text-on-surface truncate">
              {currentItem?.label ?? "Point of Sale"}
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <div className="hidden sm:flex items-center gap-2 rounded-full bg-surface-container px-3 py-1.5">
              <span className="text-xs font-medium text-on-surface">{user.fullName}</span>
              <Badge tone={user.role === "admin" ? "primary" : "neutral"}>
                {user.role === "admin" ? "Admin" : "Kasir"}
              </Badge>
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Ganti ke tema terang" : "Ganti ke tema gelap"}
              title={theme === "dark" ? "Tema terang" : "Tema gelap"}
              className="flex h-10 w-10 items-center justify-center rounded-full text-on-surface-variant hover:bg-on-surface/8 cursor-pointer"
            >
              {theme === "dark" ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
            </button>

            <button
              type="button"
              onClick={handleLogout}
              aria-label="Keluar"
              title="Keluar"
              className="flex h-10 w-10 items-center justify-center rounded-full text-on-surface-variant hover:bg-error-container hover:text-on-error-container cursor-pointer"
            >
              <LogOut className="h-5 w-5" />
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

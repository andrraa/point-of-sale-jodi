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
  PanelLeftClose,
  PanelLeftOpen,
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
import { useEffect, useState, type ReactNode } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router";
import { useAuth } from "../lib/auth.js";
import { useTheme } from "../lib/theme.js";
import { useAnimatedPresence } from "../lib/useAnimatedPresence.js";
import { Badge } from "./m3/index.js";

interface NavItem {
  to: string;
  label: string;
  icon: ReactNode;
  roles: UserRole[];
  section: "Utama" | "Inventori" | "Master" | "Sistem";
}

const SIDEBAR_STORAGE_KEY = "pos_sidebar_collapsed";

const NAV_ITEMS: NavItem[] = [
  {
    to: "/",
    label: "Dashboard",
    icon: <LayoutDashboard className="h-5 w-5 shrink-0" />,
    roles: ["admin", "cashier"],
    section: "Utama",
  },
  {
    to: "/cashier",
    label: "Kasir POS",
    icon: <ShoppingCart className="h-5 w-5 shrink-0" />,
    roles: ["admin", "cashier"],
    section: "Utama",
  },
  {
    to: "/sales",
    label: "Penjualan",
    icon: <ReceiptText className="h-5 w-5 shrink-0" />,
    roles: ["admin"],
    section: "Utama",
  },
  {
    to: "/products",
    label: "Stok Barang",
    icon: <Boxes className="h-5 w-5 shrink-0" />,
    roles: ["admin"],
    section: "Inventori",
  },
  {
    to: "/purchases",
    label: "Pembelian",
    icon: <ArrowDownToLine className="h-5 w-5 shrink-0" />,
    roles: ["admin"],
    section: "Inventori",
  },
  {
    to: "/stock-logs",
    label: "Riwayat Stok",
    icon: <History className="h-5 w-5 shrink-0" />,
    roles: ["admin"],
    section: "Inventori",
  },
  {
    to: "/stock-takens",
    label: "Ambil Stok",
    icon: <PackageMinus className="h-5 w-5 shrink-0" />,
    roles: ["admin"],
    section: "Inventori",
  },
  {
    to: "/customers",
    label: "Customer & Piutang",
    icon: <Users className="h-5 w-5 shrink-0" />,
    roles: ["admin"],
    section: "Master",
  },
  {
    to: "/suppliers",
    label: "Supplier",
    icon: <Truck className="h-5 w-5 shrink-0" />,
    roles: ["admin"],
    section: "Master",
  },
  {
    to: "/master",
    label: "Kategori, Rak & Wilayah",
    icon: <SlidersHorizontal className="h-5 w-5 shrink-0" />,
    roles: ["admin"],
    section: "Master",
  },
  {
    to: "/reports",
    label: "Laporan",
    icon: <BarChart3 className="h-5 w-5 shrink-0" />,
    roles: ["admin", "cashier"],
    section: "Sistem",
  },
  {
    to: "/users",
    label: "Pengguna",
    icon: <UserCog className="h-5 w-5 shrink-0" />,
    roles: ["admin"],
    section: "Sistem",
  },
  {
    to: "/settings",
    label: "Pengaturan Toko",
    icon: <Settings className="h-5 w-5 shrink-0" />,
    roles: ["admin"],
    section: "Sistem",
  },
];

const SECTIONS: NavItem["section"][] = ["Utama", "Inventori", "Master", "Sistem"];

function getInitialCollapsed(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

export function AppShell() {
  const { user, store, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<boolean>(getInitialCollapsed);
  const [tooltip, setTooltip] = useState<{ label: string; top: number; left: number } | null>(null);

  const mobileDrawer = useAnimatedPresence(drawerOpen, 180);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_STORAGE_KEY, String(collapsed));
    } catch {
      // ignore storage errors
    }
    if (!collapsed) setTooltip(null);
  }, [collapsed]);

  // Ctrl+B toggles desktop sidebar collapse; Escape closes mobile drawer
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        setCollapsed((prev) => !prev);
      } else if (e.key === "Escape" && drawerOpen) {
        setDrawerOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen]);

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

  const showRailTooltip = (label: string, el: HTMLElement) => {
    const rect = el.getBoundingClientRect();
    setTooltip({
      label,
      top: rect.top + rect.height / 2,
      left: rect.right + 10,
    });
  };

  const renderNav = (options: { isCollapsed?: boolean; onSelect?: () => void }) => {
    const { isCollapsed = false, onSelect } = options;

    return (
      <nav
        className={`flex-1 overflow-y-auto py-4 space-y-4 ${isCollapsed ? "px-2.5" : "px-3"}`}
        aria-label="Menu utama"
        onScroll={() => setTooltip(null)}
      >
        {SECTIONS.map((section, sectionIdx) => {
          const items = visibleItems.filter((item) => item.section === section);
          if (items.length === 0) return null;
          return (
            <div key={section} className="space-y-1">
              {isCollapsed ? (
                sectionIdx > 0 ? (
                  <div className="mx-3 my-2 h-px bg-outline-variant/50" aria-hidden="true" />
                ) : null
              ) : (
                <p className="px-3 pb-1 text-[11px] font-medium uppercase tracking-wider text-on-surface-variant whitespace-nowrap overflow-hidden">
                  {section}
                </p>
              )}

              {items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === "/"}
                  onClick={() => {
                    setTooltip(null);
                    onSelect?.();
                  }}
                  onMouseEnter={(e) => {
                    if (isCollapsed) showRailTooltip(item.label, e.currentTarget);
                  }}
                  onMouseLeave={() => {
                    if (isCollapsed) setTooltip(null);
                  }}
                  onFocus={(e) => {
                    if (isCollapsed) showRailTooltip(item.label, e.currentTarget);
                  }}
                  onBlur={() => {
                    if (isCollapsed) setTooltip(null);
                  }}
                  aria-label={isCollapsed ? item.label : undefined}
                  className={({ isActive }) =>
                    `flex items-center rounded-full text-sm font-medium transition-[background-color,color,padding,transform] duration-150 m3-ease-standard active:scale-[0.97] ${
                      isCollapsed ? "h-11 w-14 mx-auto justify-center px-0" : "gap-3 px-4 py-2.5"
                    } ${
                      isActive
                        ? "bg-secondary-container text-on-secondary-container"
                        : "text-on-surface-variant hover:bg-on-surface/8 hover:text-on-surface"
                    }`
                  }
                >
                  {item.icon}
                  {!isCollapsed ? <span className="truncate">{item.label}</span> : null}
                </NavLink>
              ))}
            </div>
          );
        })}
      </nav>
    );
  };

  return (
    <div className="min-h-screen flex bg-surface text-on-surface">
      {/* Desktop M3 Collapsible Navigation Drawer / Rail */}
      <aside
        className={`hidden lg:flex lg:flex-col bg-surface-container-low border-r border-outline-variant/60 shrink-0 sticky top-0 h-screen transition-[width] duration-200 m3-ease-standard no-print ${
          collapsed ? "lg:w-20" : "lg:w-68"
        }`}
      >
        <div
          className={`h-16 flex items-center border-b border-outline-variant/50 transition-[padding] duration-200 m3-ease-standard ${
            collapsed ? "justify-center px-2" : "gap-3 px-5"
          }`}
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-primary-container text-on-primary-container">
            <Store className="h-5 w-5" />
          </div>
          {!collapsed ? (
            <div className="min-w-0 overflow-hidden">
              <p className="text-sm font-medium text-on-surface truncate">
                {store?.name ?? "Toko POS"}
              </p>
              <p className="text-xs text-on-surface-variant truncate">Point of Sale</p>
            </div>
          ) : null}
        </div>
        {renderNav({ isCollapsed: collapsed })}
      </aside>

      {/* Clip-free Floating M3 Tooltip for Collapsed Desktop Rail */}
      {collapsed && tooltip ? (
        <div
          role="tooltip"
          style={{ top: tooltip.top, left: tooltip.left }}
          className="hidden lg:block fixed z-50 -translate-y-1/2 pointer-events-none rounded-lg bg-inverse-surface px-3 py-1.5 text-xs font-medium text-inverse-on-surface shadow-md whitespace-nowrap m3-toast-enter no-print"
        >
          {tooltip.label}
        </div>
      ) : null}

      {/* Mobile Modal Navigation Drawer with Smooth Slide + Backdrop Fade */}
      {mobileDrawer.mounted ? (
        <div
          className={`fixed inset-0 z-40 flex lg:hidden transition-[background-color,opacity] no-print ${
            mobileDrawer.visible
              ? "bg-black/45 opacity-100 duration-200 m3-ease-enter"
              : "bg-black/0 opacity-0 duration-150 m3-ease-exit pointer-events-none"
          }`}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setDrawerOpen(false);
          }}
        >
          <aside
            className={`w-72 max-w-[82vw] h-full bg-surface-container-low flex flex-col rounded-r-3xl shadow-xl transition-transform ${
              mobileDrawer.visible
                ? "translate-x-0 duration-200 m3-ease-enter"
                : "-translate-x-full duration-150 m3-ease-exit"
            }`}
          >
            <div className="h-16 px-5 flex items-center justify-between border-b border-outline-variant/50">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary-container text-on-primary-container">
                  <Store className="h-5 w-5" />
                </div>
                <p className="text-sm font-medium truncate">{store?.name ?? "Toko POS"}</p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Tutup menu"
                className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-on-surface/8 active:scale-95 transition-[background-color,transform] duration-150 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderNav({ onSelect: () => setDrawerOpen(false) })}
          </aside>
        </div>
      ) : null}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 px-4 lg:px-6 flex items-center justify-between gap-4 bg-surface border-b border-outline-variant/60 sticky top-0 z-20 no-print">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            {/* Mobile drawer button */}
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Buka menu navigasi"
              className="lg:hidden flex h-10 w-10 shrink-0 items-center justify-center rounded-full hover:bg-on-surface/8 active:scale-95 transition-[background-color,transform] duration-150 cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>

            {/* Desktop sidebar minimize/expand button */}
            <button
              type="button"
              onClick={() => setCollapsed((prev) => !prev)}
              aria-label={collapsed ? "Perluas sidebar (Ctrl+B)" : "Perkecil sidebar (Ctrl+B)"}
              title={collapsed ? "Perluas sidebar (Ctrl+B)" : "Perkecil sidebar (Ctrl+B)"}
              className="hidden lg:flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-on-surface-variant hover:bg-on-surface/8 hover:text-on-surface active:scale-95 transition-[background-color,color,transform] duration-150 cursor-pointer"
            >
              {collapsed ? (
                <PanelLeftOpen className="h-5 w-5" />
              ) : (
                <PanelLeftClose className="h-5 w-5" />
              )}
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
              className="flex h-10 w-10 items-center justify-center rounded-full text-on-surface-variant hover:bg-on-surface/8 active:scale-95 transition-[background-color,transform] duration-150 cursor-pointer"
            >
              {theme === "dark" ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
            </button>

            <button
              type="button"
              onClick={handleLogout}
              aria-label="Keluar"
              title="Keluar"
              className="flex h-10 w-10 items-center justify-center rounded-full text-on-surface-variant hover:bg-error-container hover:text-on-error-container active:scale-95 transition-[background-color,color,transform] duration-150 cursor-pointer"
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

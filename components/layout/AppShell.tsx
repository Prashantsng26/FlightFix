"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Cog,
  FileSpreadsheet,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Plane,
  Search,
  ShoppingCart,
  Truck,
  Users,
  Warehouse,
  Wrench,
} from "lucide-react";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Aircraft Fleet", href: "/aircraft", icon: Plane },
  { label: "Maintenance", href: "/maintenance", icon: CalendarClock },
  { label: "Work Orders", href: "/work-orders", icon: ClipboardList },
  { label: "Spare Parts", href: "/spare-parts", icon: Cog },
  { label: "Inventory", href: "/inventory", icon: Warehouse },
  { label: "Suppliers", href: "/suppliers", icon: Truck },
  { label: "Procurement", href: "/procurement", icon: ShoppingCart },
  { label: "Technicians", href: "/technicians", icon: Users },
  { label: "Aviation Defects", href: "/defects", icon: AlertTriangle },
  { label: "Analytics", href: "/analytics", icon: BarChart3 },
  { label: "Reports", href: "/reports", icon: FileSpreadsheet },
  { label: "Audit Logs", href: "/audit-logs", icon: History },
  { label: "Settings", href: "/settings", icon: Wrench },
];

interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: { name: string; displayName: string };
}

interface SearchResult {
  type: string;
  id: string;
  title: string;
  subtitle: string;
  href: string;
}

interface LiveAlert {
  id: string;
  title: string;
  message: string;
  severity: string;
  href: string;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [showSearch, setShowSearch] = useState(false);
  const [showAlerts, setShowAlerts] = useState(false);
  const [liveAlerts, setLiveAlerts] = useState<LiveAlert[]>([]);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.user) setUser(d.user);
      })
      .catch(() => {});

    fetch("/api/notifications")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.liveAlerts) setLiveAlerts(d.liveAlerts);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(q)}`)
        .then((r) => (r.ok ? r.json() : { results: [] }))
        .then((d) => setSearchResults(d.results ?? []))
        .catch(() => {});
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const todayFormatted = new Date().toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  return (
    <div className="flex min-h-screen bg-slate-100">
      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/50 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`no-print fixed inset-y-0 left-0 z-40 flex flex-col bg-[#081A33] text-slate-200 transition-all duration-200 lg:static ${
          collapsed ? "w-18" : "w-64"
        } ${mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}`}
      >
        <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
          <Link href="/dashboard" className="flex items-center gap-2.5 overflow-hidden">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sky-500 text-white shadow-md">
              <Plane className="h-5 w-5" />
            </div>
            {!collapsed && (
              <div className="leading-tight">
                <span className="block text-base font-bold tracking-tight text-white">
                  FlightFix
                </span>
                <span className="block text-[10px] font-medium uppercase tracking-wider text-sky-300">
                  MRO Enterprise
                </span>
              </div>
            )}
          </Link>
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="hidden lg:flex rounded-md p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-2.5 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                title={collapsed ? item.label : undefined}
                className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  active
                    ? "bg-sky-600 text-white shadow-sm"
                    : "text-slate-300 hover:bg-white/10 hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-white/10 p-3">
          {!collapsed && (
            <div className="mb-2 rounded-lg bg-white/5 px-3 py-2 text-[11px] text-slate-300">
              <div className="flex items-center gap-1.5 font-semibold text-sky-300">
                <Activity className="h-3.5 w-3.5" />
                Academic Demo Mode
              </div>
              <p className="mt-0.5 text-[10px] text-slate-400">
                Workflow simulation only. Not an airworthiness certification tool.
              </p>
            </div>
          )}
          <button
            onClick={handleLogout}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-rose-300 hover:bg-rose-500/15 hover:text-rose-200 transition-colors cursor-pointer"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!collapsed && <span>Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex flex-1 flex-col min-w-0">
        {/* Top Navigation Bar */}
        <header className="no-print sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 lg:px-6">
          <div className="flex items-center gap-3 flex-1 max-w-xl">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onFocus={() => setShowSearch(true)}
                onBlur={() => setTimeout(() => setShowSearch(false), 180)}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search aircraft, work orders, parts, suppliers..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-sky-500 focus:bg-white focus:outline-none"
              />
              {showSearch && searchResults.length > 0 && (
                <div className="absolute left-0 right-0 top-11 z-40 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl">
                  {searchResults.map((res) => (
                    <Link
                      key={`${res.type}-${res.id}`}
                      href={res.href}
                      className="flex items-center justify-between rounded-lg px-3 py-2 text-sm hover:bg-slate-50"
                    >
                      <div>
                        <p className="font-medium text-slate-900">{res.title}</p>
                        <p className="text-xs text-slate-500">{res.subtitle}</p>
                      </div>
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                        {res.type}
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 ml-4">
            <span className="hidden md:inline-block text-xs font-medium text-slate-500 bg-slate-100 px-2.5 py-1 rounded-md">
              {todayFormatted}
            </span>

            {/* Notifications */}
            <div className="relative">
              <button
                onClick={() => setShowAlerts((s) => !s)}
                className="relative rounded-lg p-2 text-slate-600 hover:bg-slate-100 cursor-pointer"
                title="Operational Alerts"
              >
                <Bell className="h-5 w-5" />
                {liveAlerts.length > 0 && (
                  <span className="absolute right-1.5 top-1.5 flex h-2 w-2 rounded-full bg-rose-500" />
                )}
              </button>
              {showAlerts && (
                <div className="absolute right-0 top-11 z-40 w-80 rounded-xl border border-slate-200 bg-white p-3 shadow-xl">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2 mb-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                      Operational Alerts ({liveAlerts.length})
                    </span>
                    <button
                      onClick={() => setShowAlerts(false)}
                      className="text-xs text-sky-600 hover:underline"
                    >
                      Close
                    </button>
                  </div>
                  {liveAlerts.length === 0 ? (
                    <p className="py-4 text-center text-xs text-slate-500">All systems nominal.</p>
                  ) : (
                    <div className="space-y-2 max-h-72 overflow-y-auto">
                      {liveAlerts.map((a) => (
                        <Link
                          key={a.id}
                          href={a.href}
                          onClick={() => setShowAlerts(false)}
                          className="block rounded-lg border border-slate-100 bg-slate-50 p-2.5 hover:bg-slate-100"
                        >
                          <p className="text-xs font-semibold text-slate-900">{a.title}</p>
                          <p className="text-[11px] text-slate-600 mt-0.5">{a.message}</p>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* User Profile */}
            <div className="flex items-center gap-2.5 border-l border-slate-200 pl-3">
              <div className="hidden sm:block text-right">
                <p className="text-xs font-semibold text-slate-900">{user?.name ?? "Loading..."}</p>
                <p className="text-[11px] font-medium text-sky-700">
                  {user?.role?.displayName ?? "MRO Staff"}
                </p>
              </div>
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0B2545] text-xs font-bold text-white">
                {user?.name?.slice(0, 2).toUpperCase() ?? "FF"}
              </div>
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 p-4 lg:p-6 max-w-[1600px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}

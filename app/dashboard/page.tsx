"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/layout/AppShell";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  LoadingSkeleton,
  StatusBadge,
} from "@/components/ui/primitives";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Clock,
  DollarSign,
  Package,
  Plane,
  ShoppingCart,
  Wrench,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const CHART_COLORS = ["#0B2545", "#0284C7", "#10B981", "#F59E0B", "#EF4444", "#6366F1", "#14B8A6"];

interface DashboardPayload {
  kpis: {
    totalAircraft: number;
    operationalAircraft: number;
    underMaintenanceAircraft: number;
    openWorkOrders: number;
    overdueMaintenance: number;
    totalSparePartSkus: number;
    lowStockItems: number;
    pendingPurchaseOrders: number;
    totalMaintenanceExpenditure: number;
  };
  charts: {
    monthlyMaintenance: { month: string; activities: number; cost: number }[];
    workOrderStatusDist: { name: string; value: number }[];
    aircraftMaintenanceDist: { model: string; count: number }[];
    inventoryLevels: { status: string; count: number }[];
    defectCategories: { category: string; count: number }[];
    monthlyProcurement: { month: string; expenditure: number }[];
  };
  lists: {
    upcomingMaintenance: Array<{
      id: string;
      maintenanceCode: string;
      maintenanceType: string;
      status: string;
      scheduledStartDate: string;
      scheduledEndDate: string;
      aircraft: { id: string; registrationNumber: string };
    }>;
    recentWorkOrders: Array<{
      id: string;
      workOrderNumber: string;
      title: string;
      priority: string;
      status: string;
      totalCost: string;
      aircraft: { registrationNumber: string };
    }>;
    lowStockAlerts: Array<{
      id: string;
      partNumber: string;
      partName: string;
      currentQuantity: number;
      minimumStockLevel: number;
      stockStatus: string;
    }>;
    recentDefects: Array<{
      id: string;
      externalReportId: string;
      aircraftModel: string;
      componentCategory: string;
      defectCategory: string;
      severity: string;
      reportDate: string;
    }>;
    recentActivity: Array<{
      id: string;
      action: string;
      entityType: string;
      description: string;
      createdAt: string;
      user: { name: string } | null;
    }>;
  };
}

export default function DashboardPage() {
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (fromDate) params.set("from", fromDate);
    if (toDate) params.set("to", toDate);
    const res = await fetch(`/api/dashboard?${params.toString()}`);
    if (res.ok) {
      setData(await res.json());
    }
    setLoading(false);
  }, [fromDate, toDate]);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  const kpiCards = data
    ? [
        { label: "Total Aircraft", value: data.kpis.totalAircraft, icon: Plane, tone: "text-slate-900", bg: "bg-slate-100" },
        { label: "Operational Fleet", value: data.kpis.operationalAircraft, icon: CheckCircle2, tone: "text-emerald-700", bg: "bg-emerald-50" },
        { label: "Under Maintenance", value: data.kpis.underMaintenanceAircraft, icon: Wrench, tone: "text-amber-700", bg: "bg-amber-50" },
        { label: "Open Work Orders", value: data.kpis.openWorkOrders, icon: ClipboardList, tone: "text-sky-700", bg: "bg-sky-50" },
        { label: "Overdue Maintenance", value: data.kpis.overdueMaintenance, icon: Clock, tone: "text-rose-700", bg: "bg-rose-50" },
        { label: "Spare-Parts SKUs", value: data.kpis.totalSparePartSkus, icon: Package, tone: "text-indigo-700", bg: "bg-indigo-50" },
        { label: "Low-Stock Items", value: data.kpis.lowStockItems, icon: AlertTriangle, tone: "text-orange-700", bg: "bg-orange-50" },
        { label: "Pending POs", value: data.kpis.pendingPurchaseOrders, icon: ShoppingCart, tone: "text-cyan-700", bg: "bg-cyan-50" },
        {
          label: "Maint. Expenditure",
          value: `$${data.kpis.totalMaintenanceExpenditure.toLocaleString()}`,
          icon: DollarSign,
          tone: "text-[#0B2545]",
          bg: "bg-slate-100",
        },
      ]
    : [];

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header & Date Filter */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">MRO Operational Dashboard</h1>
            <p className="text-xs text-slate-500">
              Live fleet readiness, maintenance backlog, inventory health, and expenditure metrics from PostgreSQL.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            />
            <span className="text-xs text-slate-400">to</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            />
            {(fromDate || toDate) && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setFromDate("");
                  setToDate("");
                }}
              >
                Reset
              </Button>
            )}
          </div>
        </div>

        {loading || !data ? (
          <LoadingSkeleton rows={8} />
        ) : (
          <>
            {/* 9 KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
              {kpiCards.map((kpi) => {
                const Icon = kpi.icon;
                return (
                  <Card key={kpi.label}>
                    <CardContent className="p-4 flex items-center justify-between">
                      <div>
                        <p className="text-xs font-medium text-slate-500">{kpi.label}</p>
                        <p className={`mt-1 text-2xl font-bold ${kpi.tone}`}>{kpi.value}</p>
                      </div>
                      <div className={`rounded-xl p-2.5 ${kpi.bg}`}>
                        <Icon className={`h-5 w-5 ${kpi.tone}`} />
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>

            {/* Row 1 Charts: Monthly Maintenance Activities + Cost Trends */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card>
                <CardHeader>
                  <CardTitle>1. Monthly Maintenance Activities</CardTitle>
                </CardHeader>
                <CardContent className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.charts.monthlyMaintenance}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="activities" name="Maintenance Events" fill="#0B2545" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>2. Maintenance Cost Trends ($)</CardTitle>
                </CardHeader>
                <CardContent className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={data.charts.monthlyMaintenance}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip formatter={(v) => `$${Number(v).toLocaleString()}`} />
                      <Area type="monotone" dataKey="cost" name="Maint. Cost" stroke="#0284C7" fill="#bae6fd" />
                    </AreaChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            </div>

            {/* Row 2 Charts: Work Order Status + Aircraft Maintenance Dist + Inventory Levels */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <Card>
                <CardHeader>
                  <CardTitle>3. Work-Order Status Distribution</CardTitle>
                </CardHeader>
                <CardContent className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={data.charts.workOrderStatusDist}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={45}
                        outerRadius={80}
                        paddingAngle={2}
                      >
                        {data.charts.workOrderStatusDist.map((_, idx) => (
                          <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: "11px" }} />
                    </PieChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>4. Aircraft Maintenance Distribution</CardTitle>
                </CardHeader>
                <CardContent className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.charts.aircraftMaintenanceDist} layout="vertical">
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis type="number" tick={{ fontSize: 11 }} />
                      <YAxis dataKey="model" type="category" width={115} tick={{ fontSize: 10 }} />
                      <Tooltip />
                      <Bar dataKey="count" name="Events" fill="#0284C7" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>5. Spare-Parts Inventory Levels</CardTitle>
                </CardHeader>
                <CardContent className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.charts.inventoryLevels}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="status" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="count" name="SKUs" fill="#10B981" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            </div>

            {/* Row 3 Charts: Defect Categories + Monthly Procurement Expenditure */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card>
                <CardHeader>
                  <CardTitle>6. Maintenance Defect Categories</CardTitle>
                </CardHeader>
                <CardContent className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.charts.defectCategories}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="category" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="count" name="Defect Reports" fill="#F59E0B" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>7. Monthly Procurement Expenditure ($)</CardTitle>
                </CardHeader>
                <CardContent className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={data.charts.monthlyProcurement}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip formatter={(v) => `$${Number(v).toLocaleString()}`} />
                      <Line type="monotone" dataKey="expenditure" name="PO Spend" stroke="#6366F1" strokeWidth={2.5} dot={{ r: 3 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            </div>

            {/* Operational Lists */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                  <CardTitle>Upcoming & Active Maintenance</CardTitle>
                  <Link href="/maintenance" className="text-xs font-medium text-sky-600 hover:underline">
                    View all
                  </Link>
                </CardHeader>
                <CardContent className="p-0 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 border-b border-slate-100">
                      <tr>
                        <th className="px-4 py-2.5">Code</th>
                        <th className="px-4 py-2.5">Aircraft</th>
                        <th className="px-4 py-2.5">Type</th>
                        <th className="px-4 py-2.5">Due Date</th>
                        <th className="px-4 py-2.5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.lists.upcomingMaintenance.map((m) => (
                        <tr key={m.id} className="hover:bg-slate-50">
                          <td className="px-4 py-2.5 font-medium text-slate-900">{m.maintenanceCode}</td>
                          <td className="px-4 py-2.5">
                            <Link href={`/aircraft/${m.aircraft.id}`} className="text-sky-700 hover:underline font-medium">
                              {m.aircraft.registrationNumber}
                            </Link>
                          </td>
                          <td className="px-4 py-2.5">{m.maintenanceType.replace(/_/g, " ")}</td>
                          <td className="px-4 py-2.5">{m.scheduledEndDate.slice(0, 10)}</td>
                          <td className="px-4 py-2.5"><StatusBadge status={m.status} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                  <CardTitle>Recent Work Orders</CardTitle>
                  <Link href="/work-orders" className="text-xs font-medium text-sky-600 hover:underline">
                    View all
                  </Link>
                </CardHeader>
                <CardContent className="p-0 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 border-b border-slate-100">
                      <tr>
                        <th className="px-4 py-2.5">WO #</th>
                        <th className="px-4 py-2.5">Aircraft</th>
                        <th className="px-4 py-2.5">Priority</th>
                        <th className="px-4 py-2.5">Cost</th>
                        <th className="px-4 py-2.5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.lists.recentWorkOrders.map((w) => (
                        <tr key={w.id} className="hover:bg-slate-50">
                          <td className="px-4 py-2.5 font-medium text-slate-900">{w.workOrderNumber}</td>
                          <td className="px-4 py-2.5">{w.aircraft.registrationNumber}</td>
                          <td className="px-4 py-2.5"><StatusBadge status={w.priority} /></td>
                          <td className="px-4 py-2.5 font-mono">${Number(w.totalCost).toLocaleString()}</td>
                          <td className="px-4 py-2.5"><StatusBadge status={w.status} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                  <CardTitle>Low-Stock Inventory Alerts</CardTitle>
                  <Link href="/spare-parts" className="text-xs font-medium text-sky-600 hover:underline">
                    Reorder View
                  </Link>
                </CardHeader>
                <CardContent className="p-0 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-500 border-b border-slate-100">
                      <tr>
                        <th className="px-4 py-2.5">Part #</th>
                        <th className="px-4 py-2.5">Name</th>
                        <th className="px-4 py-2.5">Qty / Min</th>
                        <th className="px-4 py-2.5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.lists.lowStockAlerts.map((p) => (
                        <tr key={p.id} className="hover:bg-slate-50">
                          <td className="px-4 py-2.5 font-mono font-medium">{p.partNumber}</td>
                          <td className="px-4 py-2.5">{p.partName}</td>
                          <td className="px-4 py-2.5">{p.currentQuantity} / {p.minimumStockLevel}</td>
                          <td className="px-4 py-2.5"><StatusBadge status={p.stockStatus} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                  <CardTitle>Recent Activity Timeline & Defects</CardTitle>
                  <Link href="/audit-logs" className="text-xs font-medium text-sky-600 hover:underline">
                    Audit Logs
                  </Link>
                </CardHeader>
                <CardContent className="space-y-3 max-h-72 overflow-y-auto">
                  {data.lists.recentActivity.map((act) => (
                    <div key={act.id} className="flex items-start gap-3 border-b border-slate-100 pb-2.5 last:border-0">
                      <span className="mt-1 h-2 w-2 rounded-full bg-sky-500 shrink-0" />
                      <div className="text-xs">
                        <p className="font-medium text-slate-900">{act.description}</p>
                        <p className="text-[11px] text-slate-500">
                          {act.user?.name ?? "System"} · {new Date(act.createdAt).toLocaleString()}
                        </p>
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}

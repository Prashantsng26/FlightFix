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
  Modal,
  StatusBadge,
  useToast,
} from "@/components/ui/primitives";
import { AlertTriangle, Calendar, Plus } from "lucide-react";

interface MaintenanceItem {
  id: string;
  maintenanceCode: string;
  maintenanceType: string;
  description: string;
  priority: string;
  scheduledStartDate: string;
  scheduledEndDate: string;
  status: string;
  findings: string | null;
  estimatedCost: string;
  actualCost: string;
  aircraft: { id: string; registrationNumber: string; model: { manufacturer: string; modelName: string } };
  supervisor: { name: string } | null;
}

export default function MaintenancePage() {
  const { toast } = useToast();
  const [records, setRecords] = useState<MaintenanceItem[]>([]);
  const [aircraft, setAircraft] = useState<{ id: string; registrationNumber: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [statusFilter, setStatusFilter] = useState("");
  const [viewMode, setViewMode] = useState<"table" | "calendar">("table");
  const [createOpen, setCreateOpen] = useState(false);

  const [form, setForm] = useState({
    aircraftId: "",
    maintenanceType: "SCHEDULED",
    description: "",
    priority: "MEDIUM",
    scheduledStartDate: new Date().toISOString().slice(0, 10),
    scheduledEndDate: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
    estimatedCost: 2500,
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (overdueOnly) params.set("overdue", "true");
    if (statusFilter) params.set("status", statusFilter);
    const [mRes, aRes] = await Promise.all([
      fetch(`/api/maintenance?${params.toString()}`),
      fetch("/api/aircraft"),
    ]);
    if (mRes.ok) {
      const d = await mRes.json();
      setRecords(d.records ?? []);
    }
    if (aRes.ok) {
      const a = await aRes.json();
      setAircraft(a.aircraft ?? []);
    }
    setLoading(false);
  }, [overdueOnly, statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/maintenance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const data = await res.json();
    if (!res.ok) {
      toast({ title: "Schedule failed", description: data.error, variant: "error" });
      return;
    }
    toast({ title: "Maintenance scheduled", description: data.record.maintenanceCode, variant: "success" });
    setCreateOpen(false);
    loadData();
  }

  async function updateStatus(id: string, status: string) {
    const res = await fetch(`/api/maintenance/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      toast({ title: "Status updated", variant: "success" });
      loadData();
    } else {
      const d = await res.json();
      toast({ title: "Update failed", description: d.error, variant: "error" });
    }
  }

  const now = new Date();
  const overdueCount = records.filter(
    (r) => new Date(r.scheduledEndDate) < now && r.status !== "COMPLETED" && r.status !== "CANCELLED"
  ).length;

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Maintenance Planning & Tracking</h1>
            <p className="text-xs text-slate-500">
              Academic workflow management. Does not issue airworthiness certification or legal releases.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant={viewMode === "table" ? "primary" : "outline"}
              size="sm"
              onClick={() => setViewMode("table")}
            >
              List View
            </Button>
            <Button
              variant={viewMode === "calendar" ? "primary" : "outline"}
              size="sm"
              onClick={() => setViewMode("calendar")}
            >
              <Calendar className="h-3.5 w-3.5" /> Schedule Timeline
            </Button>
            <Button
              onClick={() => {
                setForm((f) => ({ ...f, aircraftId: aircraft[0]?.id ?? "" }));
                setCreateOpen(true);
              }}
            >
              <Plus className="h-4 w-4" /> Schedule Maintenance
            </Button>
          </div>
        </div>

        {overdueCount > 0 && (
          <div className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-900">
            <div className="flex items-center gap-2 font-medium">
              <AlertTriangle className="h-4 w-4 text-rose-600" />
              {overdueCount} maintenance event(s) are past their scheduled completion date.
            </div>
            <button
              onClick={() => setOverdueOnly((v) => !v)}
              className="font-semibold underline cursor-pointer"
            >
              {overdueOnly ? "Show All" : "Filter Overdue"}
            </button>
          </div>
        )}

        <Card>
          <CardContent className="p-4 flex flex-wrap items-center gap-3">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
            >
              <option value="">All Statuses</option>
              <option value="PLANNED">Planned</option>
              <option value="SCHEDULED">Scheduled</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="ON_HOLD">On Hold</option>
              <option value="COMPLETED">Completed</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={overdueOnly}
                onChange={(e) => setOverdueOnly(e.target.checked)}
              />
              Overdue Only
            </label>
          </CardContent>
        </Card>

        {loading ? (
          <LoadingSkeleton rows={8} />
        ) : viewMode === "calendar" ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {records.slice(0, 36).map((r) => (
              <Card key={r.id}>
                <CardHeader className="py-3 flex flex-row items-center justify-between">
                  <CardTitle>{r.maintenanceCode}</CardTitle>
                  <StatusBadge status={r.status} />
                </CardHeader>
                <CardContent className="p-4 text-xs space-y-1.5">
                  <p className="font-semibold text-sky-700">{r.aircraft.registrationNumber}</p>
                  <p className="text-slate-700">{r.description}</p>
                  <p className="text-slate-500">
                    Window: {r.scheduledStartDate.slice(0, 10)} → {r.scheduledEndDate.slice(0, 10)}
                  </p>
                  <div className="pt-1 flex items-center justify-between">
                    <StatusBadge status={r.priority} />
                    <span className="font-mono">${Number(r.estimatedCost).toLocaleString()}</span>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <Card>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3">Code</th>
                    <th className="px-4 py-3">Aircraft</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Window</th>
                    <th className="px-4 py-3">Priority</th>
                    <th className="px-4 py-3">Est. Cost</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Quick Transition</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {records.slice(0, 100).map((r) => {
                    const isOverdue =
                      new Date(r.scheduledEndDate) < now &&
                      r.status !== "COMPLETED" &&
                      r.status !== "CANCELLED";
                    return (
                      <tr key={r.id} className={isOverdue ? "bg-rose-50/40" : "hover:bg-slate-50"}>
                        <td className="px-4 py-3 font-semibold text-slate-900">{r.maintenanceCode}</td>
                        <td className="px-4 py-3">
                          <Link href={`/aircraft/${r.aircraft.id}`} className="text-sky-700 hover:underline font-medium">
                            {r.aircraft.registrationNumber}
                          </Link>
                        </td>
                        <td className="px-4 py-3">{r.maintenanceType.replace(/_/g, " ")}</td>
                        <td className="px-4 py-3">
                          {r.scheduledStartDate.slice(0, 10)} → {r.scheduledEndDate.slice(0, 10)}
                          {isOverdue && (
                            <span className="ml-1.5 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                              OVERDUE
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3"><StatusBadge status={r.priority} /></td>
                        <td className="px-4 py-3 font-mono">${Number(r.estimatedCost).toLocaleString()}</td>
                        <td className="px-4 py-3"><StatusBadge status={r.status} /></td>
                        <td className="px-4 py-3">
                          <select
                            value={r.status}
                            onChange={(e) => updateStatus(r.id, e.target.value)}
                            className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                          >
                            <option value="PLANNED">Planned</option>
                            <option value="SCHEDULED">Scheduled</option>
                            <option value="IN_PROGRESS">In Progress</option>
                            <option value="ON_HOLD">On Hold</option>
                            <option value="COMPLETED">Completed</option>
                            <option value="CANCELLED">Cancelled</option>
                          </select>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </CardContent>
          </Card>
        )}
      </div>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Schedule Maintenance">
        <form onSubmit={handleCreate} className="space-y-3 text-sm">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Aircraft *</label>
            <select
              required
              value={form.aircraftId}
              onChange={(e) => setForm({ ...form, aircraftId: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5"
            >
              {aircraft.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.registrationNumber}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
              <select
                value={form.maintenanceType}
                onChange={(e) => setForm({ ...form, maintenanceType: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5"
              >
                <option value="SCHEDULED">Scheduled</option>
                <option value="PREVENTIVE">Preventive</option>
                <option value="CORRECTIVE">Corrective</option>
                <option value="UNSCHEDULED">Unscheduled</option>
                <option value="INSPECTION">Inspection</option>
                <option value="COMPONENT_REPLACEMENT">Component Replacement</option>
                <option value="REPAIR">Repair</option>
                <option value="OVERHAUL">Overhaul</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Priority</label>
              <select
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5"
              >
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
                <option value="CRITICAL">Critical</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Start Date</label>
              <input
                type="date"
                required
                value={form.scheduledStartDate}
                onChange={(e) => setForm({ ...form, scheduledStartDate: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Completion Date</label>
              <input
                type="date"
                required
                value={form.scheduledEndDate}
                onChange={(e) => setForm({ ...form, scheduledEndDate: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Estimated Cost ($)</label>
            <input
              type="number"
              value={form.estimatedCost}
              onChange={(e) => setForm({ ...form, estimatedCost: Number(e.target.value) })}
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Description *</label>
            <textarea
              required
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Schedule</Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}

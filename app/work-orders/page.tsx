"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import {
  Button,
  Card,
  CardContent,
  LoadingSkeleton,
  Modal,
  StatusBadge,
  useToast,
} from "@/components/ui/primitives";
import { Plus, Printer, Search, Wrench } from "lucide-react";

interface WorkOrderItem {
  id: string;
  workOrderNumber: string;
  title: string;
  description: string;
  workCategory: string;
  priority: string;
  status: string;
  dueDate: string;
  actualLaborHours: string;
  laborCost: string;
  materialCost: string;
  totalCost: string;
  completionNotes: string | null;
  aircraft: { id: string; registrationNumber: string };
  assignedTechnician: { id: string; name: string } | null;
}

export default function WorkOrdersPage() {
  const { toast } = useToast();
  const [workOrders, setWorkOrders] = useState<WorkOrderItem[]>([]);
  const [aircraft, setAircraft] = useState<{ id: string; registrationNumber: string }[]>([]);
  const [technicians, setTechnicians] = useState<{ id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedWo, setSelectedWo] = useState<WorkOrderItem | null>(null);

  const [createForm, setCreateForm] = useState({
    aircraftId: "",
    title: "",
    description: "",
    workCategory: "CORRECTIVE",
    priority: "MEDIUM",
    assignedTechnicianId: "",
    dueDate: new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10),
    estimatedLaborHours: 8,
  });

  const [editForm, setEditForm] = useState({
    status: "IN_PROGRESS",
    actualLaborHours: 0,
    completionNotes: "",
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (statusFilter) params.set("status", statusFilter);
    const [wRes, aRes, tRes] = await Promise.all([
      fetch(`/api/work-orders?${params.toString()}`),
      fetch("/api/aircraft"),
      fetch("/api/technicians"),
    ]);
    if (wRes.ok) setWorkOrders((await wRes.json()).workOrders ?? []);
    if (aRes.ok) setAircraft((await aRes.json()).aircraft ?? []);
    if (tRes.ok) setTechnicians((await tRes.json()).technicians ?? []);
    setLoading(false);
  }, [q, statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/work-orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...createForm,
        assignedTechnicianId: createForm.assignedTechnicianId || null,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      toast({ title: "Create failed", description: d.error, variant: "error" });
      return;
    }
    toast({ title: "Work order created", description: d.workOrder.workOrderNumber, variant: "success" });
    setCreateOpen(false);
    loadData();
  }

  async function handleUpdateWo(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedWo) return;
    const res = await fetch(`/api/work-orders/${selectedWo.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(editForm),
    });
    const d = await res.json();
    if (!res.ok) {
      toast({ title: "Workflow validation error", description: d.error, variant: "error" });
      return;
    }
    toast({ title: "Work order updated", description: d.workOrder.workOrderNumber, variant: "success" });
    setSelectedWo(null);
    loadData();
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Work Order Management</h1>
            <p className="text-xs text-slate-500">
              Validated state transitions, labor & material cost tracking, and authorized completion sign-off.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => window.print()}>
              <Printer className="h-3.5 w-3.5" /> Print View
            </Button>
            <Button
              onClick={() => {
                setCreateForm((f) => ({ ...f, aircraftId: aircraft[0]?.id ?? "" }));
                setCreateOpen(true);
              }}
            >
              <Plus className="h-4 w-4" /> New Work Order
            </Button>
          </div>
        </div>

        <Card className="no-print">
          <CardContent className="p-4 flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search WO number, title, aircraft..."
                className="w-full rounded-lg border border-slate-300 py-1.5 pl-9 pr-3 text-sm"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
            >
              <option value="">All Statuses</option>
              <option value="OPEN">Open</option>
              <option value="ASSIGNED">Assigned</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="WAITING_PARTS">Waiting Parts</option>
              <option value="ON_HOLD">On Hold</option>
              <option value="COMPLETED">Completed</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
          </CardContent>
        </Card>

        {loading ? (
          <LoadingSkeleton rows={8} />
        ) : (
          <Card>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3">WO #</th>
                    <th className="px-4 py-3">Aircraft</th>
                    <th className="px-4 py-3">Title</th>
                    <th className="px-4 py-3">Technician</th>
                    <th className="px-4 py-3">Priority</th>
                    <th className="px-4 py-3">Total Cost</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right no-print">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {workOrders.slice(0, 100).map((w) => (
                    <tr key={w.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-semibold text-slate-900">{w.workOrderNumber}</td>
                      <td className="px-4 py-3 font-medium text-sky-700">{w.aircraft.registrationNumber}</td>
                      <td className="px-4 py-3 max-w-xs truncate">{w.title}</td>
                      <td className="px-4 py-3">{w.assignedTechnician?.name ?? "Unassigned"}</td>
                      <td className="px-4 py-3"><StatusBadge status={w.priority} /></td>
                      <td className="px-4 py-3 font-mono">${Number(w.totalCost).toLocaleString()}</td>
                      <td className="px-4 py-3"><StatusBadge status={w.status} /></td>
                      <td className="px-4 py-3 text-right no-print">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setSelectedWo(w);
                            setEditForm({
                              status: w.status,
                              actualLaborHours: Number(w.actualLaborHours),
                              completionNotes: w.completionNotes ?? "",
                            });
                          }}
                        >
                          <Wrench className="h-3.5 w-3.5" /> Update
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        )}
      </div>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Work Order">
        <form onSubmit={handleCreate} className="space-y-3 text-sm">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Aircraft *</label>
            <select
              required
              value={createForm.aircraftId}
              onChange={(e) => setCreateForm({ ...createForm, aircraftId: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5"
            >
              {aircraft.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.registrationNumber}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Title *</label>
            <input
              required
              value={createForm.title}
              onChange={(e) => setCreateForm({ ...createForm, title: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Priority</label>
              <select
                value={createForm.priority}
                onChange={(e) => setCreateForm({ ...createForm, priority: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5"
              >
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
                <option value="CRITICAL">Critical</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Assign Technician</label>
              <select
                value={createForm.assignedTechnicianId}
                onChange={(e) => setCreateForm({ ...createForm, assignedTechnicianId: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5"
              >
                <option value="">Unassigned</option>
                {technicians.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Due Date</label>
              <input
                type="date"
                required
                value={createForm.dueDate}
                onChange={(e) => setCreateForm({ ...createForm, dueDate: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Est. Labor Hours</label>
              <input
                type="number"
                step="0.5"
                value={createForm.estimatedLaborHours}
                onChange={(e) => setCreateForm({ ...createForm, estimatedLaborHours: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Description *</label>
            <textarea
              required
              rows={3}
              value={createForm.description}
              onChange={(e) => setCreateForm({ ...createForm, description: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Create Work Order</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(selectedWo)}
        onClose={() => setSelectedWo(null)}
        title={`Update ${selectedWo?.workOrderNumber ?? ""}`}
      >
        <form onSubmit={handleUpdateWo} className="space-y-3 text-sm">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Status</label>
            <select
              value={editForm.status}
              onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5"
            >
              <option value="OPEN">Open</option>
              <option value="ASSIGNED">Assigned</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="WAITING_PARTS">Waiting Parts</option>
              <option value="ON_HOLD">On Hold</option>
              <option value="COMPLETED">Completed</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Actual Labor Hours</label>
            <input
              type="number"
              step="0.5"
              value={editForm.actualLaborHours}
              onChange={(e) => setEditForm({ ...editForm, actualLaborHours: Number(e.target.value) })}
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Completion Notes (Required to Complete)
            </label>
            <textarea
              rows={3}
              value={editForm.completionNotes}
              onChange={(e) => setEditForm({ ...editForm, completionNotes: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setSelectedWo(null)}>
              Cancel
            </Button>
            <Button type="submit">Save Update</Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}

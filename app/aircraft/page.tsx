"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/layout/AppShell";
import {
  Button,
  Card,
  CardContent,
  ConfirmDialog,
  EmptyState,
  LoadingSkeleton,
  Modal,
  StatusBadge,
  useToast,
} from "@/components/ui/primitives";
import { Archive, Edit, Eye, Plane, Plus, Search } from "lucide-react";

interface AircraftModel {
  id: string;
  manufacturer: string;
  modelName: string;
  category: string;
  engineType: string;
}

interface AircraftRow {
  id: string;
  registrationNumber: string;
  serialNumber: string;
  yearOfManufacture: number;
  totalFlightHours: string;
  totalFlightCycles: number;
  lastMaintenanceDate: string | null;
  nextScheduledMaintenance: string | null;
  operationalStatus: string;
  remarks: string | null;
  model: AircraftModel;
  _count: { maintenanceRecords: number; workOrders: number; defectReports: number };
}

export default function AircraftFleetPage() {
  const { toast } = useToast();
  const [aircraft, setAircraft] = useState<AircraftRow[]>([]);
  const [models, setModels] = useState<AircraftModel[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AircraftRow | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<AircraftRow | null>(null);

  const [form, setForm] = useState({
    registrationNumber: "",
    modelId: "",
    serialNumber: "",
    yearOfManufacture: 2020,
    totalFlightHours: 0,
    totalFlightCycles: 0,
    operationalStatus: "OPERATIONAL",
    nextScheduledMaintenance: "",
    remarks: "",
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (statusFilter) params.set("status", statusFilter);
    const [acRes, mdlRes] = await Promise.all([
      fetch(`/api/aircraft?${params.toString()}`),
      fetch("/api/aircraft/models"),
    ]);
    if (acRes.ok) {
      const d = await acRes.json();
      setAircraft(d.aircraft ?? []);
    }
    if (mdlRes.ok) {
      const m = await mdlRes.json();
      setModels(m.models ?? []);
    }
    setLoading(false);
  }, [q, statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function openCreate() {
    setEditing(null);
    setForm({
      registrationNumber: "",
      modelId: models[0]?.id ?? "",
      serialNumber: "",
      yearOfManufacture: 2021,
      totalFlightHours: 0,
      totalFlightCycles: 0,
      operationalStatus: "OPERATIONAL",
      nextScheduledMaintenance: "",
      remarks: "",
    });
    setModalOpen(true);
  }

  function openEdit(row: AircraftRow) {
    setEditing(row);
    setForm({
      registrationNumber: row.registrationNumber,
      modelId: row.model.id,
      serialNumber: row.serialNumber,
      yearOfManufacture: row.yearOfManufacture,
      totalFlightHours: Number(row.totalFlightHours),
      totalFlightCycles: row.totalFlightCycles,
      operationalStatus: row.operationalStatus,
      nextScheduledMaintenance: row.nextScheduledMaintenance
        ? row.nextScheduledMaintenance.slice(0, 10)
        : "",
      remarks: row.remarks ?? "",
    });
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const url = editing ? `/api/aircraft/${editing.id}` : "/api/aircraft";
    const method = editing ? "PATCH" : "POST";
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...form,
        nextScheduledMaintenance: form.nextScheduledMaintenance || null,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast({ title: "Save failed", description: data.error, variant: "error" });
      return;
    }
    toast({
      title: editing ? "Aircraft updated" : "Aircraft added",
      description: `${data.aircraft.registrationNumber} saved to fleet.`,
      variant: "success",
    });
    setModalOpen(false);
    loadData();
  }

  async function handleArchive(row: AircraftRow) {
    const res = await fetch(`/api/aircraft/${row.id}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) {
      toast({ title: "Archive blocked", description: data.error, variant: "error" });
      return;
    }
    toast({ title: "Aircraft archived", description: `${row.registrationNumber} archived.`, variant: "info" });
    loadData();
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Aircraft Fleet Management</h1>
            <p className="text-xs text-slate-500">
              Simulated academic demonstration fleet. Flight hours & cycles are synthetic telemetry.
            </p>
          </div>
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" /> Add Aircraft
          </Button>
        </div>

        <Card>
          <CardContent className="p-4 flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search tail number, serial number, manufacturer, model..."
                className="w-full rounded-lg border border-slate-300 py-1.5 pl-9 pr-3 text-sm"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
            >
              <option value="">All Statuses</option>
              <option value="OPERATIONAL">Operational</option>
              <option value="UNDER_MAINTENANCE">Under Maintenance</option>
              <option value="SCHEDULED_CHECK">Scheduled Check</option>
              <option value="AOG">AOG</option>
              <option value="STORAGE">Storage</option>
            </select>
          </CardContent>
        </Card>

        {loading ? (
          <LoadingSkeleton rows={8} />
        ) : aircraft.length === 0 ? (
          <EmptyState
            title="No aircraft found"
            description="Adjust your search filters or register a new aircraft in the fleet."
          />
        ) : (
          <Card>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3">Tail #</th>
                    <th className="px-4 py-3">Manufacturer & Model</th>
                    <th className="px-4 py-3">Serial #</th>
                    <th className="px-4 py-3">Year</th>
                    <th className="px-4 py-3">Flight Hours (Sim)</th>
                    <th className="px-4 py-3">Next Check</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {aircraft.map((a) => (
                    <tr key={a.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-semibold text-slate-900">
                        <Link href={`/aircraft/${a.id}`} className="flex items-center gap-1.5 text-sky-700 hover:underline">
                          <Plane className="h-3.5 w-3.5" />
                          {a.registrationNumber}
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">
                          {a.model.manufacturer} {a.model.modelName}
                        </p>
                        <p className="text-[11px] text-slate-500">{a.model.category}</p>
                      </td>
                      <td className="px-4 py-3 font-mono">{a.serialNumber}</td>
                      <td className="px-4 py-3">{a.yearOfManufacture}</td>
                      <td className="px-4 py-3 font-mono">
                        {Number(a.totalFlightHours).toLocaleString()} hrs / {a.totalFlightCycles.toLocaleString()} cyc
                      </td>
                      <td className="px-4 py-3">
                        {a.nextScheduledMaintenance ? a.nextScheduledMaintenance.slice(0, 10) : "—"}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={a.operationalStatus} />
                      </td>
                      <td className="px-4 py-3 text-right space-x-1">
                        <Link
                          href={`/aircraft/${a.id}`}
                          className="inline-flex items-center rounded-md p-1.5 text-slate-600 hover:bg-slate-100"
                          title="View Profile"
                        >
                          <Eye className="h-4 w-4" />
                        </Link>
                        <button
                          onClick={() => openEdit(a)}
                          className="inline-flex items-center rounded-md p-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
                          title="Edit"
                        >
                          <Edit className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => setArchiveTarget(a)}
                          className="inline-flex items-center rounded-md p-1.5 text-rose-600 hover:bg-rose-50 cursor-pointer"
                          title="Archive"
                        >
                          <Archive className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        )}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit ${editing.registrationNumber}` : "Add New Aircraft"}
      >
        <form onSubmit={handleSave} className="space-y-3 text-sm">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tail / Registration *</label>
              <input
                required
                value={form.registrationNumber}
                onChange={(e) => setForm({ ...form, registrationNumber: e.target.value })}
                placeholder="FX-151"
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Serial Number *</label>
              <input
                required
                value={form.serialNumber}
                onChange={(e) => setForm({ ...form, serialNumber: e.target.value })}
                placeholder="FFX-SN-2051"
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Aircraft Model *</label>
            <select
              required
              value={form.modelId}
              onChange={(e) => setForm({ ...form, modelId: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5"
            >
              {models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.manufacturer} {m.modelName} ({m.category})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Year</label>
              <input
                type="number"
                value={form.yearOfManufacture}
                onChange={(e) => setForm({ ...form, yearOfManufacture: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Flight Hours (Sim)</label>
              <input
                type="number"
                step="0.1"
                value={form.totalFlightHours}
                onChange={(e) => setForm({ ...form, totalFlightHours: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Flight Cycles (Sim)</label>
              <input
                type="number"
                value={form.totalFlightCycles}
                onChange={(e) => setForm({ ...form, totalFlightCycles: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Operational Status</label>
              <select
                value={form.operationalStatus}
                onChange={(e) => setForm({ ...form, operationalStatus: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5"
              >
                <option value="OPERATIONAL">Operational</option>
                <option value="UNDER_MAINTENANCE">Under Maintenance</option>
                <option value="SCHEDULED_CHECK">Scheduled Check</option>
                <option value="AOG">AOG</option>
                <option value="STORAGE">Storage</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Next Scheduled Check</label>
              <input
                type="date"
                value={form.nextScheduledMaintenance}
                onChange={(e) => setForm({ ...form, nextScheduledMaintenance: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Remarks</label>
            <textarea
              rows={2}
              value={form.remarks}
              onChange={(e) => setForm({ ...form, remarks: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">{editing ? "Save Changes" : "Create Aircraft"}</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        onConfirm={() => archiveTarget && handleArchive(archiveTarget)}
        title="Archive Aircraft"
        message={`Archive ${archiveTarget?.registrationNumber}? Aircraft with active work orders cannot be archived.`}
        confirmLabel="Archive"
      />
    </AppShell>
  );
}

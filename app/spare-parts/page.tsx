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
import { AlertTriangle, Plus, Search } from "lucide-react";

interface SparePartItem {
  id: string;
  partNumber: string;
  partName: string;
  category: string;
  ataChapter: string | null;
  manufacturer: string;
  unitOfMeasurement: string;
  unitPrice: string;
  currentQuantity: number;
  minimumStockLevel: number;
  reorderQuantity: number;
  leadTimeDays: number;
  stockStatus: string;
  reorderPoint: number;
  eoq: number;
  totalValue: number;
  needsReorder: boolean;
  location: { code: string } | null;
  primarySupplier: { companyName: string } | null;
}

export default function SparePartsPage() {
  const { toast } = useToast();
  const [parts, setParts] = useState<SparePartItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [reorderOnly, setReorderOnly] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

  const [form, setForm] = useState({
    partNumber: "",
    partName: "",
    category: "Airframe",
    ataChapter: "53",
    manufacturer: "",
    unitPrice: 250,
    minimumStockLevel: 5,
    reorderQuantity: 15,
    safetyStock: 3,
    averageDailyDemand: 0.3,
    leadTimeDays: 14,
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (statusFilter) params.set("status", statusFilter);
    const res = await fetch(`/api/spare-parts?${params.toString()}`);
    if (res.ok) {
      const d = await res.json();
      setParts(d.parts ?? []);
    }
    setLoading(false);
  }, [q, statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/spare-parts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const d = await res.json();
    if (!res.ok) {
      toast({ title: "Create failed", description: d.error, variant: "error" });
      return;
    }
    toast({ title: "Spare part added", description: d.part.partNumber, variant: "success" });
    setCreateOpen(false);
    loadData();
  }

  const displayed = reorderOnly ? parts.filter((p) => p.needsReorder) : parts;
  const totalValuation = parts.reduce((sum, p) => sum + p.totalValue, 0);
  const reorderCount = parts.filter((p) => p.needsReorder).length;

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Spare Parts Catalog & Reorder Intelligence</h1>
            <p className="text-xs text-slate-500">
              Total Valuation: <span className="font-semibold text-slate-800">${totalValuation.toLocaleString(undefined, { maximumFractionDigits: 2 })}</span> · ROP = Daily Demand × Lead Time + Safety Stock · EOQ = √(2DS/H)
            </p>
          </div>
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" /> Add Spare Part
          </Button>
        </div>

        {reorderCount > 0 && (
          <div className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
            <div className="flex items-center gap-2 font-medium">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              {reorderCount} SKU(s) are at or below their calculated Reorder Point (ROP).
            </div>
            <button
              onClick={() => setReorderOnly((v) => !v)}
              className="font-semibold underline cursor-pointer"
            >
              {reorderOnly ? "Show All SKUs" : "View Reorder Recommendations"}
            </button>
          </div>
        )}

        <Card>
          <CardContent className="p-4 flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search part number, name, ATA chapter, manufacturer..."
                className="w-full rounded-lg border border-slate-300 py-1.5 pl-9 pr-3 text-sm"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
            >
              <option value="">All Stock Statuses</option>
              <option value="IN_STOCK">In Stock</option>
              <option value="LOW_STOCK">Low Stock</option>
              <option value="OUT_OF_STOCK">Out of Stock</option>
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
                    <th className="px-4 py-3">Part #</th>
                    <th className="px-4 py-3">Name & Category</th>
                    <th className="px-4 py-3">ATA</th>
                    <th className="px-4 py-3">Qty / Min</th>
                    <th className="px-4 py-3">ROP / EOQ</th>
                    <th className="px-4 py-3">Unit Price</th>
                    <th className="px-4 py-3">Value</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {displayed.slice(0, 120).map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono font-semibold text-slate-900">{p.partNumber}</td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{p.partName}</p>
                        <p className="text-[11px] text-slate-500">{p.category} · {p.location?.code ?? "—"}</p>
                      </td>
                      <td className="px-4 py-3 font-mono">{p.ataChapter ?? "—"}</td>
                      <td className="px-4 py-3 font-mono">{p.currentQuantity} / {p.minimumStockLevel}</td>
                      <td className="px-4 py-3 font-mono">
                        ROP: {p.reorderPoint} · EOQ: {p.eoq}
                        {p.needsReorder && (
                          <span className="ml-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                            REORDER
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono">${Number(p.unitPrice).toLocaleString()}</td>
                      <td className="px-4 py-3 font-mono">${p.totalValue.toLocaleString(undefined, { maximumFractionDigits: 0 })}</td>
                      <td className="px-4 py-3"><StatusBadge status={p.stockStatus} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        )}
      </div>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Add Spare Part SKU">
        <form onSubmit={handleCreate} className="space-y-3 text-sm">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Part Number *</label>
              <input
                required
                value={form.partNumber}
                onChange={(e) => setForm({ ...form, partNumber: e.target.value })}
                placeholder="FFX-32-1999"
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">ATA Chapter</label>
              <input
                value={form.ataChapter}
                onChange={(e) => setForm({ ...form, ataChapter: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Part Name *</label>
            <input
              required
              value={form.partName}
              onChange={(e) => setForm({ ...form, partName: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Category *</label>
              <input
                required
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Manufacturer *</label>
              <input
                required
                value={form.manufacturer}
                onChange={(e) => setForm({ ...form, manufacturer: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Unit Price ($)</label>
              <input
                type="number"
                step="0.01"
                value={form.unitPrice}
                onChange={(e) => setForm({ ...form, unitPrice: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Min Stock</label>
              <input
                type="number"
                value={form.minimumStockLevel}
                onChange={(e) => setForm({ ...form, minimumStockLevel: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Lead Time (Days)</label>
              <input
                type="number"
                value={form.leadTimeDays}
                onChange={(e) => setForm({ ...form, leadTimeDays: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Part</Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}

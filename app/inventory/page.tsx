"use client";

import React, { useCallback, useEffect, useState } from "react";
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
import { ArrowLeftRight, ShieldAlert } from "lucide-react";

interface BatchRow {
  id: string;
  batchNumber: string;
  quantityAvailable: number;
  quantityReserved: number;
  expiryDate: string | null;
  traceabilityDocRef: string | null;
  serviceabilityStatus: string;
  approvalStatus: string;
  sparePart: { id: string; partNumber: string; partName: string };
  location: { code: string } | null;
}

interface MovementRow {
  id: string;
  movementNumber: string;
  movementType: string;
  quantity: number;
  previousQuantity: number;
  newQuantity: number;
  referenceNumber: string | null;
  movementDate: string;
  sparePart: { partNumber: string; partName: string };
  performedBy: { name: string } | null;
}

export default function InventoryPage() {
  const { toast } = useToast();
  const [batches, setBatches] = useState<BatchRow[]>([]);
  const [movements, setMovements] = useState<MovementRow[]>([]);
  const [parts, setParts] = useState<{ id: string; partNumber: string; partName: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"batches" | "movements">("batches");
  const [movOpen, setMovOpen] = useState(false);

  const [movForm, setMovForm] = useState({
    sparePartId: "",
    batchId: "",
    movementType: "RECEIVE",
    quantity: 5,
    referenceNumber: "",
    reason: "",
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    const [mRes, pRes] = await Promise.all([
      fetch("/api/inventory/movements"),
      fetch("/api/spare-parts"),
    ]);
    if (mRes.ok) {
      const d = await mRes.json();
      setBatches(d.batches ?? []);
      setMovements(d.movements ?? []);
    }
    if (pRes.ok) {
      const p = await pRes.json();
      setParts(p.parts ?? []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleMovement(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/inventory/movements", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...movForm,
        batchId: movForm.batchId || null,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      toast({ title: "Transaction blocked", description: d.error, variant: "error" });
      return;
    }
    toast({
      title: "Stock movement recorded",
      description: `${d.movement.movementNumber} (${d.movement.movementType})`,
      variant: "success",
    });
    setMovOpen(false);
    loadData();
  }

  const partBatches = batches.filter((b) => b.sparePart.id === movForm.sparePartId);

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Inventory Batches & Stock Movements</h1>
            <p className="text-xs text-slate-500">
              Quantity is strictly separated from Serviceability & Approval status. Quarantined/expired batches cannot be issued.
            </p>
          </div>
          <Button
            onClick={() => {
              setMovForm((f) => ({ ...f, sparePartId: parts[0]?.id ?? "" }));
              setMovOpen(true);
            }}
          >
            <ArrowLeftRight className="h-4 w-4" /> Record Stock Movement
          </Button>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant={tab === "batches" ? "primary" : "outline"}
            size="sm"
            onClick={() => setTab("batches")}
          >
            Inventory Batches ({batches.length})
          </Button>
          <Button
            variant={tab === "movements" ? "primary" : "outline"}
            size="sm"
            onClick={() => setTab("movements")}
          >
            Stock Movement Ledger ({movements.length})
          </Button>
        </div>

        <div className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-2.5 text-xs text-sky-900 flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 text-sky-600 shrink-0" />
          Aviation Traceability Guard: All stock changes execute inside ACID PostgreSQL transactions preventing negative balances and blocking non-serviceable issues.
        </div>

        {loading ? (
          <LoadingSkeleton rows={8} />
        ) : tab === "batches" ? (
          <Card>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3">Batch #</th>
                    <th className="px-4 py-3">Part</th>
                    <th className="px-4 py-3">Location</th>
                    <th className="px-4 py-3">Avail / Res</th>
                    <th className="px-4 py-3">Expiry</th>
                    <th className="px-4 py-3">Traceability</th>
                    <th className="px-4 py-3">Serviceability</th>
                    <th className="px-4 py-3">Approval</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {batches.slice(0, 120).map((b) => (
                    <tr key={b.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono font-semibold">{b.batchNumber}</td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{b.sparePart.partNumber}</p>
                        <p className="text-[11px] text-slate-500">{b.sparePart.partName}</p>
                      </td>
                      <td className="px-4 py-3">{b.location?.code ?? "—"}</td>
                      <td className="px-4 py-3 font-mono">{b.quantityAvailable} / {b.quantityReserved}</td>
                      <td className="px-4 py-3">{b.expiryDate ? b.expiryDate.slice(0, 10) : "N/A"}</td>
                      <td className="px-4 py-3 font-mono text-[11px]">{b.traceabilityDocRef ?? "—"}</td>
                      <td className="px-4 py-3"><StatusBadge status={b.serviceabilityStatus} /></td>
                      <td className="px-4 py-3"><StatusBadge status={b.approvalStatus} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>Recent Stock Movements</CardTitle>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3">Movement #</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Part</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Qty</th>
                    <th className="px-4 py-3">Prev → New</th>
                    <th className="px-4 py-3">Reference</th>
                    <th className="px-4 py-3">By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {movements.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono font-semibold">{m.movementNumber}</td>
                      <td className="px-4 py-3">{m.movementDate.slice(0, 10)}</td>
                      <td className="px-4 py-3">{m.sparePart.partNumber}</td>
                      <td className="px-4 py-3"><StatusBadge status={m.movementType} /></td>
                      <td className="px-4 py-3 font-mono font-semibold">{m.quantity}</td>
                      <td className="px-4 py-3 font-mono">{m.previousQuantity} → {m.newQuantity}</td>
                      <td className="px-4 py-3 font-mono">{m.referenceNumber ?? "—"}</td>
                      <td className="px-4 py-3">{m.performedBy?.name ?? "System"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        )}
      </div>

      <Modal open={movOpen} onClose={() => setMovOpen(false)} title="Record Stock Movement">
        <form onSubmit={handleMovement} className="space-y-3 text-sm">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Spare Part *</label>
            <select
              required
              value={movForm.sparePartId}
              onChange={(e) => setMovForm({ ...movForm, sparePartId: e.target.value, batchId: "" })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5"
            >
              {parts.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.partNumber} — {p.partName}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Movement Type *</label>
              <select
                value={movForm.movementType}
                onChange={(e) => setMovForm({ ...movForm, movementType: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5"
              >
                <option value="RECEIVE">Receive Stock</option>
                <option value="ISSUE">Issue Stock</option>
                <option value="RESERVE">Reserve Stock</option>
                <option value="RELEASE_RESERVATION">Release Reservation</option>
                <option value="RETURN">Return Unused</option>
                <option value="QUARANTINE">Quarantine Batch</option>
                <option value="ADJUSTMENT">Adjustment (Deduct)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Quantity *</label>
              <input
                type="number"
                min={1}
                required
                value={movForm.quantity}
                onChange={(e) => setMovForm({ ...movForm, quantity: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
          </div>

          {movForm.movementType !== "RECEIVE" && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Select Batch</label>
              <select
                value={movForm.batchId}
                onChange={(e) => setMovForm({ ...movForm, batchId: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5"
              >
                <option value="">-- Select Batch --</option>
                {partBatches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.batchNumber} (Avail: {b.quantityAvailable}, {b.serviceabilityStatus}/{b.approvalStatus})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Reference #</label>
            <input
              value={movForm.referenceNumber}
              onChange={(e) => setMovForm({ ...movForm, referenceNumber: e.target.value })}
              placeholder="WO-2026-0001 or COC ref"
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Reason</label>
            <input
              value={movForm.reason}
              onChange={(e) => setMovForm({ ...movForm, reason: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setMovOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Execute Transaction</Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}

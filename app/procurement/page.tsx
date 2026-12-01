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
import { Check, PackageCheck, Plus, X } from "lucide-react";

interface PoRow {
  id: string;
  poNumber: string;
  orderDate: string;
  expectedDeliveryDate: string;
  totalAmount: string;
  approvalStatus: string;
  orderStatus: string;
  paymentStatus: string;
  supplier: { companyName: string };
  items: Array<{
    id: string;
    orderedQuantity: number;
    receivedQuantity: number;
    unitPrice: string;
    sparePart: { partNumber: string; partName: string };
  }>;
}

export default function ProcurementPage() {
  const { toast } = useToast();
  const [orders, setOrders] = useState<PoRow[]>([]);
  const [suppliers, setSuppliers] = useState<{ id: string; companyName: string }[]>([]);
  const [parts, setParts] = useState<{ id: string; partNumber: string; partName: string; unitPrice: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("");
  const [createOpen, setCreateOpen] = useState(false);

  const [form, setForm] = useState({
    supplierId: "",
    expectedDeliveryDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
    sparePartId: "",
    orderedQuantity: 10,
    unitPrice: 100,
    notes: "",
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    const [poRes, supRes, pRes] = await Promise.all([
      fetch(`/api/procurement${statusFilter ? `?status=${statusFilter}` : ""}`),
      fetch("/api/suppliers"),
      fetch("/api/spare-parts"),
    ]);
    if (poRes.ok) setOrders((await poRes.json()).purchaseOrders ?? []);
    if (supRes.ok) setSuppliers((await supRes.json()).suppliers ?? []);
    if (pRes.ok) setParts((await pRes.json()).parts ?? []);
    setLoading(false);
  }, [statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/procurement", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        supplierId: form.supplierId,
        expectedDeliveryDate: form.expectedDeliveryDate,
        notes: form.notes,
        submitForApproval: true,
        items: [
          {
            sparePartId: form.sparePartId,
            orderedQuantity: form.orderedQuantity,
            unitPrice: form.unitPrice,
          },
        ],
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      toast({ title: "Create PO failed", description: d.error, variant: "error" });
      return;
    }
    toast({ title: "Purchase Order created", description: d.purchaseOrder.poNumber, variant: "success" });
    setCreateOpen(false);
    loadData();
  }

  async function handleAction(id: string, action: string) {
    const res = await fetch(`/api/procurement/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    const d = await res.json();
    if (!res.ok) {
      toast({ title: "Action denied / failed", description: d.error, variant: "error" });
      return;
    }
    toast({
      title: `PO ${action.toLowerCase()}`,
      description: `${d.purchaseOrder.poNumber} -> ${d.purchaseOrder.orderStatus}`,
      variant: "success",
    });
    loadData();
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Procurement & Purchase Orders</h1>
            <p className="text-xs text-slate-500">
              Role-restricted PO approvals and transactional stock receiving into inventory batches.
            </p>
          </div>
          <Button
            onClick={() => {
              const firstPart = parts[0];
              setForm((f) => ({
                ...f,
                supplierId: suppliers[0]?.id ?? "",
                sparePartId: firstPart?.id ?? "",
                unitPrice: firstPart ? Number(firstPart.unitPrice) : 100,
              }));
              setCreateOpen(true);
            }}
          >
            <Plus className="h-4 w-4" /> Create Purchase Order
          </Button>
        </div>

        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
            >
              <option value="">All Order Statuses</option>
              <option value="DRAFT">Draft</option>
              <option value="PENDING_APPROVAL">Pending Approval</option>
              <option value="APPROVED">Approved</option>
              <option value="ORDERED">Ordered</option>
              <option value="PARTIALLY_RECEIVED">Partially Received</option>
              <option value="RECEIVED">Received</option>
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
                    <th className="px-4 py-3">PO #</th>
                    <th className="px-4 py-3">Supplier</th>
                    <th className="px-4 py-3">Items</th>
                    <th className="px-4 py-3">Expected</th>
                    <th className="px-4 py-3">Total</th>
                    <th className="px-4 py-3">Approval</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Workflow</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {orders.slice(0, 100).map((po) => (
                    <tr key={po.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono font-semibold">{po.poNumber}</td>
                      <td className="px-4 py-3 font-medium">{po.supplier.companyName}</td>
                      <td className="px-4 py-3">
                        {po.items.map((i) => `${i.sparePart.partNumber} (${i.receivedQuantity}/${i.orderedQuantity})`).join(", ")}
                      </td>
                      <td className="px-4 py-3">{po.expectedDeliveryDate.slice(0, 10)}</td>
                      <td className="px-4 py-3 font-mono">${Number(po.totalAmount).toLocaleString()}</td>
                      <td className="px-4 py-3"><StatusBadge status={po.approvalStatus} /></td>
                      <td className="px-4 py-3"><StatusBadge status={po.orderStatus} /></td>
                      <td className="px-4 py-3 text-right space-x-1">
                        {po.orderStatus === "PENDING_APPROVAL" && (
                          <>
                            <Button size="sm" variant="secondary" onClick={() => handleAction(po.id, "APPROVE")}>
                              <Check className="h-3.5 w-3.5" /> Approve
                            </Button>
                            <Button size="sm" variant="danger" onClick={() => handleAction(po.id, "REJECT")}>
                              <X className="h-3.5 w-3.5" />
                            </Button>
                          </>
                        )}
                        {(po.orderStatus === "APPROVED" ||
                          po.orderStatus === "ORDERED" ||
                          po.orderStatus === "PARTIALLY_RECEIVED") && (
                          <Button size="sm" variant="primary" onClick={() => handleAction(po.id, "RECEIVE")}>
                            <PackageCheck className="h-3.5 w-3.5" /> Receive
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        )}
      </div>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Purchase Order">
        <form onSubmit={handleCreate} className="space-y-3 text-sm">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Supplier *</label>
            <select
              required
              value={form.supplierId}
              onChange={(e) => setForm({ ...form, supplierId: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5"
            >
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.companyName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Spare Part *</label>
            <select
              required
              value={form.sparePartId}
              onChange={(e) => {
                const p = parts.find((x) => x.id === e.target.value);
                setForm({
                  ...form,
                  sparePartId: e.target.value,
                  unitPrice: p ? Number(p.unitPrice) : form.unitPrice,
                });
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5"
            >
              {parts.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.partNumber} — {p.partName}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Quantity *</label>
              <input
                type="number"
                min={1}
                required
                value={form.orderedQuantity}
                onChange={(e) => setForm({ ...form, orderedQuantity: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Unit Price ($)</label>
              <input
                type="number"
                step="0.01"
                required
                value={form.unitPrice}
                onChange={(e) => setForm({ ...form, unitPrice: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Expected Date</label>
              <input
                type="date"
                required
                value={form.expectedDeliveryDate}
                onChange={(e) => setForm({ ...form, expectedDeliveryDate: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Submit for Approval</Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}

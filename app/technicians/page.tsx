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
import { Plus, Search } from "lucide-react";

interface TechnicianRow {
  id: string;
  employeeCode: string;
  name: string;
  department: string;
  designation: string;
  skillCategory: string;
  qualificationDesc: string;
  email: string;
  phone: string;
  employmentStatus: string;
  activeTasks: number;
  completedTasks: number;
  totalLaborHours: number;
}

export default function TechniciansPage() {
  const { toast } = useToast();
  const [technicians, setTechnicians] = useState<TechnicianRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [createOpen, setCreateOpen] = useState(false);

  const [form, setForm] = useState({
    employeeCode: "",
    name: "",
    department: "Airframe & Structures",
    designation: "Senior Maintenance Engineer",
    skillCategory: "Airframe",
    qualificationDesc: "Simulated MRO Qualification (Academic Demo)",
    email: "",
    phone: "",
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    const res = await fetch(`/api/technicians${q ? `?q=${encodeURIComponent(q)}` : ""}`);
    if (res.ok) setTechnicians((await res.json()).technicians ?? []);
    setLoading(false);
  }, [q]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/technicians", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const d = await res.json();
    if (!res.ok) {
      toast({ title: "Create failed", description: d.error, variant: "error" });
      return;
    }
    toast({ title: "Technician added", description: d.technician.name, variant: "success" });
    setCreateOpen(false);
    loadData();
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Technician Workforce Management</h1>
            <p className="text-xs text-slate-500">
              Fictional personnel roster, skill categories, workload & recorded labor hours.
            </p>
          </div>
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" /> Add Technician
          </Button>
        </div>

        <Card>
          <CardContent className="p-4">
            <div className="relative max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search technician name, code, department, skill..."
                className="w-full rounded-lg border border-slate-300 py-1.5 pl-9 pr-3 text-sm"
              />
            </div>
          </CardContent>
        </Card>

        {loading ? (
          <LoadingSkeleton rows={6} />
        ) : (
          <Card>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3">Code</th>
                    <th className="px-4 py-3">Technician</th>
                    <th className="px-4 py-3">Department & Skill</th>
                    <th className="px-4 py-3">Active / Done WOs</th>
                    <th className="px-4 py-3">Labor Hours</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {technicians.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono font-semibold">{t.employeeCode}</td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{t.name}</p>
                        <p className="text-[11px] text-slate-500">{t.designation}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p>{t.department}</p>
                        <p className="text-[11px] text-slate-500">Skill: {t.skillCategory}</p>
                      </td>
                      <td className="px-4 py-3 font-mono">{t.activeTasks} active / {t.completedTasks} done</td>
                      <td className="px-4 py-3 font-mono">{t.totalLaborHours} hrs</td>
                      <td className="px-4 py-3"><StatusBadge status={t.employmentStatus} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        )}
      </div>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Add Technician">
        <form onSubmit={handleCreate} className="space-y-3 text-sm">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Employee Code *</label>
              <input
                required
                value={form.employeeCode}
                onChange={(e) => setForm({ ...form, employeeCode: e.target.value })}
                placeholder="TECH-1041"
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name *</label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Email *</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Phone *</label>
              <input
                required
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Technician</Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}

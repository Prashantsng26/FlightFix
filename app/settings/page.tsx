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
import { Plus, Shield } from "lucide-react";

interface UserRow {
  id: string;
  name: string;
  email: string;
  department: string | null;
  isActive: boolean;
  role: { name: string; displayName: string };
}

export default function SettingsPage() {
  const { toast } = useToast();
  const [me, setMe] = useState<UserRow | null>(null);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);

  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    roleName: "MAINTENANCE_TECHNICIAN",
    department: "Line Maintenance",
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    const meRes = await fetch("/api/auth/me");
    if (meRes.ok) {
      const d = await meRes.json();
      setMe(d.user);
      if (d.user?.role?.name === "SYSTEM_ADMIN") {
        setIsAdmin(true);
        const uRes = await fetch("/api/users");
        if (uRes.ok) setUsers((await uRes.json()).users ?? []);
      }
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const d = await res.json();
    if (!res.ok) {
      toast({ title: "Create user failed", description: d.error, variant: "error" });
      return;
    }
    toast({ title: "User created", description: d.user.email, variant: "success" });
    setCreateOpen(false);
    loadData();
  }

  async function toggleActive(u: UserRow) {
    const res = await fetch(`/api/users/${u.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !u.isActive }),
    });
    if (res.ok) {
      toast({ title: "User updated", variant: "success" });
      loadData();
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Profile & System Settings</h1>
          <p className="text-xs text-slate-500">
            Account profile, role-based access control (RBAC) overview, and administrator user management.
          </p>
        </div>

        {loading ? (
          <LoadingSkeleton rows={6} />
        ) : (
          <>
            {me && (
              <Card>
                <CardHeader>
                  <CardTitle>Current User Profile</CardTitle>
                </CardHeader>
                <CardContent className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
                  <div>
                    <p className="text-xs text-slate-500">Name</p>
                    <p className="font-semibold">{me.name}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Email</p>
                    <p className="font-mono text-xs">{me.email}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Assigned Role</p>
                    <p className="font-semibold text-sky-700">{me.role.displayName}</p>
                  </div>
                </CardContent>
              </Card>
            )}

            {isAdmin ? (
              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                  <CardTitle>User & Role Management (System Admin)</CardTitle>
                  <Button size="sm" onClick={() => setCreateOpen(true)}>
                    <Plus className="h-3.5 w-3.5" /> Add User
                  </Button>
                </CardHeader>
                <CardContent className="p-0 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="px-4 py-3">Name</th>
                        <th className="px-4 py-3">Email</th>
                        <th className="px-4 py-3">Role</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {users.map((u) => (
                        <tr key={u.id}>
                          <td className="px-4 py-3 font-medium">{u.name}</td>
                          <td className="px-4 py-3 font-mono">{u.email}</td>
                          <td className="px-4 py-3">{u.role.displayName}</td>
                          <td className="px-4 py-3">
                            <StatusBadge status={u.isActive ? "ACTIVE" : "CANCELLED"} />
                          </td>
                          <td className="px-4 py-3 text-right">
                            <Button size="sm" variant="outline" onClick={() => toggleActive(u)}>
                              {u.isActive ? "Deactivate" : "Activate"}
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </CardContent>
              </Card>
            ) : (
              <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-600 flex items-center gap-2">
                <Shield className="h-4 w-4 text-slate-500" />
                User management is restricted to System Administrators (`SYSTEM_ADMIN`).
              </div>
            )}
          </>
        )}
      </div>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create User">
        <form onSubmit={handleCreateUser} className="space-y-3 text-sm">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name *</label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
            />
          </div>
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
            <label className="block text-xs font-semibold text-slate-700 mb-1">Initial Password *</label>
            <input
              type="password"
              required
              minLength={8}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Role *</label>
            <select
              value={form.roleName}
              onChange={(e) => setForm({ ...form, roleName: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5"
            >
              <option value="SYSTEM_ADMIN">System Administrator</option>
              <option value="MRO_MANAGER">MRO Manager</option>
              <option value="MAINTENANCE_SUPERVISOR">Maintenance Supervisor</option>
              <option value="MAINTENANCE_TECHNICIAN">Maintenance Technician</option>
              <option value="INVENTORY_MANAGER">Inventory Manager</option>
              <option value="PROCUREMENT_OFFICER">Procurement Officer</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Create User</Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}

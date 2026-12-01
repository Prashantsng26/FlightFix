"use client";

import React, { useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { Card, CardContent, CardHeader, CardTitle, LoadingSkeleton } from "@/components/ui/primitives";

interface AuditRow {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  description: string;
  createdAt: string;
  user: { name: string; email: string; role: { displayName: string } } | null;
}

export default function AuditLogsPage() {
  const [logs, setLogs] = useState<AuditRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/audit-logs")
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) {
          setError(d.error ?? "Access denied");
        } else {
          setLogs(d.logs ?? []);
        }
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Immutable Operational Audit Logs</h1>
          <p className="text-xs text-slate-500">
            Read-only compliance trail of authentication, work-order, inventory, and procurement mutations.
          </p>
        </div>

        {loading ? (
          <LoadingSkeleton rows={8} />
        ) : error ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            {error}
          </div>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>Recent Audit Events ({logs.length})</CardTitle>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">User</th>
                    <th className="px-4 py-3">Action</th>
                    <th className="px-4 py-3">Entity</th>
                    <th className="px-4 py-3">Description</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {logs.map((l) => (
                    <tr key={l.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-mono whitespace-nowrap">
                        {l.createdAt.slice(0, 19).replace("T", " ")}
                      </td>
                      <td className="px-4 py-2.5">
                        {l.user ? `${l.user.name} (${l.user.role.displayName})` : "System"}
                      </td>
                      <td className="px-4 py-2.5 font-mono font-semibold text-sky-700">{l.action}</td>
                      <td className="px-4 py-2.5">{l.entityType}</td>
                      <td className="px-4 py-2.5">{l.description}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        )}
      </div>
    </AppShell>
  );
}

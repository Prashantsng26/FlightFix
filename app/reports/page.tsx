"use client";

import React, { useCallback, useEffect, useState } from "react";
import Papa from "papaparse";
import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { AppShell } from "@/components/layout/AppShell";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  LoadingSkeleton,
} from "@/components/ui/primitives";
import { Download, FileSpreadsheet, FileText, Search } from "lucide-react";

const REPORT_TYPES = [
  { id: "fleet", label: "Aircraft Fleet Report" },
  { id: "maintenance", label: "Maintenance History Report" },
  { id: "work-orders", label: "Work-Order Report" },
  { id: "inventory", label: "Spare-Parts Inventory Report" },
  { id: "low-stock", label: "Low-Stock Report" },
  { id: "purchase-orders", label: "Purchase-Order Report" },
  { id: "suppliers", label: "Supplier Performance Report" },
  { id: "expenditure", label: "Maintenance Expenditure Report" },
  { id: "defects", label: "Aviation Defect Analytics Report" },
];

export default function ReportsPage() {
  const [reportType, setReportType] = useState("fleet");
  const [q, setQ] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [title, setTitle] = useState("");
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(true);

  const loadReport = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({ type: reportType });
    if (q) params.set("q", q);
    if (fromDate) params.set("from", fromDate);
    if (toDate) params.set("to", toDate);
    const res = await fetch(`/api/reports?${params.toString()}`);
    if (res.ok) {
      const d = await res.json();
      setTitle(d.title ?? "Report");
      setRows(d.rows ?? []);
    }
    setLoading(false);
  }, [reportType, q, fromDate, toDate]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  function exportCsv() {
    if (rows.length === 0) return;
    const csv = Papa.unparse(rows);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `flightfix-${reportType}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function exportExcel() {
    if (rows.length === 0) return;
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Report");
    XLSX.writeFile(wb, `flightfix-${reportType}.xlsx`);
  }

  function exportPdf() {
    if (rows.length === 0) return;
    const doc = new jsPDF({ orientation: "landscape" });
    doc.setFontSize(14);
    doc.text(`FlightFix — ${title}`, 14, 15);
    doc.setFontSize(9);
    doc.text(`Generated: ${new Date().toISOString().slice(0, 19).replace("T", " ")} UTC`, 14, 21);

    const headers = Object.keys(rows[0]);
    const body = rows.slice(0, 200).map((r) => headers.map((h) => String(r[h] ?? "")));
    autoTable(doc, {
      startY: 26,
      head: [headers],
      body,
      styles: { fontSize: 7 },
    });
    doc.save(`flightfix-${reportType}.pdf`);
  }

  const columns = rows.length > 0 ? Object.keys(rows[0]) : [];

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Operational Reports & Exports</h1>
            <p className="text-xs text-slate-500">
              Export live PostgreSQL operational reports to CSV, Excel (.xlsx), or PDF.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={exportCsv} disabled={rows.length === 0}>
              <Download className="h-3.5 w-3.5" /> CSV
            </Button>
            <Button variant="outline" size="sm" onClick={exportExcel} disabled={rows.length === 0}>
              <FileSpreadsheet className="h-3.5 w-3.5" /> Excel
            </Button>
            <Button variant="primary" size="sm" onClick={exportPdf} disabled={rows.length === 0}>
              <FileText className="h-3.5 w-3.5" /> PDF
            </Button>
          </div>
        </div>

        <Card>
          <CardContent className="p-4 grid grid-cols-1 md:grid-cols-4 gap-3">
            <select
              value={reportType}
              onChange={(e) => setReportType(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
            >
              {REPORT_TYPES.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Filter rows..."
                className="w-full rounded-lg border border-slate-300 py-1.5 pl-9 pr-3 text-sm"
              />
            </div>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </CardContent>
        </Card>

        {loading ? (
          <LoadingSkeleton rows={8} />
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>{title} ({rows.length} records)</CardTitle>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    {columns.map((c) => (
                      <th key={c} className="px-4 py-3 whitespace-nowrap">{c}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.slice(0, 100).map((r, idx) => (
                    <tr key={idx} className="hover:bg-slate-50">
                      {columns.map((c) => (
                        <td key={c} className="px-4 py-2.5 whitespace-nowrap">
                          {String(r[c] ?? "")}
                        </td>
                      ))}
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

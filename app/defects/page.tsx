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
import { AlertTriangle, FileUp, Search } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

interface DefectPayload {
  defects: Array<{
    id: string;
    externalReportId: string;
    sourceSystem: string;
    reportDate: string;
    aircraftMake: string;
    aircraftModel: string;
    componentCategory: string;
    defectCategory: string;
    description: string;
    severity: string;
    isSynthetic: boolean;
  }>;
  totalCount: number;
  imports: Array<{
    id: string;
    datasetName: string;
    publisher: string;
    originalFilename: string;
    importTimestamp: string;
    totalSourceRecords: number;
    importedRecords: number;
    rejectedRecords: number;
  }>;
  analytics: {
    byYear: { year: string; count: number }[];
    byModel: { name: string; count: number }[];
    byComponent: { name: string; count: number }[];
    byCategory: { name: string; count: number }[];
  };
}

export default function DefectsPage() {
  const { toast } = useToast();
  const [data, setData] = useState<DefectPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [year, setYear] = useState("");
  const [importOpen, setImportOpen] = useState(false);
  const [csvText, setCsvText] = useState("");
  const [filename, setFilename] = useState("faa_sdr_upload.csv");
  const [importing, setImporting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (year) params.set("year", year);
    const res = await fetch(`/api/defects?${params.toString()}`);
    if (res.ok) setData(await res.json());
    setLoading(false);
  }, [q, year]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFilename(file.name);
    setCsvText(await file.text());
  }

  async function handleImport(e: React.FormEvent) {
    e.preventDefault();
    setImporting(true);
    const res = await fetch("/api/defects/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        csvText,
        originalFilename: filename,
        datasetName: "FAA Service Difficulty Reports (SDR)",
        publisher: "Federal Aviation Administration (FAA)",
        sourceUrl: "https://www.faa.gov/av-info/download_SDR",
      }),
    });
    const d = await res.json();
    setImporting(false);
    if (!res.ok) {
      toast({ title: "Import failed", description: d.error, variant: "error" });
      return;
    }
    toast({
      title: "Dataset imported",
      description: `Imported ${d.importedCount} record(s), rejected/skipped ${d.rejectedCount}.`,
      variant: "success",
    });
    setImportOpen(false);
    loadData();
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Aviation Defect & Safety Data</h1>
            <p className="text-xs text-slate-500">
              Supports FAA Service Difficulty Report (SDR) CSV imports with full provenance tracking. Reported defects do not imply confirmed failures.
            </p>
          </div>
          <Button onClick={() => setImportOpen(true)}>
            <FileUp className="h-4 w-4" /> Import FAA SDR CSV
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
                placeholder="Search report ID, model, component, narrative..."
                className="w-full rounded-lg border border-slate-300 py-1.5 pl-9 pr-3 text-sm"
              />
            </div>
            <input
              type="number"
              value={year}
              onChange={(e) => setYear(e.target.value)}
              placeholder="Filter Year (e.g. 2025)"
              className="w-44 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </CardContent>
        </Card>

        {loading || !data ? (
          <LoadingSkeleton rows={8} />
        ) : (
          <>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card>
                <CardHeader>
                  <CardTitle>Year-Wise Defect Distribution ({data.totalCount} total)</CardTitle>
                </CardHeader>
                <CardContent className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.analytics.byYear}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="year" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="count" name="Reports" fill="#0B2545" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Top Defect Categories</CardTitle>
                </CardHeader>
                <CardContent className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.analytics.byCategory} layout="vertical">
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis type="number" tick={{ fontSize: 11 }} />
                      <YAxis dataKey="name" type="category" width={120} tick={{ fontSize: 10 }} />
                      <Tooltip />
                      <Bar dataKey="count" name="Reports" fill="#F59E0B" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle>Dataset Import Provenance History</CardTitle>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-2.5">Dataset</th>
                      <th className="px-4 py-2.5">Publisher</th>
                      <th className="px-4 py-2.5">Filename</th>
                      <th className="px-4 py-2.5">Source / Imported / Rejected</th>
                      <th className="px-4 py-2.5">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.imports.map((imp) => (
                      <tr key={imp.id}>
                        <td className="px-4 py-2.5 font-medium">{imp.datasetName}</td>
                        <td className="px-4 py-2.5">{imp.publisher}</td>
                        <td className="px-4 py-2.5 font-mono">{imp.originalFilename}</td>
                        <td className="px-4 py-2.5 font-mono">
                          {imp.totalSourceRecords} / {imp.importedRecords} / {imp.rejectedRecords}
                        </td>
                        <td className="px-4 py-2.5">{imp.importTimestamp.slice(0, 16).replace("T", " ")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Defect Reports</CardTitle>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3">Report ID</th>
                      <th className="px-4 py-3">Source</th>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Aircraft</th>
                      <th className="px-4 py-3">Component</th>
                      <th className="px-4 py-3">Category</th>
                      <th className="px-4 py-3">Severity</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.defects.slice(0, 80).map((d) => (
                      <tr key={d.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-mono font-semibold">{d.externalReportId}</td>
                        <td className="px-4 py-3">
                          <span className={`rounded px-2 py-0.5 text-[10px] font-semibold ${d.isSynthetic ? "bg-amber-100 text-amber-800" : "bg-sky-100 text-sky-800"}`}>
                            {d.sourceSystem}
                          </span>
                        </td>
                        <td className="px-4 py-3">{d.reportDate.slice(0, 10)}</td>
                        <td className="px-4 py-3">{d.aircraftMake} {d.aircraftModel}</td>
                        <td className="px-4 py-3">{d.componentCategory}</td>
                        <td className="px-4 py-3">{d.defectCategory}</td>
                        <td className="px-4 py-3"><StatusBadge status={d.severity} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          </>
        )}
      </div>

      <Modal open={importOpen} onClose={() => setImportOpen(false)} title="Import FAA SDR CSV">
        <form onSubmit={handleImport} className="space-y-3 text-sm">
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              Official FAA SDR files can be downloaded from{" "}
              <a
                href="https://www.faa.gov/av-info/download_SDR"
                target="_blank"
                rel="noreferrer"
                className="underline font-semibold"
              >
                faa.gov/av-info/download_SDR
              </a>
              . Rows missing a valid CONTROL_NUMBER, date, or narrative are rejected.
            </span>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Upload CSV File</label>
            <input type="file" accept=".csv,text/csv" onChange={handleFileSelect} className="text-xs" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Or Paste CSV Content</label>
            <textarea
              rows={6}
              required
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder="CONTROL_NUMBER,DIFFICULTY_DATE,AIRCRAFT_MAKE,AIRCRAFT_MODEL,PART_NAME,NATURE_OF_CONDITION,NARRATIVE"
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setImportOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={importing}>
              {importing ? "Validating & Importing..." : "Import CSV"}
            </Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}

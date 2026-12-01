"use client";

import React, { useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  LoadingSkeleton,
  StatusBadge,
} from "@/components/ui/primitives";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

interface AnalyticsPayload {
  kpis: {
    avgCompletionHours: number;
    maintenanceCostPerAircraft: number;
    onTimeCompletionPct: number;
    inventoryTurnover: number;
    stockoutFrequencyPct: number;
    lowStockPct: number;
    procurementExpenditure: number;
    avgSupplierDeliveryDays: number;
    maintenanceBacklog: number;
    defectFrequencyPerAircraft: number;
  };
  demandForecasts: Array<{
    partId: string;
    partNumber: string;
    partName: string;
    category: string;
    currentStock: number;
    historicalDemand: number[];
    forecastDemand: number;
    suggestedReorderQty: number;
    stockoutRisk: "LOW" | "MEDIUM" | "HIGH";
  }>;
  forecastMethodology: {
    method: string;
    formula: string;
    note: string;
  };
  costByModel: { model: string; totalCost: number }[];
}

export default function AnalyticsPage() {
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/analytics")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setData(d);
        setLoading(false);
      });
  }, []);

  const kpiItems = data
    ? [
        { label: "Avg WO Completion Time", value: `${data.kpis.avgCompletionHours} hrs` },
        { label: "Maint. Cost / Aircraft", value: `$${data.kpis.maintenanceCostPerAircraft.toLocaleString()}` },
        { label: "On-Time Completion", value: `${data.kpis.onTimeCompletionPct}%` },
        { label: "Inventory Turnover", value: `${data.kpis.inventoryTurnover}x` },
        { label: "Stockout Frequency", value: `${data.kpis.stockoutFrequencyPct}%` },
        { label: "Low-Stock Rate", value: `${data.kpis.lowStockPct}%` },
        { label: "Procurement Spend", value: `$${data.kpis.procurementExpenditure.toLocaleString()}` },
        { label: "Avg Supplier Delivery", value: `${data.kpis.avgSupplierDeliveryDays} days` },
        { label: "Maintenance Backlog", value: `${data.kpis.maintenanceBacklog} tasks` },
        { label: "Defect Freq. / Aircraft", value: `${data.kpis.defectFrequencyPerAircraft}` },
      ]
    : [];

  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Analytics & Business Intelligence</h1>
          <p className="text-xs text-slate-500">
            10 core MRO operational KPIs and transparent moving-average spare-parts demand forecasting.
          </p>
        </div>

        {loading || !data ? (
          <LoadingSkeleton rows={8} />
        ) : (
          <>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
              {kpiItems.map((k) => (
                <Card key={k.label}>
                  <CardContent className="p-4">
                    <p className="text-[11px] font-medium text-slate-500">{k.label}</p>
                    <p className="mt-1 text-xl font-bold text-[#0B2545]">{k.value}</p>
                  </CardContent>
                </Card>
              ))}
            </div>

            <Card>
              <CardHeader>
                <CardTitle>Maintenance Cost by Aircraft Model ($)</CardTitle>
              </CardHeader>
              <CardContent className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.costByModel}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="model" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(v) => `$${Number(v).toLocaleString()}`} />
                    <Bar dataKey="totalCost" name="Total Cost" fill="#0284C7" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700">
              <p className="font-semibold text-slate-900">
                Forecasting Methodology: {data.forecastMethodology.method}
              </p>
              <p className="mt-1 font-mono text-[11px] text-sky-800">{data.forecastMethodology.formula}</p>
              <p className="mt-1 text-slate-600">{data.forecastMethodology.note}</p>
            </div>

            <Card>
              <CardHeader>
                <CardTitle>Spare-Parts Demand Forecast & Stockout Risk (Top 15 Priority SKUs)</CardTitle>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3">Part #</th>
                      <th className="px-4 py-3">Part Name</th>
                      <th className="px-4 py-3">6-Mo Demand History</th>
                      <th className="px-4 py-3">Forecast Demand</th>
                      <th className="px-4 py-3">Current Stock</th>
                      <th className="px-4 py-3">Suggested Reorder</th>
                      <th className="px-4 py-3">Stockout Risk</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.demandForecasts.map((f) => (
                      <tr key={f.partId} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-mono font-semibold">{f.partNumber}</td>
                        <td className="px-4 py-3">{f.partName}</td>
                        <td className="px-4 py-3 font-mono text-slate-500">[{f.historicalDemand.join(", ")}]</td>
                        <td className="px-4 py-3 font-mono font-semibold">{f.forecastDemand}</td>
                        <td className="px-4 py-3 font-mono">{f.currentStock}</td>
                        <td className="px-4 py-3 font-mono font-semibold text-sky-700">{f.suggestedReorderQty}</td>
                        <td className="px-4 py-3">
                          <StatusBadge
                            status={
                              f.stockoutRisk === "HIGH"
                                ? "CRITICAL"
                                : f.stockoutRisk === "MEDIUM"
                                  ? "MEDIUM"
                                  : "OPERATIONAL"
                            }
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </AppShell>
  );
}

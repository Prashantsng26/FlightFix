"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  LoadingSkeleton,
  StatusBadge,
} from "@/components/ui/primitives";
import { ArrowLeft, Plane } from "lucide-react";

interface AircraftDetail {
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
  model: {
    manufacturer: string;
    modelName: string;
    category: string;
    engineType: string;
    engineManufacturer: string;
  };
  maintenanceRecords: Array<{
    id: string;
    maintenanceCode: string;
    maintenanceType: string;
    description: string;
    status: string;
    scheduledStartDate: string;
    scheduledEndDate: string;
    findings: string | null;
  }>;
  workOrders: Array<{
    id: string;
    workOrderNumber: string;
    title: string;
    status: string;
    priority: string;
    totalCost: string;
    assignedTechnician: { name: string } | null;
    parts: Array<{
      id: string;
      issuedQuantity: number;
      sparePart: { partNumber: string; partName: string };
    }>;
  }>;
  defectReports: Array<{
    id: string;
    externalReportId: string;
    defectCategory: string;
    description: string;
    severity: string;
    reportDate: string;
  }>;
}

export default function AircraftProfilePage() {
  const params = useParams<{ id: string }>();
  const [aircraft, setAircraft] = useState<AircraftDetail | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/aircraft/${params.id}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.aircraft) setAircraft(d.aircraft);
        setLoading(false);
      });
  }, [params.id]);

  return (
    <AppShell>
      {loading ? (
        <LoadingSkeleton rows={8} />
      ) : !aircraft ? (
        <p className="text-sm text-rose-600">Aircraft record not found.</p>
      ) : (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Link
                href="/aircraft"
                className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50"
              >
                <ArrowLeft className="h-4 w-4" />
              </Link>
              <div>
                <div className="flex items-center gap-2.5">
                  <Plane className="h-5 w-5 text-sky-600" />
                  <h1 className="text-2xl font-bold text-slate-900">
                    {aircraft.registrationNumber}
                  </h1>
                  <StatusBadge status={aircraft.operationalStatus} />
                </div>
                <p className="text-xs text-slate-500">
                  {aircraft.model.manufacturer} {aircraft.model.modelName} · SN {aircraft.serialNumber}
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-slate-500">Flight Hours (Simulated)</p>
                <p className="text-xl font-bold text-slate-900 mt-1">
                  {Number(aircraft.totalFlightHours).toLocaleString()} hrs
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-slate-500">Flight Cycles (Simulated)</p>
                <p className="text-xl font-bold text-slate-900 mt-1">
                  {aircraft.totalFlightCycles.toLocaleString()} cycles
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-slate-500">Engine Configuration</p>
                <p className="text-sm font-semibold text-slate-900 mt-1">
                  {aircraft.model.engineManufacturer} ({aircraft.model.engineType})
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-slate-500">Next Scheduled Check</p>
                <p className="text-sm font-semibold text-slate-900 mt-1">
                  {aircraft.nextScheduledMaintenance?.slice(0, 10) ?? "Not scheduled"}
                </p>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Maintenance Timeline ({aircraft.maintenanceRecords.length})</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 max-h-96 overflow-y-auto">
                {aircraft.maintenanceRecords.map((m) => (
                  <div key={m.id} className="rounded-lg border border-slate-100 bg-slate-50 p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-900">
                        {m.maintenanceCode} · {m.maintenanceType.replace(/_/g, " ")}
                      </span>
                      <StatusBadge status={m.status} />
                    </div>
                    <p className="mt-1 text-slate-600">{m.description}</p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      {m.scheduledStartDate.slice(0, 10)} → {m.scheduledEndDate.slice(0, 10)}
                    </p>
                    {m.findings && (
                      <p className="mt-1.5 rounded bg-white p-2 text-slate-700 border border-slate-200">
                        Findings: {m.findings}
                      </p>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Associated Work Orders & Spare-Parts Usage ({aircraft.workOrders.length})</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 max-h-96 overflow-y-auto">
                {aircraft.workOrders.map((w) => (
                  <div key={w.id} className="rounded-lg border border-slate-100 bg-slate-50 p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-900">{w.workOrderNumber}</span>
                      <StatusBadge status={w.status} />
                    </div>
                    <p className="mt-1 text-slate-700">{w.title}</p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Tech: {w.assignedTechnician?.name ?? "Unassigned"} · Cost: ${Number(w.totalCost).toLocaleString()}
                    </p>
                    {w.parts.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {w.parts.map((p) => (
                          <span key={p.id} className="rounded bg-sky-50 border border-sky-200 px-2 py-0.5 text-[10px] text-sky-800">
                            {p.sparePart.partNumber} x{p.issuedQuantity}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </AppShell>
  );
}

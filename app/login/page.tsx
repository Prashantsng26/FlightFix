"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Lock, Mail, Plane, ShieldCheck } from "lucide-react";
import { Button, useToast } from "@/components/ui/primitives";

const DEMO_ACCOUNTS = [
  { role: "System Admin", email: "admin@flightfix.local" },
  { role: "MRO Manager", email: "manager@flightfix.local" },
  { role: "Maintenance Supervisor", email: "supervisor@flightfix.local" },
  { role: "Maintenance Technician", email: "tech@flightfix.local" },
  { role: "Inventory Manager", email: "inventory@flightfix.local" },
  { role: "Procurement Officer", email: "procurement@flightfix.local" },
];

export default function LoginPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [email, setEmail] = useState("manager@flightfix.local");
  const [password, setPassword] = useState("FlightFix@2026");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast({ title: "Sign-in failed", description: data.error, variant: "error" });
        setLoading(false);
        return;
      }
      toast({
        title: "Signed in to FlightFix",
        description: `Welcome back, ${data.user.name} (${data.user.roleDisplayName})`,
        variant: "success",
      });
      router.push("/dashboard");
      router.refresh();
    } catch {
      toast({ title: "Network error", description: "Unable to reach server", variant: "error" });
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#061428]">
      {/* Left Aviation Hero */}
      <div className="lg:w-1/2 p-8 lg:p-16 flex flex-col justify-between text-white bg-gradient-to-br from-[#061428] via-[#0B2545] to-[#133866]">
        <div>
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-500 shadow-lg">
              <Plane className="h-6 w-6 text-white" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">FlightFix</h1>
              <p className="text-xs uppercase tracking-widest text-sky-300">
                Aircraft MRO Management System
              </p>
            </div>
          </div>

          <div className="mt-14 max-w-lg">
            <h2 className="text-3xl lg:text-4xl font-bold leading-tight">
              Centralized Aviation Maintenance, Inventory & Safety Analytics
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-slate-300">
              Coordinate fleet maintenance schedules, work orders, serialized spare-parts
              inventory, supplier procurement, and FAA Service Difficulty Report analytics
              from a single role-based enterprise platform.
            </p>
          </div>
        </div>

        <div className="mt-10 rounded-xl border border-white/10 bg-white/5 p-4 text-xs text-slate-300">
          <div className="flex items-center gap-2 font-semibold text-sky-300 mb-1">
            <ShieldCheck className="h-4 w-4" />
            Academic Engineering Demonstration Notice
          </div>
          <p>
            This system models aviation MRO workflows for academic evaluation. It is not an
            airworthiness certification authority and does not issue legal maintenance releases.
          </p>
        </div>
      </div>

      {/* Right Login Card */}
      <div className="lg:w-1/2 flex items-center justify-center p-6 lg:p-12 bg-slate-50">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-xl">
          <h2 className="text-xl font-bold text-slate-900">Sign in to FlightFix</h2>
          <p className="mt-1 text-xs text-slate-500">
            Enter your credentials or select a demonstration role below.
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Email Address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-sky-500 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-sky-500 focus:outline-none"
                />
              </div>
            </div>

            <Button type="submit" disabled={loading} className="w-full py-2.5">
              {loading ? "Signing in..." : "Sign In"}
            </Button>
          </form>

          <div className="mt-6 border-t border-slate-100 pt-5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-2.5">
              Quick-Fill Demo Accounts (Password: FlightFix@2026)
            </p>
            <div className="grid grid-cols-2 gap-2">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => {
                    setEmail(acc.email);
                    setPassword("FlightFix@2026");
                  }}
                  className={`rounded-lg border px-2.5 py-2 text-left text-xs transition-colors cursor-pointer ${
                    email === acc.email
                      ? "border-sky-500 bg-sky-50 text-sky-900"
                      : "border-slate-200 hover:bg-slate-50 text-slate-700"
                  }`}
                >
                  <p className="font-semibold truncate">{acc.role}</p>
                  <p className="text-[10px] text-slate-500 truncate">{acc.email}</p>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import AppHeader from "@/app/components/AppHeader";

type Sauda = { qty: string; lifted_qty: string; expiry_date: string | null; status: string };

const todayIST = () => new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
const daysLeft = (exp: string | null) =>
  exp ? Math.round((Date.parse(exp.slice(0, 10)) - Date.parse(todayIST())) / 86400000) : 999;

export default function SalesHome() {
  const [list, setList] = useState<Sauda[] | null>(null);

  useEffect(() => {
    fetch("/api/sales-sauda").then((r) => r.json()).then((j) => setList(Array.isArray(j) ? j : []));
  }, []);

  const open = (list ?? []).filter((s) => s.status === "booked" && Number(s.qty) - Number(s.lifted_qty || 0) > 0);
  const expiring = open.filter((s) => daysLeft(s.expiry_date) >= 0 && daysLeft(s.expiry_date) <= 7).length;
  const expired = open.filter((s) => daysLeft(s.expiry_date) < 0).length;
  const n = (v: number) => (list === null ? "…" : String(v));

  const tile = "block bg-white border border-slate-200 rounded-2xl p-5 active:bg-slate-50";
  return (
    <div className="min-h-screen bg-slate-100">
      <AppHeader subtitle="Sales" />
      <main className="max-w-md mx-auto p-4 space-y-3">
        <a href="/sales/new" className="block bg-[#0f2942] text-white rounded-2xl p-5">
          <div className="text-lg font-semibold">+ New sauda</div>
          <div className="text-sm text-slate-300">Book a sauda for a party</div>
        </a>
        <a href="/sales/dispatch" className={tile}>
          <div className="text-lg font-semibold text-slate-900">Confirm dispatch</div>
          <div className="text-sm text-slate-500">Choose which saudas go on a truck</div>
        </a>
        <a href="/sales/list" className={tile}>
          <div className="flex justify-between items-center">
            <div>
              <div className="text-lg font-semibold text-slate-900">My saudas</div>
              <div className="text-sm text-slate-500">Open bookings by party and product</div>
            </div>
            <div className="text-2xl font-semibold text-slate-900">{n(open.length)}</div>
          </div>
        </a>
        <div className="grid grid-cols-2 gap-3">
          <a href="/sales/list?view=expiring" className={tile}>
            <div className="text-sm text-slate-500">Expiring in 7 days</div>
            <div className="text-2xl font-semibold text-slate-900">{n(expiring)}</div>
          </a>
          <a href="/sales/list?view=expired" className={tile}>
            <div className="text-sm text-slate-500">Expired</div>
            <div className={`text-2xl font-semibold ${expired > 0 ? "text-red-600" : "text-slate-900"}`}>{n(expired)}</div>
          </a>
        </div>
        <a href="/sales/list?view=all" className="block text-center text-sm text-slate-500 pt-1">All saudas, including closed and cancelled</a>
      </main>
    </div>
  );
}

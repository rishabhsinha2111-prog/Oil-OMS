"use client";

import { useEffect, useState } from "react";
import AppHeader from "@/app/components/AppHeader";

type Row = { id: number; name: string; category: string; by: Record<string, number>; transit: number; ddTransit: number; total: number };
type Data = { date: string; stock_date: string | null; warehouses: string[]; rows: Row[] };
const nf = new Intl.NumberFormat("en-IN");
const dmy = (d: string) => d.split("-").reverse().join("-");
const todayIST = () => new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);

const Cell = ({ v }: { v: number }) => (
  <td className={`px-2 py-1 text-right tabular-nums ${v < 0 ? "text-red-600 font-semibold" : v === 0 ? "text-slate-300" : ""}`}>{v === 0 ? "–" : nf.format(v)}</td>
);

export default function WarehouseStockPage() {
  const [date, setDate] = useState(todayIST());
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [zero, setZero] = useState(false);

  useEffect(() => {
    setError("");
    fetch(`/api/warehouse-stock?date=${date}`).then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error); setData(j); }).catch((e) => setError(e.message));
  }, [date]);

  const rows = (data?.rows ?? []).filter((r) => zero || r.total !== 0);
  const tot = (f: (r: Row) => number) => rows.reduce((a, r) => a + f(r), 0);

  return (
    <div className="min-h-screen bg-slate-100">
      <AppHeader subtitle="Warehouse-wise stock" />
      <main className="max-w-5xl mx-auto p-4 space-y-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-wrap items-end gap-3">
          <a href="/dashboard" className="text-sm text-slate-500 self-center">‹ Dashboard</a>
          <label className="text-xs text-slate-500">As on
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="block mt-1 border border-slate-300 rounded-md px-2 py-1.5 text-sm bg-white text-slate-900" />
          </label>
          <label className="text-sm text-slate-700 flex items-center gap-2 pb-1.5"><input type="checkbox" checked={zero} onChange={(e) => setZero(e.target.checked)} /> Show zero rows</label>
          <div className="flex-1" />
          <a href="/stock-upload" className="bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm font-medium text-slate-700">Upload stock</a>
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <div className="px-4 pt-3 text-xs text-slate-500">
            {data?.stock_date ? `Stock sheet of ${dmy(data.stock_date)}, plus indents placed after it. Jejuri, Mumbai and Nagpur indents add to stock; DD indents sit in transit until the invoice number is entered.` : "No stock sheet uploaded yet."}
          </div>
          <table className="w-full text-[13px] border-collapse min-w-[640px] mt-2">
            <thead>
              <tr className="bg-slate-100 text-slate-700">
                <th className="border border-slate-300 px-2 py-1 text-left">Product</th>
                {(data?.warehouses ?? []).map((w) => <th key={w} className="border border-slate-300 px-2 py-1">{w}</th>)}
                <th className="border border-slate-300 px-2 py-1">Transit</th>
                <th className="border border-slate-300 px-2 py-1">DD in transit</th>
                <th className="border border-slate-300 px-2 py-1">Total</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="border border-slate-200 px-2 py-1 font-medium whitespace-nowrap">{r.name}</td>
                  {(data?.warehouses ?? []).map((w) => <Cell key={w} v={r.by[w] ?? 0} />)}
                  <Cell v={r.transit} /><Cell v={r.ddTransit} />
                  <td className="border border-slate-200 px-2 py-1 text-right font-semibold tabular-nums">{nf.format(r.total)}</td>
                </tr>
              ))}
              {data && (
                <tr className="bg-slate-100 font-semibold">
                  <td className="border border-slate-300 px-2 py-1">Grand Total</td>
                  {data.warehouses.map((w) => <td key={w} className="border border-slate-300 px-2 py-1 text-right tabular-nums">{nf.format(tot((r) => r.by[w] ?? 0))}</td>)}
                  <td className="border border-slate-300 px-2 py-1 text-right tabular-nums">{nf.format(tot((r) => r.transit))}</td>
                  <td className="border border-slate-300 px-2 py-1 text-right tabular-nums">{nf.format(tot((r) => r.ddTransit))}</td>
                  <td className="border border-slate-300 px-2 py-1 text-right tabular-nums">{nf.format(tot((r) => r.total))}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </main>
    </div>
  );
}

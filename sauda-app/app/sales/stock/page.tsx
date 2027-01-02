"use client";

import { useEffect, useState } from "react";
import SalesShell from "@/app/components/SalesShell";

type Row = { id: number; name: string; short_name?: string | null; category: string; by: Record<string, number>; transit: number; ddTransit: number; total: number };
type Rates = Record<number, Record<string, { rate: number }>>;
const nf = new Intl.NumberFormat("en-IN");
const dmy = (d: string) => d.split("-").reverse().join("-");

export default function SalesStock() {
  const [rows, setRows] = useState<Row[]>([]);
  const [rates, setRates] = useState<Rates>({});
  const [sd, setSd] = useState<string | null>(null);
  const [q, setQ] = useState("");

  useEffect(() => {
    fetch("/api/warehouse-stock").then((r) => r.json()).then((j) => { setRows(j.rows ?? []); setSd(j.stock_date ?? null); });
    fetch("/api/pricelist").then((r) => r.json()).then((j) => { const m: Rates = {}; for (const r of j.rows ?? []) m[r.id] = r.rates; setRates(m); });
  }, []);

  const shown = rows.filter((r) => r.total !== 0 && (!q.trim() || r.name.toLowerCase().includes(q.trim().toLowerCase())));
  let last = "";
  return (
    <SalesShell active="stock" note="Warehouse-wise stock and today&apos;s price list, for information only. You cannot edit these.">
      <input className="w-full border border-slate-300 rounded-lg px-3 py-2.5 text-sm bg-white text-slate-900" placeholder="Search product…" value={q} onChange={(e) => setQ(e.target.value)} />
      <p className="text-xs text-slate-500">{sd ? `Stock as on ${dmy(sd)}, with later indents. DD indents show as in transit.` : "No stock uploaded yet."}</p>
      {shown.map((r) => {
        const head = r.category !== last; last = r.category;
        const pr = rates[r.id] ?? {};
        return (
          <div key={r.id}>
            {head && <div className="text-xs font-semibold tracking-wide text-slate-500 mt-2 mb-1">{r.category}</div>}
            <div className="bg-white border border-slate-200 rounded-xl p-3">
              <div className="flex justify-between gap-2">
                <div className="font-semibold text-sm text-slate-900">{r.short_name || r.name}</div>
                <div className="text-sm font-semibold text-green-700 shrink-0">{nf.format(r.total)}</div>
              </div>
              <div className="mt-2 grid grid-cols-4 gap-2 text-xs">
                {["Jejuri", "Mumbai", "Nagpur"].map((w) => (
                  <div key={w}><div className="text-slate-500">{w}</div><div className="font-semibold">{nf.format(r.by[w] ?? 0)}</div>{pr[w] && <div className="text-slate-500">₹{pr[w].rate.toLocaleString("en-IN")}</div>}</div>
                ))}
                <div><div className="text-slate-500">DD / transit</div><div className="font-semibold">{nf.format(r.ddTransit + r.transit)}</div>{pr["DD"] && <div className="text-slate-500">₹{pr["DD"].rate.toLocaleString("en-IN")}</div>}</div>
              </div>
            </div>
          </div>
        );
      })}
      {shown.length === 0 && <p className="text-sm text-slate-500 text-center py-6">No stock to show.</p>}
    </SalesShell>
  );
}

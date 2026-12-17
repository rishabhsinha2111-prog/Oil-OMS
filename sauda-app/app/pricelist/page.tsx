"use client";

import { useEffect, useState } from "react";
import AppHeader from "@/app/components/AppHeader";

type Row = { id: number; name: string; category: string; rates: Record<string, { rate: number; price_date: string }> };
const WH = ["DD", "Jejuri", "Nagpur", "Mumbai"];
const todayIST = () => new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
const dmy = (d: string) => d.split("-").reverse().join("-");

export default function PriceListPage() {
  const [date, setDate] = useState(todayIST());
  const [rows, setRows] = useState<Row[]>([]);
  const [vals, setVals] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState<File | null>(null);

  function load() {
    fetch(`/api/pricelist?date=${date}`).then((r) => r.json()).then((j) => {
      const rs: Row[] = j.rows ?? [];
      setRows(rs);
      const v: Record<string, string> = {};
      for (const r of rs) for (const w of WH) { const x = r.rates[w]; if (x) v[`${r.id}|${w}`] = String(x.rate); }
      setVals(v);
    });
  }
  useEffect(load, [date]);

  async function save() {
    setBusy(true); setMsg("");
    const rates = rows.flatMap((r) => WH.map((w) => {
      const t = (vals[`${r.id}|${w}`] ?? "").trim();
      return { report_product_id: r.id, warehouse: w, rate: t === "" ? null : Number(t) };
    }));
    const res = await fetch("/api/pricelist", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ date, rates }) });
    const j = await res.json(); setBusy(false);
    setMsg(res.ok ? `Price list saved for ${dmy(date)}` : j.error); load();
  }

  async function upload() {
    if (!file) { setMsg("Choose the Excel file first"); return; }
    setBusy(true); setMsg("");
    const fd = new FormData(); fd.append("file", file); fd.append("price_date", date);
    const res = await fetch("/api/pricelist/upload", { method: "POST", body: fd });
    const j = await res.json(); setBusy(false);
    setMsg(res.ok ? `${j.rates_loaded} rates loaded for ${dmy(j.price_date)}.${j.unmatched.length ? ` Not on the product list: ${j.unmatched.join(", ")}.` : ""}${j.ignored_columns.length ? ` Ignored columns: ${j.ignored_columns.join(", ")}.` : ""}` : j.error);
    load();
  }

  let lastCat = "";
  return (
    <div className="min-h-screen bg-slate-100">
      <AppHeader subtitle="Price list" />
      <main className="max-w-4xl mx-auto p-4 space-y-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-3">
          <div className="flex flex-wrap items-end gap-3">
            <a href="/dashboard" className="text-sm text-slate-500 self-center">‹ Dashboard</a>
            <label className="text-xs text-slate-500">Price list for
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="block mt-1 border border-slate-300 rounded-md px-2 py-1.5 text-sm bg-white text-slate-900" />
            </label>
            <div className="flex-1" />
            <button onClick={save} disabled={busy} className="bg-[#0f2942] text-white rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50">Save price list</button>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-slate-600">Or upload Excel (Product, then DD, Jejuri, Mumbai, Nagpur columns):</span>
            <input type="file" accept=".xlsx,.xls" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="text-sm" />
            <button onClick={upload} disabled={busy} className="bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-sm font-medium text-slate-700 disabled:opacity-50">Upload</button>
          </div>
          <p className="text-xs text-slate-500">Rates shown in grey italics carry forward from an earlier day. Type a new rate to change the day&apos;s rate, or clear a box to remove it.</p>
          {msg && <p className="text-sm text-emerald-700">{msg}</p>}
        </div>
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-sm min-w-[560px]">
            <thead><tr className="bg-slate-100 text-slate-700"><th className="text-left px-2 py-1.5">Product</th>{WH.map((w) => <th key={w} className="px-2 py-1.5 w-24">{w}</th>)}</tr></thead>
            <tbody>
              {rows.map((r) => {
                const head = r.category !== lastCat; lastCat = r.category;
                return (
                  <>
                    {head && <tr key={"c" + r.category}><td colSpan={5} className="bg-slate-50 px-2 py-1 font-semibold text-slate-700">{r.category}</td></tr>}
                    <tr key={r.id} className="border-t border-slate-100">
                      <td className="px-2 py-1 whitespace-nowrap">{r.name}</td>
                      {WH.map((w) => {
                        const carried = r.rates[w] && r.rates[w].price_date !== date;
                        return (
                          <td key={w} className="px-1 py-1">
                            <input type="number" value={vals[`${r.id}|${w}`] ?? ""} onChange={(e) => setVals({ ...vals, [`${r.id}|${w}`]: e.target.value })}
                              className={`w-full border border-slate-300 rounded px-1.5 py-1 text-right tabular-nums bg-white ${carried ? "text-slate-400 italic" : "text-slate-900"}`} />
                          </td>
                        );
                      })}
                    </tr>
                  </>
                );
              })}
            </tbody>
          </table>
        </div>
      </main>
    </div>
  );
}

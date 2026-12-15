"use client";

import { useState } from "react";
import AppHeader from "@/app/components/AppHeader";

type Result = {
  stock_date: string; locations: string[]; lines_loaded: number; total_qty: number;
  unmatched: { name: string; qty: number }[];
};

const todayIST = () => new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);

export default function StockUploadPage() {
  const [date, setDate] = useState(todayIST());
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);

  async function submit() {
    if (!file) { setError("Choose the stock Excel file first."); return; }
    setBusy(true); setError(""); setResult(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("stock_date", date);
      const r = await fetch("/api/stock-upload", { method: "POST", body: fd });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Upload failed");
      setResult(j);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-100">
      <AppHeader subtitle="Stock upload" />
      <main className="max-w-xl mx-auto p-4 space-y-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div>
            <h1 className="text-lg font-semibold text-slate-900">Upload stock</h1>
            <p className="text-sm text-slate-500">Your daily stock sheet: a Product column, one column per location (Jejuri, Mumbai, Nagpur), a Transit column, then Total. Uploading again for the same date replaces that date.</p>
          </div>
          <label className="block text-sm text-slate-700">
            Stock as on
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)}
              className="block mt-1 border border-slate-300 rounded-md px-2 py-1.5 text-sm bg-white text-slate-900" />
          </label>
          <label className="block text-sm text-slate-700">
            Excel file
            <input type="file" accept=".xlsx,.xls" onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="block mt-1 w-full text-sm text-slate-900" />
          </label>
          <button onClick={submit} disabled={busy}
            className="bg-[#0f2942] text-white rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-50">
            {busy ? "Uploading…" : "Upload stock"}
          </button>
          {error && <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg p-3">{error}</div>}
        </div>

        {result && (
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2 text-sm">
            <div className="font-semibold text-slate-900">Stock loaded for {result.stock_date.split("-").reverse().join("-")}</div>
            <div className="text-slate-700">{result.lines_loaded} product lines across {result.locations.join(", ")}. Total {result.total_qty.toLocaleString("en-IN")}.</div>
            {result.unmatched.length > 0 && (
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-amber-900">
                <div className="font-medium">These names are not on the product list and were skipped:</div>
                <ul className="list-disc ml-5 mt-1">
                  {result.unmatched.map((u) => <li key={u.name}>{u.name} ({u.qty})</li>)}
                </ul>
              </div>
            )}
            <a href="/dashboard" className="inline-block text-[#0f2942] underline underline-offset-2">Open the dashboard</a>
          </div>
        )}
      </main>
    </div>
  );
}

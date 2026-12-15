"use client";

import { useEffect, useMemo, useState } from "react";
import AppHeader from "@/app/components/AppHeader";
import SearchSelect from "@/app/components/SearchSelect";

type Row = { id: number; qty: string; rate: string; booking_date: string; created_by: string; rsm: string; party_name: string; item_name: string };
const nf = new Intl.NumberFormat("en-IN");
const dmy = (d: string) => d.slice(0, 10).split("-").reverse().join("-");

export default function ApprovalsPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [rsm, setRsm] = useState("");
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  function load() {
    fetch("/api/approvals").then((r) => r.json()).then((j) => { setRows(Array.isArray(j) ? j : []); setPicked(new Set()); setLoaded(true); });
  }
  useEffect(load, []);

  const rsms = Array.from(new Set(rows.map((r) => r.rsm))).sort();
  const shown = rows.filter((r) => !rsm || r.rsm === rsm);
  const grouped = useMemo(() => {
    const m = new Map<string, Map<string, Row[]>>();
    for (const r of shown) {
      if (!m.has(r.rsm)) m.set(r.rsm, new Map());
      const pm = m.get(r.rsm)!;
      if (!pm.has(r.party_name)) pm.set(r.party_name, []);
      pm.get(r.party_name)!.push(r);
    }
    return Array.from(m.entries());
  }, [shown]);

  const toggle = (ids: number[], on: boolean) => {
    const n = new Set(picked);
    ids.forEach((i) => (on ? n.add(i) : n.delete(i)));
    setPicked(n);
  };

  async function act(action: "approve" | "reject", ids: number[]) {
    if (ids.length === 0) return;
    let reason = "";
    if (action === "reject") {
      reason = prompt("Reason for rejecting?") || "";
      if (!reason.trim()) return;
    }
    setBusy(true); setMsg("");
    const r = await fetch("/api/approvals", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids, action, reason }) });
    const j = await r.json();
    setBusy(false);
    setMsg(r.ok ? `${j.changed} sauda${j.changed === 1 ? "" : "s"} ${action === "approve" ? "approved" : "rejected"}` : j.error);
    load();
  }

  const shownIds = shown.map((r) => r.id);
  return (
    <div className="min-h-screen bg-slate-100">
      <AppHeader subtitle="Sauda approvals" />
      <main className="max-w-3xl mx-auto p-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <a href="/dashboard" className="text-sm text-slate-500">‹ Dashboard</a>
            <h1 className="text-lg font-semibold text-slate-900">Sauda approvals</h1>
            <p className="text-sm text-slate-500">New saudas from the sales team. Only approved saudas count in the dashboard and reach the sales team&apos;s pending list.</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 items-center bg-white border border-slate-200 rounded-xl p-3">
          <div className="w-56"><SearchSelect value={rsm} onChange={setRsm} allLabel="All RSMs" placeholder="All RSMs" options={rsms.map((r) => ({ value: r, label: r }))} /></div>
          <div className="flex-1" />
          <button disabled={busy || picked.size === 0} onClick={() => act("approve", Array.from(picked))} className="bg-emerald-700 text-white rounded-lg px-3 py-2 text-sm font-medium disabled:opacity-40">Approve selected ({picked.size})</button>
          <button disabled={busy || shownIds.length === 0} onClick={() => confirm(`Approve all ${shownIds.length} shown?`) && act("approve", shownIds)} className="bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 disabled:opacity-40">Approve all shown ({shownIds.length})</button>
        </div>
        {msg && <p className="text-sm text-emerald-700">{msg}</p>}
        {loaded && grouped.length === 0 && <p className="text-sm text-slate-500 text-center py-8">Nothing waiting for approval.</p>}

        {grouped.map(([r, parties]) => (
          <div key={r} className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-2 bg-slate-50 font-semibold text-slate-900 text-sm">RSM: {r}</div>
            {Array.from(parties.entries()).map(([party, items]) => (
              <div key={party} className="px-4 py-3 border-t border-slate-100">
                <div className="text-sm font-medium text-slate-900">{party}</div>
                {items.map((s) => (
                  <label key={s.id} className="flex items-center gap-3 text-sm py-1.5">
                    <input type="checkbox" checked={picked.has(s.id)} onChange={(e) => toggle([s.id], e.target.checked)} />
                    <span className="flex-1 min-w-0">
                      <span className="text-slate-800">{s.item_name}</span>
                      <span className="block text-xs text-slate-500">{dmy(s.booking_date)} · {nf.format(Number(s.qty))} @ ₹{Number(s.rate).toLocaleString("en-IN")} · by {s.created_by}</span>
                    </span>
                    <button type="button" onClick={() => act("reject", [s.id])} className="text-xs text-red-600">Reject</button>
                  </label>
                ))}
              </div>
            ))}
          </div>
        ))}
      </main>
    </div>
  );
}

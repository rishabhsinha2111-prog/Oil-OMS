"use client";

import { useEffect, useMemo, useState } from "react";
import AppShell from "@/app/components/AppShell";
import SearchSelect from "@/app/components/SearchSelect";

type Row = {
  id: number; qty: string; rate: string; list_rate: string | null; booking_date: string; created_by: string; rsm: string; party_name: string; item_name: string;
  approval_status: string; approved_by: string | null; approved_on: string | null; reject_reason: string | null;
};
type Tab = "pending" | "approved" | "rejected" | "all";
const nf = new Intl.NumberFormat("en-IN");
const dmy = (d: string) => d.slice(0, 10).split("-").reverse().join("-");
const inr = (v: number) => "₹" + Math.round(v).toLocaleString("en-IN");
const diff = (r: Row) => (r.list_rate && Number(r.list_rate) !== Number(r.rate) ? Number(r.rate) - Number(r.list_rate) : 0);

export default function ApprovalsPage() {
  const [tab, setTab] = useState<Tab>("pending");
  const [rows, setRows] = useState<Row[]>([]);
  const [pendingRows, setPendingRows] = useState<Row[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [rsm, setRsm] = useState("");
  const [onlyRate, setOnlyRate] = useState(false);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  function load(t: Tab = tab) {
    fetch(`/api/approvals?status=${t}`).then((r) => r.json()).then((j) => { setRows(Array.isArray(j) ? j : []); setPicked(new Set()); setLoaded(true); });
    fetch(`/api/approvals?status=pending`).then((r) => r.json()).then((j) => setPendingRows(Array.isArray(j) ? j : []));
  }
  useEffect(() => { load(tab); /* eslint-disable-next-line */ }, [tab]);

  const rsms = Array.from(new Set(rows.map((r) => r.rsm))).sort();
  const shown = rows.filter((r) => (!rsm || r.rsm === rsm) && (!onlyRate || diff(r) !== 0));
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

  const toggle = (ids: number[], on: boolean) => { const n = new Set(picked); ids.forEach((i) => (on ? n.add(i) : n.delete(i))); setPicked(n); };

  async function act(action: "approve" | "reject", ids: number[]) {
    if (ids.length === 0) return;
    let reason = "";
    if (action === "reject") { reason = prompt("Reason for rejecting?") || ""; if (!reason.trim()) return; }
    setBusy(true); setMsg("");
    const r = await fetch("/api/approvals", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids, action, reason }) });
    const j = await r.json();
    setBusy(false);
    setMsg(r.ok ? `${j.changed} sauda${j.changed === 1 ? "" : "s"} ${action === "approve" ? "approved" : "rejected"}` : j.error);
    load();
  }

  const val = (rs: Row[]) => rs.reduce((a, r) => a + Number(r.qty) * Number(r.rate), 0);
  const rateChanges = pendingRows.filter((r) => diff(r) !== 0);
  const approvedToday = rows.filter((r) => r.approval_status === "approved" && r.approved_on && r.approved_on.slice(0, 10) === new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10)).length;
  const shownIds = shown.filter((r) => r.approval_status === "pending").map((r) => r.id);

  const tile = (label: string, v: string, sub: string, tone: string) => (
    <div className="bg-slate-100 rounded-xl p-3"><div className="text-xs text-slate-500">{label}</div><div className={`text-3xl font-bold ${tone}`}>{v}</div><div className="text-xs text-slate-500">{sub}</div></div>
  );
  const tabBtn = (k: Tab, label: string) => (
    <button key={k} onClick={() => setTab(k)} className={`rounded-lg border px-4 py-2 text-sm font-semibold ${tab === k ? "bg-white border-blue-900 text-blue-900 shadow-sm" : "bg-slate-100 border-slate-200 text-slate-600"}`}>{label}</button>
  );

  return (
    <AppShell wide note="Sales team saudas wait here. Only approved saudas count in the dashboard and reach the pending list. A rate different from the price list is flagged.">
      <a href="/dashboard" className="text-sm text-slate-500">‹ Dashboard</a>
      <div className="grid grid-cols-3 gap-2">
        {tile("Awaiting approval", String(pendingRows.length), `${inr(val(pendingRows))}`, "text-amber-600")}
        {tile("Rate changed vs list", String(rateChanges.length), "among awaiting", "text-red-600")}
        {tile("Approved today", tab === "approved" || tab === "all" ? String(approvedToday) : "–", "open the Approved tab", "text-green-700")}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {tabBtn("pending", `Awaiting (${pendingRows.length})`)}{tabBtn("approved", "Approved")}{tabBtn("rejected", "Rejected")}{tabBtn("all", "All")}
        <div className="flex-1" />
        <label className="text-xs text-slate-600 flex items-center gap-1"><input type="checkbox" checked={onlyRate} onChange={(e) => setOnlyRate(e.target.checked)} /> Rate changes only</label>
        <div className="w-48"><SearchSelect value={rsm} onChange={setRsm} allLabel="All RSMs" placeholder="All RSMs" options={rsms.map((r) => ({ value: r, label: r }))} /></div>
      </div>
      {tab === "pending" && (
        <div className="flex justify-end gap-2">
          <button disabled={busy || picked.size === 0} onClick={() => act("approve", Array.from(picked))} className="bg-green-800 text-white rounded-lg px-3 py-2 text-sm font-semibold disabled:opacity-40">Approve selected ({picked.size})</button>
          <button disabled={busy || shownIds.length === 0} onClick={() => confirm(`Approve all ${shownIds.length} shown?`) && act("approve", shownIds)} className="bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm font-semibold text-slate-700 disabled:opacity-40">Approve all shown ({shownIds.length})</button>
        </div>
      )}
      {msg && <p className="text-sm text-emerald-700">{msg}</p>}
      {loaded && grouped.length === 0 && <p className="text-sm text-slate-500 text-center py-8">Nothing here.</p>}

      {grouped.map(([r, parties]) => {
        const all = Array.from(parties.values()).flat();
        const isOpen = open[r] ?? tab === "pending";
        return (
          <div key={r} className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <button onClick={() => setOpen({ ...open, [r]: !isOpen })} className="w-full px-4 py-3 bg-slate-100 flex justify-between items-center text-left">
              <span className="font-semibold text-slate-900">{r} <span className="font-normal text-sm text-slate-500">· {all.length} sauda{all.length === 1 ? "" : "s"} · {inr(val(all))}{all.some((x) => diff(x) !== 0) ? " · rate change" : ""}</span></span>
              <span className="text-slate-500">{isOpen ? "▲" : "▼"}</span>
            </button>
            {isOpen && Array.from(parties.entries()).map(([party, items]) => (
              <div key={party} className="px-4 py-3 border-t border-slate-100">
                <div className="font-semibold text-slate-900">{party}</div>
                {items.map((s) => {
                  const d = diff(s);
                  return (
                    <div key={s.id} className="flex items-start gap-3 text-sm py-2 border-t border-slate-50 first:border-0">
                      {s.approval_status === "pending" && <input type="checkbox" className="mt-1" checked={picked.has(s.id)} onChange={(e) => toggle([s.id], e.target.checked)} />}
                      <div className="flex-1 min-w-0">
                        <div className="text-slate-800">{s.item_name}</div>
                        <div className="text-xs text-slate-500">{dmy(s.booking_date)} · {nf.format(Number(s.qty))} @ ₹{Number(s.rate).toLocaleString("en-IN")} · by {s.created_by}</div>
                        {d !== 0 && <div className={`text-xs font-semibold ${d < 0 ? "text-red-600" : "text-green-700"}`}>List ₹{Number(s.list_rate).toLocaleString("en-IN")} → booked ₹{Number(s.rate).toLocaleString("en-IN")} ({d > 0 ? "+" : ""}{d}/unit, {d > 0 ? "+" : ""}{inr(d * Number(s.qty))} total)</div>}
                        {s.approval_status === "rejected" && <div className="text-xs text-red-600">Rejected{s.reject_reason ? `: ${s.reject_reason}` : ""}</div>}
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-semibold">{inr(Number(s.qty) * Number(s.rate))}</div>
                        <span className={`text-[11px] font-semibold rounded-full px-2 py-0.5 ${s.approval_status === "approved" ? "bg-green-100 text-green-800" : s.approval_status === "rejected" ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-800"}`}>{s.approval_status === "pending" ? "Awaiting" : s.approval_status === "approved" ? "Approved" : "Rejected"}</span>
                        {s.approval_status === "pending" && <div><button onClick={() => act("reject", [s.id])} className="text-xs text-red-600 mt-1">Reject</button></div>}
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        );
      })}
    </AppShell>
  );
}

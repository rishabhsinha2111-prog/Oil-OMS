"use client";

import { useEffect, useMemo, useState } from "react";
import AppHeader from "@/app/components/AppHeader";
import SearchSelect from "@/app/components/SearchSelect";

type Line = { sales_sauda_id: number; qty: string; rate: string; item: string };
type Req = {
  id: number; status: string; rsm: string | null; requested_by: string; requested_at: string; party_name: string;
  warehouse: string | null; invoice_no: string | null; invoiced_at: string | null; reject_reason: string | null; notes: string | null; lines: Line[];
};
const nf = new Intl.NumberFormat("en-IN");
const dt = (d: string) => new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", timeZone: "Asia/Kolkata" });

export default function DispatchRequestsPage() {
  const [tab, setTab] = useState<"pending" | "approved" | "invoiced">("pending");
  const [rows, setRows] = useState<Req[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [rsm, setRsm] = useState("");
  const [inv, setInv] = useState<Record<number, string>>({});
  const [msg, setMsg] = useState("");
  const [loaded, setLoaded] = useState(false);

  function load() {
    fetch(`/api/dispatch-request?status=${tab}`).then((r) => r.json()).then((j) => { setRows(Array.isArray(j) ? j : []); setLoaded(true); });
    fetch(`/api/dispatch-request?status=all`).then((r) => r.json()).then((all: Req[]) => {
      if (!Array.isArray(all)) return;
      setCounts({ pending: all.filter((x) => x.status === "pending").length, approved: all.filter((x) => x.status === "approved").length });
    });
  }
  useEffect(load, [tab]);

  const rsms = Array.from(new Set(rows.map((r) => r.rsm || r.requested_by))).sort();
  const grouped = useMemo(() => {
    const m = new Map<string, Req[]>();
    for (const r of rows) {
      const k = r.rsm || r.requested_by;
      if (rsm && k !== rsm) continue;
      if (!m.has(k)) m.set(k, []);
      m.get(k)!.push(r);
    }
    return Array.from(m.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [rows, rsm]);

  async function post(url: string, body: any) {
    setMsg("");
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json();
    if (!r.ok) setMsg(j.error || "Something went wrong");
    load();
    return r.ok;
  }
  const reject = (id: number) => { const reason = prompt("Reason for rejecting?"); if (reason && reason.trim()) post(`/api/dispatch-request/${id}/decide`, { action: "reject", reason }); };

  const tabBtn = (k: typeof tab, label: string, n?: number) => (
    <button onClick={() => setTab(k)} className={`rounded-full border px-3 py-1.5 text-sm font-semibold ${tab === k ? "bg-[#0f2942] text-white border-[#0f2942]" : "bg-white text-slate-700 border-slate-300"}`}>
      {label}{n !== undefined ? ` ${n}` : ""}
    </button>
  );

  return (
    <div className="min-h-screen bg-slate-100">
      <AppHeader subtitle="Dispatch requests" />
      <main className="max-w-3xl mx-auto p-4 space-y-3">
        <div>
          <a href="/purchase" className="text-sm text-slate-500">‹ Back</a>
          <h1 className="text-lg font-semibold text-slate-900">Dispatch requests</h1>
          <p className="text-sm text-slate-500">Approve a request, then enter the invoice number once the invoice is generated. The invoice number then shows in the sales team&apos;s history.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {tabBtn("pending", "To approve", counts.pending ?? 0)}
          {tabBtn("approved", "Awaiting invoice", counts.approved ?? 0)}
          {tabBtn("invoiced", "Invoiced")}
          <div className="flex-1" />
          <div className="w-48"><SearchSelect value={rsm} onChange={setRsm} allLabel="All RSMs" placeholder="All RSMs" options={rsms.map((r) => ({ value: r, label: r }))} /></div>
        </div>
        {msg && <p className="text-sm text-red-600">{msg}</p>}
        {loaded && grouped.length === 0 && <p className="text-sm text-slate-500 text-center py-8">Nothing here.</p>}

        {grouped.map(([name, reqs]) => (
          <div key={name} className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-2 bg-slate-50 text-sm font-semibold text-slate-900 flex justify-between">
              <span>RSM: {name}</span>
              <span className="text-slate-500 font-normal">{nf.format(reqs.reduce((a, r) => a + r.lines.reduce((b, l) => b + Number(l.qty), 0), 0))} units</span>
            </div>
            {reqs.map((r) => (
              <div key={r.id} className="px-4 py-3 border-t border-slate-100 space-y-2">
                <div className="flex justify-between gap-2">
                  <div className="font-medium text-slate-900 text-sm">{r.party_name}{r.warehouse && <span className="ml-2 text-xs rounded-full bg-slate-100 border border-slate-300 px-2 py-0.5 text-slate-700">{r.warehouse}</span>}</div>
                  <div className="text-xs text-slate-500 shrink-0">#{r.id} · {dt(r.requested_at)} · by {r.requested_by}</div>
                </div>
                <div className="text-sm space-y-0.5">
                  {r.lines.map((l, i) => (
                    <div key={i} className="flex justify-between text-slate-700"><span>{l.item} <span className="text-xs text-slate-400">@ ₹{Number(l.rate).toLocaleString("en-IN")}</span></span><b className="tabular-nums">{nf.format(Number(l.qty))}</b></div>
                  ))}
                </div>
                {r.notes && <div className="text-xs text-slate-500">Note: {r.notes}</div>}

                {r.status === "pending" && (
                  <div className="grid grid-cols-2 gap-2">
                    <button onClick={() => post(`/api/dispatch-request/${r.id}/decide`, { action: "approve" })} className="bg-[#0f2942] text-white rounded-lg py-2 text-sm font-semibold">Approve</button>
                    <button onClick={() => reject(r.id)} className="bg-white border border-red-300 text-red-700 rounded-lg py-2 text-sm font-semibold">Reject</button>
                  </div>
                )}
                {r.status === "approved" && (
                  <div className="flex gap-2">
                    <input value={inv[r.id] ?? ""} onChange={(e) => setInv({ ...inv, [r.id]: e.target.value })} placeholder="Invoice no."
                      className="flex-1 border border-slate-300 rounded-lg px-2.5 py-2 text-sm bg-white text-slate-900" />
                    <button onClick={() => post(`/api/dispatch-request/${r.id}/invoice`, { invoice_no: inv[r.id] })} className="bg-emerald-700 text-white rounded-lg px-4 py-2 text-sm font-semibold">Save invoice</button>
                    <button onClick={() => reject(r.id)} className="text-xs text-red-600 px-1">Reject</button>
                  </div>
                )}
                {r.status === "invoiced" && <div className="text-sm text-emerald-700 font-medium">Invoice {r.invoice_no}{r.invoiced_at ? ` · ${dt(r.invoiced_at)}` : ""}</div>}
              </div>
            ))}
          </div>
        ))}
      </main>
    </div>
  );
}

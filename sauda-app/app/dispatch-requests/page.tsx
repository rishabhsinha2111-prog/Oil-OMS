"use client";

import { useEffect, useMemo, useState } from "react";
import AppShell from "@/app/components/AppShell";
import SearchSelect from "@/app/components/SearchSelect";
import { STATUS_LABEL, STATUS_TONE } from "@/lib/flow";

type Line = { sales_sauda_id: number; qty: string; rate: string; item: string };
type Req = {
  id: number; status: string; rsm: string | null; requested_by: string; requested_at: string; party_name: string; warehouse: string | null;
  invoice_no: string | null; vehicle_no: string | null; reject_reason: string | null; hold_reason: string | null; notes: string | null; lines: Line[];
};
type Tab = "pending" | "held" | "approved" | "dispatched" | "all";
const nf = new Intl.NumberFormat("en-IN");
const dt = (d: string) => new Date(d).toLocaleString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" });
const units = (r: Req) => r.lines.reduce((a, l) => a + Number(l.qty), 0);
const value = (r: Req) => r.lines.reduce((a, l) => a + Number(l.qty) * Number(l.rate), 0);
const inr = (v: number) => "₹" + Math.round(v).toLocaleString("en-IN");

export default function DispatchRequestsPage() {
  const [tab, setTab] = useState<Tab>("pending");
  const [rows, setRows] = useState<Req[]>([]);
  const [rsm, setRsm] = useState("");
  const [inv, setInv] = useState<Record<number, string>>({});
  const [veh, setVeh] = useState<Record<number, string>>({});
  const [open, setOpen] = useState<Record<number, boolean>>({});
  const [msg, setMsg] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [allowed, setAllowed] = useState<string[] | null>(null);
  const [meLoaded, setMeLoaded] = useState(false);

  function load() {
    fetch("/api/dispatch-request?status=all").then((r) => r.json()).then((j) => { setRows(Array.isArray(j) ? j : []); setLoaded(true); });
  }
  useEffect(() => {
    fetch("/api/me").then((r) => (r.ok ? r.json() : null)).then((m) => {
      const t: string[] | null = m && Array.isArray(m.dispatch_tabs) ? m.dispatch_tabs : null;
      setAllowed(t);
      const first = ["approvals", "held", "approved", "dispatched", "all"].find((k) => !t || t.includes("all") || t.includes(k));
      if (t && first) setTab((first === "approvals" ? "pending" : first) as Tab);
      setMeLoaded(true);
    }).catch(() => setMeLoaded(true));
    load();
  }, []);
  const can = (k: string) => !allowed || allowed.includes("all") || allowed.includes(k);

  const count = (s: string) => rows.filter((r) => r.status === s).length;
  const tabRows = rows.filter((r) => tab === "all" || r.status === tab);
  const rsms = Array.from(new Set(rows.map((r) => r.rsm || r.requested_by))).sort();
  const grouped = useMemo(() => {
    const m = new Map<string, Req[]>();
    for (const r of tabRows) {
      const k = r.rsm || r.requested_by;
      if (rsm && k !== rsm) continue;
      if (!m.has(k)) m.set(k, []);
      m.get(k)!.push(r);
    }
    return Array.from(m.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [tabRows, rsm]);

  async function post(url: string, body: any) {
    setMsg("");
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json();
    if (!r.ok) setMsg(j.error || "Something went wrong");
    load();
  }
  const ask = (id: number, action: "hold" | "reject") => {
    const reason = prompt(action === "hold" ? "Reason for holding?" : "Reason for rejecting?");
    if (reason && reason.trim()) post(`/api/dispatch-request/${id}/decide`, { action, reason });
  };

  const tabBtn = (k: Tab, label: string, n?: number) => (
    <button key={k} onClick={() => setTab(k)} className={`rounded-lg border px-4 py-2 text-sm font-semibold ${tab === k ? "bg-white border-blue-900 text-blue-900 shadow-sm" : "bg-slate-100 border-slate-200 text-slate-600"}`}>
      {label}{n !== undefined ? ` (${n})` : ""}
    </button>
  );
  const tile = (label: string, v: string, sub: string, tone: string) => (
    <div className="bg-slate-100 rounded-xl p-3"><div className="text-xs text-slate-500">{label}</div><div className={`text-2xl font-bold ${tone}`}>{v}</div><div className="text-xs text-slate-500">{sub}</div></div>
  );
  const sumVal = (s: string) => inr(rows.filter((r) => r.status === s).reduce((a, r) => a + value(r), 0));

  return (
    <AppShell wide note="You approve or hold dispatch requests and see full financials. Warehouse managers dispatch approved requests and enter the invoice number. DD requests are dispatched here.">
      <div className="grid grid-cols-3 gap-2">
        {can("approvals") && tile("Awaiting approval", String(count("pending")), sumVal("pending"), "text-amber-600")}
        {can("approved") && tile("Approved, awaiting dispatch", String(count("approved")), sumVal("approved"), "text-blue-800")}
        {can("dispatched") && tile("Dispatched", String(count("dispatched")), sumVal("dispatched"), "text-green-700")}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {can("approvals") && tabBtn("pending", "Approvals", count("pending"))}
        {can("held") && tabBtn("held", "Held", count("held"))}
        {can("approved") && tabBtn("approved", "Approved", count("approved"))}
        {can("dispatched") && tabBtn("dispatched", "Dispatched")}
        {(!allowed || allowed.includes("all")) && tabBtn("all", "All")}
        <div className="flex-1" />
        <div className="w-52"><SearchSelect value={rsm} onChange={setRsm} allLabel="All RSMs" placeholder="All RSMs" options={rsms.map((r) => ({ value: r, label: r }))} /></div>
      </div>
      {can("approved") && count("approved") > 0 && <div className="flex justify-end"><a href="/api/so-export?all=1" className="text-sm border border-green-700 text-green-800 rounded-lg px-3 py-1.5 bg-white font-semibold">⬇ Export all approved to Excel ({count("approved")})</a></div>}
      {msg && <p className="text-sm text-red-600">{msg}</p>}
      {loaded && meLoaded && grouped.length === 0 && <p className="text-sm text-slate-500 text-center py-8">Nothing here.</p>}

      {grouped.map(([name, reqs]) => (
        <div key={name} className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-2 bg-slate-50 text-xs font-semibold tracking-wide text-slate-600 flex justify-between">
            <span>RSM: {name.toUpperCase()}</span>
            <span className="font-normal">{reqs.length} request{reqs.length === 1 ? "" : "s"} · {nf.format(reqs.reduce((a, r) => a + units(r), 0))} units · {inr(reqs.reduce((a, r) => a + value(r), 0))}</span>
          </div>
          <div className="p-3 space-y-3">
            {reqs.map((r) => (
              <div key={r.id} className="border border-slate-200 rounded-xl p-4">
                <div className="flex justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900">{r.party_name}{r.warehouse && <span className="ml-2 text-xs rounded-full bg-slate-100 border border-slate-300 px-2 py-0.5 text-slate-700 font-medium">{r.warehouse}</span>}</div>
                    <div className="text-xs text-slate-500">DR-{r.id} · {dt(r.requested_at)} · {nf.format(units(r))} units · {r.requested_by}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className={`text-xs font-semibold rounded-full px-2.5 py-1 ${STATUS_TONE[r.status]}`}>{STATUS_LABEL[r.status]}</span>
                    <div className="text-lg font-bold mt-1">{inr(value(r))}</div>
                  </div>
                </div>
                {r.status === "held" && r.hold_reason && <div className="text-xs text-orange-700 mt-1">Held: {r.hold_reason}</div>}
                {r.status === "rejected" && r.reject_reason && <div className="text-xs text-red-600 mt-1">Rejected: {r.reject_reason}</div>}
                {r.invoice_no && <div className="text-sm text-green-700 font-medium mt-1">Invoice {r.invoice_no}{r.vehicle_no ? ` · Vehicle ${r.vehicle_no}` : ""}</div>}

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 mt-3 pt-3">
                  <div className="flex flex-wrap items-center gap-2">
                    {(r.status === "pending" || r.status === "held") && (
                      <>
                        <button onClick={() => post(`/api/dispatch-request/${r.id}/decide`, { action: "approve" })} className="bg-green-800 text-white rounded-lg px-4 py-2 text-sm font-semibold">✓ Approve for dispatch</button>
                        {r.status === "pending" && <button onClick={() => ask(r.id, "hold")} className="bg-white border border-orange-300 text-orange-700 rounded-lg px-3 py-2 text-sm font-semibold">Hold</button>}
                        <button onClick={() => ask(r.id, "reject")} className="bg-white border border-red-300 text-red-700 rounded-lg px-3 py-2 text-sm font-semibold">Reject</button>
                      </>
                    )}
                    {r.status === "approved" && r.warehouse === "DD" && (
                      <>
                        <input value={inv[r.id] ?? ""} onChange={(e) => setInv({ ...inv, [r.id]: e.target.value })} placeholder="Invoice no."
                          className="border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white text-slate-900 w-44" />
                        <input value={veh[r.id] ?? ""} onChange={(e) => setVeh({ ...veh, [r.id]: e.target.value })} placeholder="Vehicle no. (optional)"
                          className="border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white text-slate-900 w-44 uppercase" />
                        <button onClick={() => post(`/api/dispatch-request/${r.id}/dispatch`, { invoice_no: inv[r.id], vehicle_no: veh[r.id] })} className="bg-green-800 text-white rounded-lg px-4 py-2 text-sm font-semibold">Mark dispatched</button>
                        <button onClick={() => ask(r.id, "hold")} className="text-xs text-orange-700 px-1">Hold</button>
                      </>
                    )}
                    {r.status === "approved" && r.warehouse !== "DD" && (
                      <>
                        <span className="text-sm text-slate-600">With {r.warehouse} warehouse for dispatch</span>
                        <button onClick={() => ask(r.id, "hold")} className="text-xs text-orange-700 px-1">Hold</button>
                      </>
                    )}
                  </div>
                  <div className="flex gap-2">
                    {(r.status === "approved" || r.status === "dispatched") && <a href={`/api/so-export?id=${r.id}`} className="text-xs border border-green-700 text-green-800 rounded-lg px-3 py-1.5 bg-white">⬇ Sales order</a>}
                    <button onClick={() => setOpen({ ...open, [r.id]: !open[r.id] })} className="text-xs border border-slate-300 rounded-lg px-3 py-1.5 bg-white">View items {open[r.id] ? "▲" : "▼"}</button>
                  </div>
                </div>
                {open[r.id] && (
                  <div className="mt-2 space-y-1 text-sm">
                    {r.lines.map((l, i) => (
                      <div key={i} className="flex justify-between text-slate-700">
                        <span>{l.item} <span className="text-xs text-slate-400">@ ₹{Number(l.rate).toLocaleString("en-IN")}</span></span>
                        <b className="tabular-nums">{nf.format(Number(l.qty))}</b>
                      </div>
                    ))}
                    {r.notes && <div className="text-xs text-slate-500">Note: {r.notes}</div>}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      ))}
    </AppShell>
  );
}

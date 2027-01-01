"use client";

import { useEffect, useMemo, useState } from "react";
import SalesShell from "@/app/components/SalesShell";
import { STATUS_LABEL, STATUS_TONE } from "@/lib/flow";

type Line = { sales_sauda_id: number; qty: string; rate: string; item: string };
type Req = {
  id: number; status: string; party_name: string; warehouse: string | null; requested_at: string;
  invoice_no: string | null; vehicle_no: string | null; reject_reason: string | null; hold_reason: string | null; notes: string | null; lines: Line[];
};
const nf = new Intl.NumberFormat("en-IN");
const dt = (d: string) => new Date(d).toLocaleString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" });
const todayKey = () => new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
const dayKey = (d: string) => new Date(new Date(d).getTime() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
const units = (r: Req) => r.lines.reduce((a, l) => a + Number(l.qty), 0);

export default function SalesDispatches() {
  const [rows, setRows] = useState<Req[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [view, setView] = useState<"active" | "done" | "all">("active");
  const [open, setOpen] = useState<Record<number, boolean>>({});

  function load() {
    fetch("/api/dispatch-request?status=all").then((r) => r.json()).then((j) => { setRows(Array.isArray(j) ? j : []); setLoaded(true); });
  }
  useEffect(load, []);

  const today = todayKey();
  const todayRows = rows.filter((r) => dayKey(r.requested_at) === today);
  const sum = (f: (r: Req) => boolean) => rows.filter(f).reduce((a, r) => a + units(r), 0);
  const shown = useMemo(() => rows.filter((r) => view === "all" || (view === "active" ? ["pending", "held", "approved"].includes(r.status) : ["dispatched", "rejected", "cancelled"].includes(r.status))), [rows, view]);

  async function cancel(id: number) {
    if (!confirm("Cancel this dispatch request?")) return;
    await fetch(`/api/dispatch-request/${id}/decide`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "cancel" }) });
    load();
  }

  const tile = (label: string, value: string, sub: string, tone = "text-slate-900") => (
    <div className="bg-slate-100 rounded-xl p-3"><div className="text-xs text-slate-500">{label}</div><div className={`text-2xl font-bold ${tone}`}>{value}</div><div className="text-xs text-slate-500">{sub}</div></div>
  );
  const chip = (k: typeof view, label: string) => (
    <button onClick={() => setView(k)} className={`rounded-lg border px-3 py-1.5 text-sm ${view === k ? "border-blue-900 text-blue-900 bg-white font-semibold" : "border-slate-300 text-slate-600 bg-slate-50"}`}>{label}</button>
  );

  return (
    <SalesShell active="dispatches" note="Track every dispatch request: with accounts, approved, and dispatched with the invoice number.">
      <div className="text-xs text-slate-500">Today&apos;s summary · {today.split("-").reverse().join(" / ")}</div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {tile("Requests today", String(todayRows.length), `${nf.format(todayRows.reduce((a, r) => a + units(r), 0))} units`)}
        {tile("Awaiting approval", String(rows.filter((r) => r.status === "pending" || r.status === "held").length), `${nf.format(sum((r) => r.status === "pending" || r.status === "held"))} units`, "text-amber-600")}
        {tile("Approved", String(rows.filter((r) => r.status === "approved").length), `${nf.format(sum((r) => r.status === "approved"))} units`, "text-blue-800")}
        {tile("Dispatched", String(rows.filter((r) => r.status === "dispatched").length), `${nf.format(sum((r) => r.status === "dispatched"))} units`, "text-green-700")}
      </div>
      <div className="flex gap-2">{chip("active", "In progress")}{chip("done", "Completed")}{chip("all", "All")}</div>

      {loaded && shown.length === 0 && <p className="text-sm text-slate-500 text-center py-8">Nothing here.</p>}
      {shown.map((r) => (
        <div key={r.id} className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex justify-between gap-3">
            <div className="min-w-0">
              <div className="font-semibold text-slate-900">{r.party_name}</div>
              <div className="text-xs text-slate-500">DR-{r.id} · {dt(r.requested_at)} · {nf.format(units(r))} units{r.warehouse ? ` · ${r.warehouse}` : ""}</div>
            </div>
            <span className={`h-fit shrink-0 text-xs font-semibold rounded-full px-2.5 py-1 ${STATUS_TONE[r.status]}`}>{STATUS_LABEL[r.status]}</span>
          </div>
          {r.status === "held" && r.hold_reason && <div className="text-xs text-orange-700 mt-1">Held: {r.hold_reason}</div>}
          {r.status === "rejected" && r.reject_reason && <div className="text-xs text-red-600 mt-1">Rejected: {r.reject_reason}</div>}
          {r.invoice_no && <div className="text-sm text-green-700 font-medium mt-1">Invoice {r.invoice_no}{r.vehicle_no ? ` · Vehicle ${r.vehicle_no}` : ""}</div>}
          <div className="flex items-center justify-between border-t border-slate-100 mt-3 pt-2">
            <div className="text-xs text-slate-500">{r.lines.length} item{r.lines.length === 1 ? "" : "s"} · {nf.format(units(r))} units</div>
            <div className="flex gap-2">
              {(r.status === "pending" || r.status === "held") && <button onClick={() => cancel(r.id)} className="text-xs border border-red-300 text-red-700 rounded-lg px-3 py-1.5 bg-white">Cancel request</button>}
              <button onClick={() => setOpen({ ...open, [r.id]: !open[r.id] })} className="text-xs border border-slate-300 rounded-lg px-3 py-1.5 bg-white">View items {open[r.id] ? "▲" : "▼"}</button>
            </div>
          </div>
          {open[r.id] && (
            <div className="mt-2 space-y-1 text-sm">
              {r.lines.map((l, i) => <div key={i} className="flex justify-between text-slate-700"><span>{l.item}</span><b className="tabular-nums">{nf.format(Number(l.qty))}</b></div>)}
              {r.notes && <div className="text-xs text-slate-500">Note: {r.notes}</div>}
            </div>
          )}
        </div>
      ))}
    </SalesShell>
  );
}

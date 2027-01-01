"use client";

import { useEffect, useState } from "react";
import AppShell from "@/app/components/AppShell";

type Line = { sales_sauda_id: number; qty: string; item: string };
type Req = { id: number; status: string; rsm: string | null; requested_by: string; requested_at: string; party_name: string; warehouse: string | null; invoice_no: string | null; vehicle_no: string | null; invoiced_at: string | null; notes: string | null; lines: Line[] };
type Batch = { batch_id: string; warehouse: string; vehicle_mt: string | null; indent_date: string; created_by: string; received_at: string | null; lines: { ids: number[]; item_name: string; qty: number; indent_qty: number }[] };
const nf = new Intl.NumberFormat("en-IN");
const dt = (d: string) => new Date(d).toLocaleString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" });
const units = (r: Req) => r.lines.reduce((a, l) => a + Number(l.qty), 0);

export default function WarehousePage() {
  const [rows, setRows] = useState<Req[]>([]);
  const [tab, setTab] = useState<"todo" | "incoming" | "done">("todo");
  const [incoming, setIncoming] = useState<Batch[]>([]);
  const [recv, setRecv] = useState<Record<string, string>>({});
  const [inv, setInv] = useState<Record<number, string>>({});
  const [veh, setVeh] = useState<Record<number, string>>({});
  const [open, setOpen] = useState<Record<number, boolean>>({});
  const [msg, setMsg] = useState("");
  const [loaded, setLoaded] = useState(false);

  function load() {
    fetch("/api/dispatch-request?status=all").then((r) => r.json()).then((j) => { setRows(Array.isArray(j) ? j : []); setLoaded(true); });
  }
  function loadIncoming() {
    fetch("/api/indent-sauda/incoming").then((r) => r.json()).then((j) => setIncoming(Array.isArray(j) ? j : []));
  }
  useEffect(() => { load(); loadIncoming(); }, []);

  async function confirmBatch(b: Batch) {
    setMsg("");
    const lines = b.lines.map((l) => ({ ids: l.ids, received: Number(recv[b.batch_id + ":" + l.ids[0]] ?? l.qty) }));
    const short = lines.filter((l, i) => l.received < b.lines[i].qty);
    if (short.length && !confirm(`${short.length} line(s) are short. Only the received quantity will count in stock; the rest goes back to pending purchase. Confirm?`)) return;
    const r = await fetch("/api/indent-sauda/receive", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ batch_id: b.batch_id, lines }) });
    const j = await r.json();
    if (!r.ok) setMsg(j.error || "Something went wrong");
    loadIncoming();
  }

  const todo = rows.filter((r) => r.status === "approved");
  const done = rows.filter((r) => r.status === "dispatched");
  const shown = tab === "done" ? done : todo;

  async function dispatch(id: number) {
    setMsg("");
    const r = await fetch(`/api/dispatch-request/${id}/dispatch`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ invoice_no: inv[id], vehicle_no: veh[id] }) });
    const j = await r.json();
    if (!r.ok) setMsg(j.error || "Something went wrong");
    load();
  }

  const tabBtn = (k: typeof tab, label: string) => (
    <button onClick={() => setTab(k)} className={`rounded-lg border px-4 py-2 text-sm font-semibold ${tab === k ? "bg-white border-blue-900 text-blue-900 shadow-sm" : "bg-slate-100 border-slate-200 text-slate-600"}`}>{label}</button>
  );

  return (
    <AppShell note="You see approved requests to dispatch for your warehouse, with quantities only. Enter the invoice number when you mark a request dispatched. No pricing shown.">
      <div className="flex gap-2">{tabBtn("todo", `To dispatch (${todo.length})`)}{tabBtn("incoming", `Incoming (${incoming.length})`)}{tabBtn("done", `Dispatched (${done.length})`)}</div>
      {msg && <p className="text-sm text-red-600">{msg}</p>}
      {tab === "incoming" && (
        <div className="space-y-3">
          {incoming.length === 0 && <p className="text-sm text-slate-500 text-center py-6">No vehicles on the way.</p>}
          {incoming.map((b) => (
            <div key={b.batch_id} className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="flex justify-between gap-2">
                <div>
                  <div className="font-semibold text-slate-900">Vehicle to {b.warehouse}{b.vehicle_mt ? ` · ${Number(b.vehicle_mt)} MT` : ""}</div>
                  <div className="text-xs text-slate-500">Indent date {b.indent_date.split("-").reverse().join("-")} · by {b.created_by}</div>
                </div>
                <span className="h-fit text-xs font-semibold rounded-full px-2.5 py-1 bg-amber-100 text-amber-800">On the way</span>
              </div>
              <div className="mt-3 text-xs font-semibold tracking-wide text-slate-500 flex justify-between"><span>PRODUCT</span><span>INDENTED · RECEIVED</span></div>
              {b.lines.map((l) => (
                <div key={l.ids[0]} className="flex items-center justify-between gap-3 py-2 border-t border-slate-100 text-sm">
                  <span className="text-slate-800 min-w-0">{l.item_name}</span>
                  <span className="flex items-center gap-3 shrink-0">
                    <span className="text-slate-500 tabular-nums">{nf.format(l.qty)}</span>
                    <input type="number" min={0} max={l.qty} value={recv[b.batch_id + ":" + l.ids[0]] ?? String(l.qty)} onChange={(e) => setRecv({ ...recv, [b.batch_id + ":" + l.ids[0]]: e.target.value })}
                      className="w-24 border border-slate-300 rounded-lg px-2 py-1.5 text-right bg-white text-slate-900" />
                  </span>
                </div>
              ))}
              <button onClick={() => confirmBatch(b)} className="mt-3 w-full bg-green-800 text-white rounded-lg py-2.5 text-sm font-semibold">Confirm received, add to stock</button>
            </div>
          ))}
        </div>
      )}
      {tab !== "incoming" && <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-3">
        <div className="text-xs font-semibold tracking-wide text-slate-500">{tab !== "done" ? "APPROVED REQUESTS READY TO DISPATCH (QUANTITIES ONLY)" : "DISPATCHED"}</div>
        {loaded && shown.length === 0 && <p className="text-sm text-slate-500 text-center py-6">Nothing here.</p>}
        {shown.map((r) => (
          <div key={r.id} className="border border-slate-200 rounded-xl p-4">
            <div className="flex justify-between gap-3">
              <div className="min-w-0">
                <div className="font-semibold text-slate-900">{r.party_name}</div>
                <div className="text-xs text-slate-500">DR-{r.id} · {dt(r.requested_at)} · {nf.format(units(r))} units · {r.rsm || r.requested_by}</div>
              </div>
              <span className={`h-fit shrink-0 text-xs font-semibold rounded-full px-2.5 py-1 ${r.status === "approved" ? "bg-amber-100 text-amber-800" : "bg-green-100 text-green-800"}`}>{r.status === "approved" ? "Approved – awaiting dispatch" : "Dispatched"}</span>
            </div>
            {r.invoice_no && <div className="text-sm text-green-700 font-medium mt-1">Invoice {r.invoice_no}{r.invoiced_at ? ` · ${dt(r.invoiced_at)}` : ""}{r.vehicle_no ? ` · Vehicle ${r.vehicle_no}` : ""}</div>}
            <div className="flex items-center justify-between border-t border-slate-100 mt-3 pt-3 gap-2 flex-wrap">
              <div className="text-xs text-slate-500">{r.lines.length} item{r.lines.length === 1 ? "" : "s"} · {nf.format(units(r))} units</div>
              <button onClick={() => setOpen({ ...open, [r.id]: !open[r.id] })} className="text-xs border border-slate-300 rounded-lg px-3 py-1.5 bg-white">View items {open[r.id] ? "▲" : "▼"}</button>
            </div>
            {open[r.id] && (
              <div className="mt-2 space-y-1 text-sm">
                {r.lines.map((l, i) => <div key={i} className="flex justify-between text-slate-700"><span>{l.item}</span><b className="tabular-nums">{nf.format(Number(l.qty))}</b></div>)}
                {r.notes && <div className="text-xs text-slate-500">Note: {r.notes}</div>}
              </div>
            )}
            {r.status === "approved" && (
              <div className="flex gap-2 mt-3 flex-wrap">
                <input value={inv[r.id] ?? ""} onChange={(e) => setInv({ ...inv, [r.id]: e.target.value })} placeholder="Invoice no."
                  className="flex-1 min-w-[130px] border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white text-slate-900" />
                <input value={veh[r.id] ?? ""} onChange={(e) => setVeh({ ...veh, [r.id]: e.target.value })} placeholder="Vehicle no. e.g. MH12AB1234"
                  className="flex-1 min-w-[170px] border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white text-slate-900 uppercase" />
                <button onClick={() => dispatch(r.id)} className="bg-green-800 text-white rounded-lg px-4 py-2 text-sm font-semibold">Mark dispatched</button>
              </div>
            )}
          </div>
        ))}
      </div>}
    </AppShell>
  );
}

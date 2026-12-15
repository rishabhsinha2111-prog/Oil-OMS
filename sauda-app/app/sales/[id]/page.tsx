"use client";

import { useEffect, useState } from "react";
import AppHeader from "@/app/components/AppHeader";

const nf = new Intl.NumberFormat("en-IN");
const dmy = (d: string | null) => (d ? d.slice(0, 10).split("-").reverse().join("-") : "–");

export default function SaudaHistory({ params }: { params: { id: string } }) {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState("");

  function load() {
    fetch(`/api/sales-sauda/${params.id}`).then(async (r) => {
      const j = await r.json();
      if (!r.ok) setError(j.error || "Not found"); else setData(j);
    });
  }
  useEffect(load, [params.id]);

  async function cancel() {
    const reason = prompt("Reason for cancelling this sauda?");
    if (!reason) return;
    await fetch(`/api/sales-sauda/${params.id}/cancel`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reason }) });
    load();
  }

  const s = data?.sauda;
  const pending = s ? Number(s.qty) - Number(s.lifted_qty) : 0;
  const open = s && s.status === "booked" && pending > 0;

  return (
    <div className="min-h-screen bg-slate-100">
      <AppHeader subtitle="Sauda history" />
      <main className="max-w-2xl mx-auto p-4 space-y-3">
        <a href="/sales" className="text-sm text-slate-500">‹ Back</a>
        {error && <p className="text-red-600 text-sm">{error}</p>}
        {s && (
          <>
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
              <div className="font-semibold text-slate-900">{s.party_name}</div>
              <div className="text-sm text-slate-700">{s.item_name}</div>
              <div className="text-sm text-slate-500">Booked {dmy(s.booking_date)} @ ₹{Number(s.rate).toLocaleString("en-IN")} · by {s.created_by}</div>
              <div className="grid grid-cols-3 gap-2 text-xs text-slate-500 pt-2">
                <div>Booked<div className="text-sm text-slate-900">{nf.format(Number(s.qty))}</div></div>
                <div>Lifted<div className="text-sm text-slate-900">{nf.format(Number(s.lifted_qty))}</div></div>
                <div>Pending<div className="text-sm text-slate-900">{nf.format(pending)}</div></div>
              </div>
              <div className="text-sm pt-1">Expires {dmy(s.expiry_date)}
                {open && s.expiry_date && s.expiry_date.slice(0, 10) < new Date().toISOString().slice(0, 10) && <span className="text-red-600 font-semibold"> · expired</span>}
              </div>
              {s.status === "cancelled" && <div className="text-sm text-red-600">Cancelled {dmy(s.cancelled_on)}: {s.cancel_reason}</div>}
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <h2 className="text-sm font-semibold text-slate-900 mb-2">Lifts</h2>
              {data.lifts.length === 0 ? <p className="text-sm text-slate-500">Nothing lifted yet.</p> : data.lifts.map((l: any) => (
                <div key={l.id} className="flex justify-between text-sm border-t border-slate-100 py-1.5">
                  <span>{dmy(l.lift_date)}{l.bill_no ? ` · Bill ${l.bill_no}` : ""}</span>
                  <span className="tabular-nums">{nf.format(Number(l.qty))}</span>
                </div>
              ))}
              <p className="text-xs text-slate-400 mt-2">Each lift keeps its date, bill number and quantity. Nothing is ever deleted.</p>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <h2 className="text-sm font-semibold text-slate-900 mb-2">Dispatch requests</h2>
              {(data.requests ?? []).length === 0 ? <p className="text-sm text-slate-500">None yet.</p> : (data.requests as any[]).map((r) => (
                <div key={r.id} className="flex justify-between gap-2 text-sm border-t border-slate-100 py-1.5 first:border-0">
                  <span>
                    {new Date(r.requested_at).toLocaleDateString("en-GB", { day: "2-digit", month: "short", timeZone: "Asia/Kolkata" })} · {nf.format(Number(r.qty))}
                    <span className={`ml-2 text-xs ${r.status === "invoiced" ? "text-emerald-700" : r.status === "rejected" ? "text-red-600" : "text-amber-700"}`}>
                      {r.status === "pending" ? "With accounts" : r.status === "approved" ? "Approved, invoice awaited" : r.status === "invoiced" ? "Invoiced" : r.status}
                    </span>
                    {r.status === "rejected" && r.reject_reason ? <span className="text-xs text-slate-500"> ({r.reject_reason})</span> : null}
                  </span>
                  <span className="font-medium">{r.invoice_no ? `Invoice ${r.invoice_no}` : ""}</span>
                </div>
              ))}
            </div>
            {open && <button onClick={cancel} className="w-full border border-red-300 text-red-600 rounded-lg py-2 text-sm bg-white">Cancel sauda (reason required)</button>}
          </>
        )}
      </main>
    </div>
  );
}

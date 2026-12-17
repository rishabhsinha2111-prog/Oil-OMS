"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import AppHeader from "@/app/components/AppHeader";
import SearchSelect from "@/app/components/SearchSelect";

type Sauda = {
  id: number; party_name: string; item_name: string; qty: string; lifted_qty: string; requested_qty: string;
  rate: string; booking_date: string; status: string; approval_status: string;
};
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dmon = (d: string) => `${Number(d.slice(8, 10))}-${MON[Number(d.slice(5, 7)) - 1]}`;

export default function DispatchPage() {
  const router = useRouter();
  const [list, setList] = useState<Sauda[]>([]);
  const [party, setParty] = useState("");
  const [qtys, setQtys] = useState<Record<number, string>>({});
  const [notes, setNotes] = useState("");
  const [warehouse, setWarehouse] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/sales-sauda").then((r) => r.json()).then((j) => setList(Array.isArray(j) ? j : []));
    const q = new URLSearchParams(window.location.search).get("party");
    if (q) setParty(q);
  }, []);

  const free = (s: Sauda) => Number(s.qty) - Number(s.lifted_qty || 0) - Number(s.requested_qty || 0);
  const open = list.filter((s) => s.status === "booked" && s.approval_status === "approved" && free(s) > 0);
  const parties = Array.from(new Set(open.map((s) => s.party_name))).sort();
  const rows = open.filter((s) => s.party_name === party);
  const byItem = useMemo(() => {
    const m = new Map<string, Sauda[]>();
    for (const s of rows) { if (!m.has(s.item_name)) m.set(s.item_name, []); m.get(s.item_name)!.push(s); }
    return Array.from(m.entries());
  }, [rows]);
  const total = rows.reduce((a, s) => a + Number(qtys[s.id] || 0), 0);

  async function submit() {
    setError("");
    const lines = rows.map((s) => ({ sales_sauda_id: s.id, qty: Number(qtys[s.id] || 0) })).filter((l) => l.qty > 0);
    if (lines.length === 0) { setError("Enter a quantity against at least one sauda"); return; }
    if (!warehouse) { setError("Choose the warehouse"); return; }
    setSaving(true);
    const r = await fetch("/api/dispatch-request", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lines, notes, warehouse }) });
    const j = await r.json();
    setSaving(false);
    if (!r.ok) { setError(j.error || "Could not send"); return; }
    router.push("/sales");
    router.refresh();
  }

  return (
    <div className="min-h-screen bg-slate-100">
      <AppHeader subtitle="Dispatch request" />
      <main className="max-w-2xl mx-auto p-4 space-y-3">
        <a href="/sales" className="text-sm text-slate-500">‹ Back</a>
        <p className="text-sm text-slate-500">Choose a party, then enter how much of each sauda goes on this truck. Accounts approve it and add the invoice number. The rest stays pending.</p>
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div>
            <div className="text-sm text-slate-600 mb-1">Party</div>
            <SearchSelect value={party} onChange={(v) => { setParty(v); setQtys({}); }} placeholder="Select party" options={parties.map((p) => ({ value: p, label: p }))} />
          </div>

          {byItem.map(([item, ss]) => (
            <div key={item} className="border border-slate-200 rounded-xl p-3 space-y-2">
              <div className="text-sm font-semibold text-slate-900">{item}</div>
              {ss.map((s) => (
                <div key={s.id} className="flex items-center justify-between gap-2 text-sm">
                  <div>
                    <div className="text-slate-800">{dmon(s.booking_date.slice(0, 10))} @ ₹{Number(s.rate).toLocaleString("en-IN")}</div>
                    <div className="text-xs text-slate-500">can request {free(s)}</div>
                  </div>
                  <input type="number" min={0} max={free(s)} value={qtys[s.id] ?? ""} onChange={(e) => setQtys({ ...qtys, [s.id]: e.target.value })}
                    className="w-24 border border-slate-300 rounded-lg px-2 py-1 text-right bg-white text-slate-900" />
                </div>
              ))}
            </div>
          ))}

          {party && rows.length === 0 && <p className="text-sm text-slate-500">Nothing left to request for this party.</p>}
          {rows.length > 0 && (
            <>
              <div className="flex justify-between text-sm font-semibold text-slate-900"><span>Total on this request</span><span>{total}</span></div>
              <div>
                <div className="text-sm text-slate-600 mb-1">Warehouse</div>
                <div className="grid grid-cols-4 gap-2">
                  {["DD", "Jejuri", "Nagpur", "Mumbai"].map((w) => (
                    <button type="button" key={w} onClick={() => setWarehouse(w)} className={`rounded-lg border py-2 text-sm font-medium ${warehouse === w ? "bg-[#0f2942] text-white border-[#0f2942]" : "bg-white text-slate-700 border-slate-300"}`}>{w}</button>
                  ))}
                </div>
              </div>
              <label className="block text-sm text-slate-600">Note for accounts (optional)
                <input className="w-full mt-1 border border-slate-300 rounded-lg px-2.5 py-2 bg-white text-slate-900" value={notes} onChange={(e) => setNotes(e.target.value)} />
              </label>
              {error && <p className="text-sm text-red-600">{error}</p>}
              <button onClick={submit} disabled={saving} className="w-full bg-[#0f2942] text-white rounded-lg py-2.5 text-sm font-semibold disabled:opacity-50">{saving ? "Sending…" : "Send to accounts"}</button>
            </>
          )}
          {open.length === 0 && <p className="text-sm text-slate-500">You have no approved open saudas.</p>}
        </div>
      </main>
    </div>
  );
}

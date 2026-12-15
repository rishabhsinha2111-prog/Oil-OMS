"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import AppHeader from "@/app/components/AppHeader";

type Sauda = { id: number; party_name: string; item_name: string; qty: string; lifted_qty: string; rate: string; booking_date: string; status: string };
const dmy = (d: string) => d.slice(0, 10).split("-").reverse().join("-");

export default function DispatchPage() {
  const router = useRouter();
  const [list, setList] = useState<Sauda[]>([]);
  const [party, setParty] = useState("");
  const [item, setItem] = useState("");
  const [qtys, setQtys] = useState<Record<number, string>>({});
  const [bill, setBill] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/sales-sauda").then((r) => r.json()).then((j) => setList(Array.isArray(j) ? j : []));
    const q = new URLSearchParams(window.location.search);
    if (q.get("party")) { setParty(q.get("party")!); setItem(q.get("item") || ""); }
  }, []);

  const pendingOf = (s: Sauda) => Number(s.qty) - Number(s.lifted_qty);
  const open = list.filter((s) => s.status === "booked" && pendingOf(s) > 0);
  const parties = Array.from(new Set(open.map((s) => s.party_name))).sort();
  const items = Array.from(new Set(open.filter((s) => s.party_name === party).map((s) => s.item_name))).sort();
  const rows = open.filter((s) => s.party_name === party && s.item_name === item); // already oldest first
  const total = useMemo(() => rows.reduce((a, s) => a + Number(qtys[s.id] || 0), 0), [rows, qtys]);

  function pick(p: string, i: string) {
    setParty(p); setItem(i); setQtys({});
  }

  function prefill(want: number) {
    // Oldest first, as the wireframe describes; the rep can still change each box.
    let left = want;
    const next: Record<number, string> = {};
    for (const s of rows) {
      const take = Math.min(left, pendingOf(s));
      next[s.id] = take > 0 ? String(take) : "";
      left -= take;
    }
    setQtys(next);
  }

  async function confirm() {
    setError("");
    const lines = rows.map((s) => ({ sales_sauda_id: s.id, qty: Number(qtys[s.id] || 0) })).filter((l) => l.qty > 0);
    if (lines.length === 0) { setError("Enter a quantity against at least one sauda"); return; }
    setSaving(true);
    const r = await fetch("/api/sales-sauda/lift", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lines, bill_no: bill.trim() || null }) });
    const j = await r.json();
    setSaving(false);
    if (!r.ok) { setError(j.error || "Could not save"); return; }
    router.push("/sales");
    router.refresh();
  }

  const sel = "w-full mt-1 border border-slate-300 rounded-lg px-2.5 py-2 bg-white text-slate-900";
  return (
    <div className="min-h-screen bg-slate-100">
      <AppHeader subtitle="Confirm dispatch" />
      <main className="max-w-2xl mx-auto p-4 space-y-3">
        <a href="/sales" className="text-sm text-slate-500">‹ Back</a>
        <p className="text-sm text-slate-500">Choose which saudas, and how much of each, go on this truck. The rest stays pending.</p>
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <label className="block text-sm text-slate-600">Party
            <select className={sel} value={party} onChange={(e) => pick(e.target.value, "")}>
              <option value="">Select</option>
              {parties.map((p) => <option key={p}>{p}</option>)}
            </select>
          </label>
          <label className="block text-sm text-slate-600">Product
            <select className={sel} value={item} onChange={(e) => pick(party, e.target.value)} disabled={!party}>
              <option value="">Select</option>
              {items.map((p) => <option key={p}>{p}</option>)}
            </select>
          </label>

          {rows.length > 0 && (
            <>
              <div className="flex items-center gap-2 text-sm text-slate-600">
                Quantity on this truck
                <input type="number" className="w-24 border border-slate-300 rounded-lg px-2 py-1 bg-white text-slate-900" onChange={(e) => prefill(Number(e.target.value || 0))} placeholder="auto-fill" />
                <span className="text-xs text-slate-400">fills oldest first</span>
              </div>
              <div className="space-y-2">
                {rows.map((s) => (
                  <div key={s.id} className="flex items-center justify-between gap-2 border border-slate-100 rounded-lg px-3 py-2 text-sm">
                    <div>
                      <div className="text-slate-800">{dmy(s.booking_date)} @ ₹{Number(s.rate).toLocaleString("en-IN")}</div>
                      <div className="text-xs text-slate-500">pending {pendingOf(s)}</div>
                    </div>
                    <input type="number" min={0} max={pendingOf(s)} value={qtys[s.id] ?? ""} onChange={(e) => setQtys({ ...qtys, [s.id]: e.target.value })}
                      className="w-24 border border-slate-300 rounded-lg px-2 py-1 text-right bg-white text-slate-900" />
                  </div>
                ))}
              </div>
              <div className="flex justify-between text-sm font-semibold text-slate-900"><span>Total on this bill</span><span>{total}</span></div>
              <label className="block text-sm text-slate-600">Bill number (optional)
                <input className={sel} value={bill} onChange={(e) => setBill(e.target.value)} placeholder="e.g. MU441" />
              </label>
              {error && <p className="text-sm text-red-600">{error}</p>}
              <button onClick={confirm} disabled={saving} className="w-full bg-[#0f2942] text-white rounded-lg py-2.5 text-sm font-medium disabled:opacity-50">{saving ? "Saving…" : "Confirm"}</button>
            </>
          )}
          {open.length === 0 && <p className="text-sm text-slate-500">You have no open saudas.</p>}
        </div>
      </main>
    </div>
  );
}

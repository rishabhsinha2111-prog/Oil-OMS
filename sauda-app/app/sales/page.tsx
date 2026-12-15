"use client";

import { useEffect, useMemo, useState } from "react";
import AppHeader from "@/app/components/AppHeader";

type Sauda = {
  id: number; party_name: string; party_location: string | null; item_name: string; item_category: string | null;
  qty: string; lifted_qty: string; rate: string; booking_date: string; expiry_date: string | null; status: string;
};

const nf = new Intl.NumberFormat("en-IN");
const ymd = (d: string | null) => (d ? d.slice(0, 10) : "");
const dm = (d: string | null) => (d ? ymd(d).split("-").reverse().slice(0, 2).join("-") : "");
const todayIST = () => new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
const daysLeft = (exp: string | null) =>
  exp ? Math.round((Date.parse(ymd(exp)) - Date.parse(todayIST())) / 86400000) : 999;

export default function SalesHome() {
  const [list, setList] = useState<Sauda[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [party, setParty] = useState("");
  const [category, setCategory] = useState("");
  const [view, setView] = useState<"open" | "expiring" | "expired" | "all">("open");

  function load() {
    fetch("/api/sales-sauda").then((r) => r.json()).then((j) => { setList(Array.isArray(j) ? j : []); setLoaded(true); });
  }
  useEffect(load, []);

  async function cancel(id: number) {
    const reason = prompt("Reason for cancelling this sauda?");
    if (!reason) return;
    await fetch(`/api/sales-sauda/${id}/cancel`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reason }) });
    load();
  }

  const pendingOf = (s: Sauda) => Number(s.qty) - Number(s.lifted_qty);
  const open = list.filter((s) => s.status === "booked" && pendingOf(s) > 0);
  const expiring = open.filter((s) => daysLeft(s.expiry_date) >= 0 && daysLeft(s.expiry_date) <= 7);
  const expired = open.filter((s) => daysLeft(s.expiry_date) < 0);

  const shown = useMemo(() => {
    let base = view === "open" ? open : view === "expiring" ? expiring : view === "expired" ? expired : list;
    if (party) base = base.filter((s) => s.party_name === party);
    if (category) base = base.filter((s) => s.item_category === category);
    return base;
  }, [list, view, party, category]);

  const parties = Array.from(new Set(list.map((s) => s.party_name))).sort();
  const categories = Array.from(new Set(list.map((s) => s.item_category).filter(Boolean))) as string[];

  // group: party -> product
  const groups = useMemo(() => {
    const m = new Map<string, Map<string, Sauda[]>>();
    for (const s of shown) {
      if (!m.has(s.party_name)) m.set(s.party_name, new Map());
      const pm = m.get(s.party_name)!;
      if (!pm.has(s.item_name)) pm.set(s.item_name, []);
      pm.get(s.item_name)!.push(s);
    }
    return Array.from(m.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [shown]);

  const chip = (k: typeof view, label: string, n: number, red?: boolean) => (
    <button onClick={() => setView(k)}
      className={`flex-1 min-w-[90px] rounded-xl border px-3 py-2 text-left ${view === k ? "border-[#0f2942] bg-white" : "border-slate-200 bg-white/60"}`}>
      <div className="text-xs text-slate-500">{label}</div>
      <div className={`text-lg font-semibold ${red && n > 0 ? "text-red-600" : "text-slate-900"}`}>{n}</div>
    </button>
  );

  const sel = "border border-slate-300 rounded-lg px-2 py-1.5 text-sm bg-white text-slate-900 flex-1 min-w-0";

  return (
    <div className="min-h-screen bg-slate-100">
      <AppHeader subtitle="My saudas" />
      <main className="max-w-2xl mx-auto p-4 space-y-3">
        <div className="flex gap-2">
          <a href="/sales/new" className="flex-1 text-center bg-[#0f2942] text-white rounded-lg px-3 py-2.5 text-sm font-medium">+ New sauda</a>
          <a href="/sales/dispatch" className="flex-1 text-center bg-white border border-slate-300 text-slate-800 rounded-lg px-3 py-2.5 text-sm font-medium">Confirm dispatch</a>
        </div>

        <div className="flex gap-2">
          {chip("open", "Open", open.length)}
          {chip("expiring", "Expiring in 7 days", expiring.length)}
          {chip("expired", "Expired", expired.length, true)}
        </div>

        <div className="flex gap-2">
          <select className={sel} value={party} onChange={(e) => setParty(e.target.value)}>
            <option value="">All parties</option>
            {parties.map((p) => <option key={p}>{p}</option>)}
          </select>
          <select className={sel} value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All categories</option>
            {categories.map((c) => <option key={c}>{c}</option>)}
          </select>
          <button onClick={() => setView(view === "all" ? "open" : "all")} className={`border rounded-lg px-2 text-sm ${view === "all" ? "border-[#0f2942] bg-white" : "border-slate-300 bg-white/60"}`}>All</button>
        </div>

        {!loaded && <p className="text-sm text-slate-500">Loading…</p>}
        {loaded && groups.length === 0 && <p className="text-sm text-slate-500 py-6 text-center">Nothing here.</p>}

        {groups.map(([partyName, products]) => (
          <div key={partyName} className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-2 bg-slate-50 font-semibold text-slate-900 text-sm">{partyName}</div>
            {Array.from(products.entries()).map(([item, rows]) => {
              const sold = rows.reduce((a, s) => a + Number(s.qty), 0);
              const lifted = rows.reduce((a, s) => a + Number(s.lifted_qty), 0);
              const avg = sold ? rows.reduce((a, s) => a + Number(s.qty) * Number(s.rate), 0) / sold : 0;
              return (
                <div key={item} className="px-4 py-3 border-t border-slate-100">
                  <div className="text-sm font-medium text-slate-900">{item}</div>
                  <div className="grid grid-cols-3 gap-2 text-xs text-slate-500 mt-1">
                    <div>Sold<div className="text-sm text-slate-900">{nf.format(sold)}</div></div>
                    <div>Avg sale rate<div className="text-sm text-slate-900">₹{avg.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div></div>
                    <div>Lifted / Pending<div className="text-sm text-slate-900">{nf.format(lifted)} / {nf.format(sold - lifted)}</div></div>
                  </div>
                  <div className="mt-2 space-y-1">
                    {rows.map((s) => {
                      const d = daysLeft(s.expiry_date);
                      const isOpen = s.status === "booked" && pendingOf(s) > 0;
                      return (
                        <div key={s.id} className="flex items-center justify-between gap-2 text-xs border border-slate-100 rounded-lg px-2 py-1.5">
                          <a href={`/sales/${s.id}`} className="flex-1 min-w-0">
                            <div className="text-slate-800">{dm(s.booking_date)} @ ₹{Number(s.rate).toLocaleString("en-IN")}</div>
                            <div className="text-slate-500">
                              {nf.format(Number(s.qty))} · lifted {nf.format(Number(s.lifted_qty))} ·{" "}
                              {s.status === "cancelled" ? "cancelled" : s.status === "closed" ? "closed" :
                                d < 0 ? <span className="text-red-600 font-semibold">Expired {dm(s.expiry_date)} · {-d} days</span> : `exp ${dm(s.expiry_date)}`}
                            </div>
                          </a>
                          {isOpen && <button onClick={() => cancel(s.id)} className="text-red-600 shrink-0">Cancel</button>}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </main>
    </div>
  );
}

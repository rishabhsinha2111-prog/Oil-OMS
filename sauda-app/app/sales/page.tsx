"use client";

import { useEffect, useMemo, useState } from "react";
import AppHeader from "@/app/components/AppHeader";

type Sauda = {
  id: number; party_name: string; item_name: string; item_category: string | null;
  qty: string; lifted_qty: string; rate: string; booking_date: string; expiry_date: string | null; status: string;
};

const nf = new Intl.NumberFormat("en-IN");
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dmon = (d: string | null) => (d ? `${Number(d.slice(8, 10))}-${MON[Number(d.slice(5, 7)) - 1]}` : "");
const todayIST = () => new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
const daysLeft = (exp: string | null) =>
  exp ? Math.round((Date.parse(exp.slice(0, 10)) - Date.parse(todayIST())) / 86400000) : 999;
const money = (v: number, dec = 0) => `₹${v.toLocaleString("en-IN", { minimumFractionDigits: dec, maximumFractionDigits: dec })}`;

export default function SalesHome() {
  const [list, setList] = useState<Sauda[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [chip, setChip] = useState<"" | "expiring" | "expired">("");
  const [party, setParty] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState<"open" | "all" | "closed" | "cancelled">("open");

  function load() {
    fetch("/api/sales-sauda").then((r) => r.json()).then((j) => { setList(Array.isArray(j) ? j : []); setLoaded(true); });
  }
  useEffect(load, []);

  const pend = (s: Sauda) => Number(s.qty) - Number(s.lifted_qty || 0);
  const isOpen = (s: Sauda) => s.status === "booked" && pend(s) > 0;
  const open = list.filter(isOpen);
  const nExpiring = open.filter((s) => daysLeft(s.expiry_date) >= 0 && daysLeft(s.expiry_date) <= 7).length;
  const nExpired = open.filter((s) => daysLeft(s.expiry_date) < 0).length;

  const shown = useMemo(() => {
    let b = list;
    if (status === "open") b = b.filter(isOpen);
    else if (status === "closed") b = b.filter((s) => s.status === "closed");
    else if (status === "cancelled") b = b.filter((s) => s.status === "cancelled");
    if (chip === "expiring") b = b.filter((s) => isOpen(s) && daysLeft(s.expiry_date) >= 0 && daysLeft(s.expiry_date) <= 7);
    if (chip === "expired") b = b.filter((s) => isOpen(s) && daysLeft(s.expiry_date) < 0);
    if (party) b = b.filter((s) => s.party_name === party);
    if (category) b = b.filter((s) => s.item_category === category);
    return b;
  }, [list, status, chip, party, category]);

  const parties = Array.from(new Set(list.map((s) => s.party_name))).sort();
  const categories = Array.from(new Set(list.map((s) => s.item_category).filter(Boolean))) as string[];

  // One card per party + product
  const cards = useMemo(() => {
    const m = new Map<string, { party: string; item: string; rows: Sauda[] }>();
    for (const s of shown) {
      const k = s.party_name + "||" + s.item_name;
      if (!m.has(k)) m.set(k, { party: s.party_name, item: s.item_name, rows: [] });
      m.get(k)!.rows.push(s);
    }
    return Array.from(m.values()).sort((a, b) => a.party.localeCompare(b.party) || a.item.localeCompare(b.item));
  }, [shown]);

  const pill = (active: boolean, tone: string) =>
    `rounded-full border px-3 py-1 text-xs font-semibold ${tone} ${active ? "ring-2 ring-[#0f2942]/40" : ""}`;
  const sel = "border border-slate-300 border-dashed rounded-lg px-2 py-2 text-sm bg-white text-slate-900 flex-1 min-w-0";

  return (
    <div className="min-h-screen bg-slate-100">
      <AppHeader subtitle="My saudas" />
      <main className="max-w-md mx-auto p-4 space-y-3">
        <a href="/sales/new" className="block text-center bg-[#0f2942] text-white rounded-xl px-3 py-3 text-sm font-semibold">+ New sauda</a>

        <div className="flex gap-2 flex-wrap">
          <button onClick={() => { setChip(""); setStatus("open"); }} className={pill(chip === "" && status === "open", "bg-white border-slate-300 text-slate-900")}>Open {open.length}</button>
          <button onClick={() => { setChip(chip === "expiring" ? "" : "expiring"); setStatus("open"); }} className={pill(chip === "expiring", "bg-amber-50 border-amber-300 text-amber-800")}>Expiring in 7 days {nExpiring}</button>
          <button onClick={() => { setChip(chip === "expired" ? "" : "expired"); setStatus("open"); }} className={pill(chip === "expired", "bg-red-50 border-red-300 text-red-700")}>Expired {nExpired}</button>
        </div>

        <div className="flex gap-2">
          <select className={sel} value={party} onChange={(e) => setParty(e.target.value)}>
            <option value="">Party</option>
            {parties.map((p) => <option key={p}>{p}</option>)}
          </select>
          <select className={sel} value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">Category</option>
            {categories.map((c) => <option key={c}>{c}</option>)}
          </select>
          <select className={sel} value={status} onChange={(e) => { setStatus(e.target.value as any); setChip(""); }}>
            <option value="open">Status: Open</option>
            <option value="all">All</option>
            <option value="closed">Closed</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>

        {!loaded && <p className="text-sm text-slate-500">Loading…</p>}
        {loaded && cards.length === 0 && <p className="text-sm text-slate-500 py-6 text-center">Nothing here.</p>}

        {cards.map((c) => {
          const sold = c.rows.reduce((a, s) => a + Number(s.qty), 0);
          const lifted = c.rows.reduce((a, s) => a + Number(s.lifted_qty || 0), 0);
          const avg = sold ? c.rows.reduce((a, s) => a + Number(s.qty) * Number(s.rate), 0) / sold : 0;
          const openRows = c.rows.filter(isOpen);
          const expiredRows = openRows.filter((s) => daysLeft(s.expiry_date) < 0);
          const allExpired = openRows.length > 0 && expiredRows.length === openRows.length;
          const dispatchUrl = `/sales/dispatch?party=${encodeURIComponent(c.party)}&item=${encodeURIComponent(c.item)}`;
          const histId = (expiredRows[0] ?? openRows[0] ?? c.rows[0]).id;
          return (
            <div key={c.party + c.item} className={`rounded-xl border p-3 ${allExpired ? "bg-red-50 border-red-200" : "bg-white border-slate-200"}`}>
              <div className="font-semibold text-slate-900">{c.party}</div>
              <div className="text-sm text-slate-600">{c.item}</div>
              <div className="mt-2 space-y-1 text-sm">
                <div className="flex justify-between text-slate-600"><span>Sold</span><b className="text-slate-900">{nf.format(sold)}</b></div>
                <div className="flex justify-between text-slate-600"><span>Avg sale rate</span><b className="text-slate-900">{money(avg, 2)}</b></div>
                <div className="flex justify-between text-slate-600"><span>Lifted / Pending</span><b className="text-slate-900">{nf.format(lifted)} / {nf.format(sold - lifted)}</b></div>
              </div>
              <div className="border-t border-dashed border-slate-300 mt-2 pt-2 space-y-1">
                {c.rows.map((s) => {
                  const d = daysLeft(s.expiry_date);
                  return (
                    <a key={s.id} href={`/sales/${s.id}`} className="flex justify-between text-xs text-slate-700">
                      <span>{dmon(s.booking_date)} @ {money(Number(s.rate))}</span>
                      <span>
                        {nf.format(Number(s.qty))} · lifted {nf.format(Number(s.lifted_qty || 0))} ·{" "}
                        {s.status === "cancelled" ? "cancelled" : s.status === "closed" ? "closed" :
                          d < 0 ? <span className="text-red-600 font-semibold">Expired {dmon(s.expiry_date)} · {-d} days</span> : `exp ${dmon(s.expiry_date)}`}
                      </span>
                    </a>
                  );
                })}
              </div>
              {openRows.length > 0 && (
                <div className="grid grid-cols-2 gap-2 mt-3">
                  <a href={dispatchUrl} className={`text-center rounded-lg py-2 text-sm font-semibold ${allExpired ? "bg-white border border-[#0f2942] text-[#0f2942]" : "bg-[#0f2942] text-white"}`}>Confirm dispatch</a>
                  {allExpired
                    ? <a href={`/sales/${histId}`} className="text-center rounded-lg py-2 text-sm font-semibold bg-white border border-red-300 text-red-700">Close / cancel</a>
                    : <a href={`/sales/${histId}`} className="text-center rounded-lg py-2 text-sm font-semibold bg-white border border-[#0f2942] text-[#0f2942]">History</a>}
                </div>
              )}
              {openRows.length === 0 && (
                <a href={`/sales/${histId}`} className="block text-center rounded-lg py-2 text-sm font-semibold bg-white border border-[#0f2942] text-[#0f2942] mt-3">History</a>
              )}
            </div>
          );
        })}
      </main>
    </div>
  );
}

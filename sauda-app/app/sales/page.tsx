"use client";

import { useEffect, useMemo, useState } from "react";
import AppHeader from "@/app/components/AppHeader";
import SearchSelect from "@/app/components/SearchSelect";

type Sauda = {
  id: number; party_name: string; item_name: string; item_category: string | null;
  qty: string; lifted_qty: string; requested_qty: string; rate: string; booking_date: string;
  expiry_date: string | null; status: string; approval_status: string; reject_reason: string | null;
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
  const [chip, setChip] = useState<"" | "expiring" | "expired" | "awaiting">("");
  const [party, setParty] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState<"open" | "all" | "closed" | "cancelled">("open");

  function load() {
    fetch("/api/sales-sauda").then((r) => r.json()).then((j) => { setList(Array.isArray(j) ? j : []); setLoaded(true); });
  }
  useEffect(load, []);

  async function cancelSauda(id: number) {
    const reason = prompt("Reason for cancelling this sauda? Any quantity not yet lifted is cancelled.");
    if (!reason || !reason.trim()) return;
    const r = await fetch(`/api/sales-sauda/${id}/cancel`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reason }) });
    if (!r.ok) { const j = await r.json().catch(() => ({})); alert(j.error || "Could not cancel"); }
    load();
  }

  const pend = (s: Sauda) => Number(s.qty) - Number(s.lifted_qty || 0);
  const approved = (s: Sauda) => s.approval_status === "approved";
  const isOpen = (s: Sauda) => approved(s) && s.status === "booked" && pend(s) > 0;
  const isAwaiting = (s: Sauda) => s.approval_status === "pending" && s.status === "booked";
  const open = list.filter(isOpen);
  const nExpiring = open.filter((s) => daysLeft(s.expiry_date) >= 0 && daysLeft(s.expiry_date) <= 7).length;
  const nExpired = open.filter((s) => daysLeft(s.expiry_date) < 0).length;
  const nAwaiting = list.filter(isAwaiting).length;

  const shown = useMemo(() => {
    let b = list;
    if (chip === "awaiting") b = b.filter(isAwaiting);
    else if (chip === "expiring") b = b.filter((s) => isOpen(s) && daysLeft(s.expiry_date) >= 0 && daysLeft(s.expiry_date) <= 7);
    else if (chip === "expired") b = b.filter((s) => isOpen(s) && daysLeft(s.expiry_date) < 0);
    else if (status === "open") b = b.filter(isOpen);
    else if (status === "closed") b = b.filter((s) => s.status === "closed");
    else if (status === "cancelled") b = b.filter((s) => s.status === "cancelled");
    if (party) b = b.filter((s) => s.party_name === party);
    if (category) b = b.filter((s) => s.item_category === category);
    return b;
  }, [list, status, chip, party, category]);

  const parties = Array.from(new Set(list.map((s) => s.party_name))).sort();
  const categories = Array.from(new Set(list.map((s) => s.item_category).filter(Boolean))) as string[];

  // One card per party, with every product inside it
  const cards = useMemo(() => {
    const m = new Map<string, Map<string, Sauda[]>>();
    for (const s of shown) {
      if (!m.has(s.party_name)) m.set(s.party_name, new Map());
      const pm = m.get(s.party_name)!;
      if (!pm.has(s.item_name)) pm.set(s.item_name, []);
      pm.get(s.item_name)!.push(s);
    }
    return Array.from(m.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [shown]);

  const pill = (active: boolean, tone: string) =>
    `rounded-full border px-3 py-1 text-xs font-semibold ${tone} ${active ? "ring-2 ring-[#0f2942]/40" : ""}`;

  return (
    <div className="min-h-screen bg-slate-100">
      <AppHeader subtitle="My saudas" />
      <main className="max-w-md mx-auto p-4 space-y-3">
        <a href="/sales/new" className="block text-center bg-[#0f2942] text-white rounded-xl px-3 py-3 text-sm font-semibold">+ New sauda</a>

        <div className="flex gap-2 flex-wrap">
          <button onClick={() => { setChip(""); setStatus("open"); }} className={pill(chip === "" && status === "open", "bg-white border-slate-300 text-slate-900")}>Open {open.length}</button>
          <button onClick={() => setChip(chip === "expiring" ? "" : "expiring")} className={pill(chip === "expiring", "bg-amber-50 border-amber-300 text-amber-800")}>Expiring in 7 days {nExpiring}</button>
          <button onClick={() => setChip(chip === "expired" ? "" : "expired")} className={pill(chip === "expired", "bg-red-50 border-red-300 text-red-700")}>Expired {nExpired}</button>
          <button onClick={() => setChip(chip === "awaiting" ? "" : "awaiting")} className={pill(chip === "awaiting", "bg-sky-50 border-sky-300 text-sky-800")}>Awaiting approval {nAwaiting}</button>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <SearchSelect value={party} onChange={setParty} allLabel="All parties" placeholder="Party" options={parties.map((p) => ({ value: p, label: p }))} />
          <SearchSelect value={category} onChange={setCategory} allLabel="All categories" placeholder="Category" options={categories.map((c) => ({ value: c, label: c }))} />
          <select className="border border-slate-300 rounded-lg px-2 py-2 text-sm bg-white text-slate-900" value={status} onChange={(e) => { setStatus(e.target.value as any); setChip(""); }}>
            <option value="open">Status: Open</option>
            <option value="all">All</option>
            <option value="closed">Closed</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>

        {!loaded && <p className="text-sm text-slate-500">Loading…</p>}
        {loaded && cards.length === 0 && <p className="text-sm text-slate-500 py-6 text-center">Nothing here.</p>}

        {cards.map(([partyName, products]) => {
          const all = Array.from(products.values()).flat();
          const openRows = all.filter(isOpen);
          const allExpired = openRows.length > 0 && openRows.every((s) => daysLeft(s.expiry_date) < 0);
          return (
            <div key={partyName} className={`rounded-xl border p-3 ${allExpired ? "bg-red-50 border-red-200" : "bg-white border-slate-200"}`}>
              <div className="font-semibold text-slate-900">{partyName}</div>
              {Array.from(products.entries()).map(([item, rows]) => {
                const sold = rows.reduce((a, s) => a + Number(s.qty), 0);
                const lifted = rows.reduce((a, s) => a + Number(s.lifted_qty || 0), 0);
                const requested = rows.reduce((a, s) => a + Number(s.requested_qty || 0), 0);
                const avg = sold ? rows.reduce((a, s) => a + Number(s.qty) * Number(s.rate), 0) / sold : 0;
                const histId = (rows.find((s) => daysLeft(s.expiry_date) < 0 && isOpen(s)) ?? rows[0]).id;
                return (
                  <div key={item} className="mt-3 border-t border-slate-200 pt-2">
                    <div className="flex justify-between gap-2">
                      <div className="text-sm text-slate-700">{item}</div>
                      <a href={`/sales/${histId}`} className="text-xs font-semibold text-[#0f2942] shrink-0">History ›</a>
                    </div>
                    <div className="mt-1 space-y-0.5 text-sm">
                      <div className="flex justify-between text-slate-600"><span>Sold</span><b className="text-slate-900">{nf.format(sold)}</b></div>
                      <div className="flex justify-between text-slate-600"><span>Avg sale rate</span><b className="text-slate-900">{money(avg, 2)}</b></div>
                      <div className="flex justify-between text-slate-600"><span>Lifted / Pending</span><b className="text-slate-900">{nf.format(lifted)} / {nf.format(sold - lifted)}</b></div>
                      {requested > 0 && <div className="flex justify-between text-amber-700"><span>In dispatch requests</span><b>{nf.format(requested)}</b></div>}
                    </div>
                    <div className="border-t border-dashed border-slate-300 mt-2 pt-1.5 space-y-1">
                      {rows.map((s) => {
                        const d = daysLeft(s.expiry_date);
                        return (
                          <div key={s.id} className="flex items-center justify-between gap-2 text-xs text-slate-700">
                          <a href={`/sales/${s.id}`} className="flex-1 flex justify-between gap-2 min-w-0">
                            <span>{dmon(s.booking_date.slice(0, 10))} @ {money(Number(s.rate))}</span>
                            <span>
                              {nf.format(Number(s.qty))} · lifted {nf.format(Number(s.lifted_qty || 0))} ·{" "}
                              {s.approval_status === "pending" ? <span className="text-sky-700 font-semibold">awaiting approval</span>
                                : s.approval_status === "rejected" ? <span className="text-red-600 font-semibold">rejected{s.reject_reason ? `: ${s.reject_reason}` : ""}</span>
                                : s.status === "cancelled" ? "cancelled" : s.status === "closed" ? "closed" :
                                d < 0 ? <span className="text-red-600 font-semibold">Expired {dmon(s.expiry_date)} · {-d} days</span> : `exp ${dmon(s.expiry_date)}`}
                            </span>
                          </a>
                          {s.status === "booked" && Number(s.qty) - Number(s.lifted_qty || 0) > 0 && (
                            <button onClick={() => cancelSauda(s.id)} className="text-red-600 font-semibold shrink-0">Cancel</button>
                          )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
              {openRows.length > 0 && (
                <a href={`/sales/dispatch?party=${encodeURIComponent(partyName)}`}
                  className={`block text-center rounded-lg py-2 mt-3 text-sm font-semibold ${allExpired ? "bg-white border border-[#0f2942] text-[#0f2942]" : "bg-[#0f2942] text-white"}`}>
                  Confirm dispatch
                </a>
              )}
            </div>
          );
        })}
      </main>
    </div>
  );
}

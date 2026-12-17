"use client";

import { useEffect, useState } from "react";
import AppHeader from "@/app/components/AppHeader";
import SearchSelect from "@/app/components/SearchSelect";

type Company = { id: number; name: string };
type Item = { id: number; name: string; company_id: number; category: string | null };
type Sauda = {
  id: number;
  company_name: string;
  item_name: string;
  qty: string;
  dispatched_qty: string;
  remaining_qty: string;
  rate: string;
  location: string;
  status: string;
  booking_date: string;
  expiry_date: string;
};

export default function PurchasePage() {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [list, setList] = useState<Sauda[]>([]);

  const [companyId, setCompanyId] = useState("");
  const [category, setCategory] = useState("");
  const [itemId, setItemId] = useState("");
  const [qty, setQty] = useState("");
  const [rate, setRate] = useState("");
  const [paymentTerms, setPaymentTerms] = useState("7 day");
  const [liftingDays, setLiftingDays] = useState("21");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/companies").then((r) => r.json()).then(setCompanies);
    refreshList();
  }, []);

  useEffect(() => {
    if (!companyId) {
      setItems([]);
      return;
    }
    fetch(`/api/items?company_id=${companyId}`).then((r) => r.json()).then(setItems);
    setItemId("");
    setCategory("");
  }, [companyId]);

  const categories = Array.from(new Set(items.map((i) => i.category).filter(Boolean))) as string[];
  const filteredItems = category ? items.filter((i) => i.category === category) : items;

  function refreshList() {
    fetch("/api/purchase-sauda").then((r) => r.json()).then(setList);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!companyId || !itemId || !qty || !rate) {
      setError("Fill company, item, quantity and rate");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/purchase-sauda", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_id: Number(companyId),
          item_id: Number(itemId),
          qty: Number(qty),
          rate: Number(rate),
          payment_terms: paymentTerms,
          lifting_days: Number(liftingDays),
          notes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not save");
        return;
      }
      setQty("");
      setRate("");
      setNotes("");
      refreshList();
    } catch {
      setError("Could not reach the server — check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-100">
      <AppHeader subtitle="Purchase sauda" />
      <main className="max-w-2xl mx-auto p-4 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Purchase sauda</h1>
          <p className="text-sm text-slate-500">Booked against client companies</p>
        </div>
        <a href="/dispatch-upload" className="bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap text-slate-700 hover:bg-slate-50 transition-colors">
          Upload dispatch
        </a>
        <a href="/dispatch-requests" className="bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap text-slate-700 hover:bg-slate-50 transition-colors">
          Dispatch requests
        </a>
        <a href="/warehouse-stock" className="bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap text-slate-700 hover:bg-slate-50 transition-colors">
          Warehouse stock
        </a>
        <a href="/stock-upload" className="bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap text-slate-700 hover:bg-slate-50 transition-colors">
          Upload stock
        </a>
        <a href="/indent" target="_blank" rel="noopener noreferrer" className="bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap text-slate-700 hover:bg-slate-50 transition-colors">
          Indent sauda
        </a>
      </div>

      <form onSubmit={handleSubmit} className="bg-white border border-gray-200 rounded-xl p-4 space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-sm text-gray-600">Client company</label>
            <SearchSelect className="mt-1" value={companyId} onChange={setCompanyId} placeholder="Select" options={companies.map((c) => ({ value: String(c.id), label: c.name }))} />
          </div>
          <div>
            <label className="text-sm text-gray-600">Category</label>
            <SearchSelect className="mt-1" value={category} onChange={(v) => { setCategory(v); setItemId(""); }} disabled={!companyId} allLabel="All categories" placeholder="All categories" options={categories.map((c) => ({ value: c, label: c }))} />
          </div>
          <div>
            <label className="text-sm text-gray-600">Item</label>
            <SearchSelect className="mt-1" value={itemId} onChange={setItemId} disabled={!companyId} placeholder="Select" options={filteredItems.map((i) => ({ value: String(i.id), label: i.name }))} />
          </div>
          <div>
            <label className="text-sm text-gray-600">Quantity</label>
            <input type="number" className="w-full bg-white text-slate-900 border border-slate-300 rounded-lg px-2.5 py-2 mt-1 focus:outline-none focus:ring-2 focus:ring-[#0f2942]/20 focus:border-[#0f2942]" value={qty} onChange={(e) => setQty(e.target.value)} />
          </div>
          <div>
            <label className="text-sm text-gray-600">Rate</label>
            <input type="number" className="w-full bg-white text-slate-900 border border-slate-300 rounded-lg px-2.5 py-2 mt-1 focus:outline-none focus:ring-2 focus:ring-[#0f2942]/20 focus:border-[#0f2942]" value={rate} onChange={(e) => setRate(e.target.value)} />
          </div>
          <div>
            <label className="text-sm text-gray-600">Payment terms</label>
            <input className="w-full bg-white text-slate-900 border border-slate-300 rounded-lg px-2.5 py-2 mt-1 focus:outline-none focus:ring-2 focus:ring-[#0f2942]/20 focus:border-[#0f2942]" value={paymentTerms} onChange={(e) => setPaymentTerms(e.target.value)} />
          </div>
          <div>
            <label className="text-sm text-gray-600">Lifting window (days)</label>
            <select className="w-full bg-white text-slate-900 border border-slate-300 rounded-lg px-2.5 py-2 mt-1 focus:outline-none focus:ring-2 focus:ring-[#0f2942]/20 focus:border-[#0f2942]" value={liftingDays} onChange={(e) => setLiftingDays(e.target.value)}>
              <option value="21">21 days</option>
              <option value="30">30 days</option>
            </select>
          </div>
        </div>
        <div>
          <label className="text-sm text-gray-600">Notes</label>
          <input className="w-full bg-white text-slate-900 border border-slate-300 rounded-lg px-2.5 py-2 mt-1 focus:outline-none focus:ring-2 focus:ring-[#0f2942]/20 focus:border-[#0f2942]" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}

        <button disabled={saving} className="w-full bg-[#0f2942] text-white rounded-lg py-2.5 font-medium hover:bg-[#16385a] transition-colors disabled:opacity-50">
          {saving ? "Booking..." : "Book purchase sauda"}
        </button>
      </form>

      <div>
        <h2 className="text-sm font-medium text-gray-600 mb-2">Recent bookings (each row is one tranche)</h2>
        <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead className="text-gray-500 text-left">
              <tr>
                <th className="p-2">Company</th>
                <th className="p-2">Item</th>
                <th className="p-2">Rate</th>
                <th className="p-2">Booked</th>
                <th className="p-2">Remaining</th>
                <th className="p-2">Expiry</th>
                <th className="p-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {list.map((s) => {
                const daysLeft = Math.ceil((new Date(s.expiry_date).getTime() - Date.now()) / 86400000);
                const expiringSoon = daysLeft <= 3 && daysLeft >= 0 && Number(s.remaining_qty) > 0;
                const expired = daysLeft < 0 && Number(s.remaining_qty) > 0;
                return (
                  <tr key={s.id} className="border-t border-gray-100">
                    <td className="p-2">{s.company_name}</td>
                    <td className="p-2">{s.item_name}</td>
                    <td className="p-2">₹{s.rate}</td>
                    <td className="p-2">{s.qty}</td>
                    <td className="p-2 font-medium">{s.remaining_qty}</td>
                    <td className={`p-2 ${expiringSoon || expired ? "text-red-600 font-medium" : ""}`}>
                      {s.expiry_date?.slice(0, 10)}
                    </td>
                    <td className="p-2">{s.status}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      </main>
    </div>
  );
}

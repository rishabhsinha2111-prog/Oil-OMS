"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import SalesShell from "@/app/components/SalesShell";
import SearchSelect from "@/app/components/SearchSelect";

type Party = { id: number; name: string; location: string; status: string };
type Item = { id: number; name: string; category: string | null; report_product_id?: number | null };
type Rates = Record<number, Record<string, { rate: number }>>;
type Stock = Record<number, { by: Record<string, number>; ddTransit: number }>;
const WH = ["DD", "Jejuri", "Nagpur", "Mumbai"];
const todayIST = () => new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
const nf = new Intl.NumberFormat("en-IN");

export default function NewSaudaPage() {
  const router = useRouter();
  const [parties, setParties] = useState<Party[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [rates, setRates] = useState<Rates>({});
  const [stock, setStock] = useState<Stock>({});
  const [partyId, setPartyId] = useState("");
  const [newParty, setNewParty] = useState(false);
  const [newPartyName, setNewPartyName] = useState("");
  const [search, setSearch] = useState("");
  const [cat, setCat] = useState("");
  const [qty, setQty] = useState<Record<number, string>>({});
  const [rate, setRate] = useState<Record<number, string>>({});
  const [listRate, setListRate] = useState<Record<number, number>>({});
  const [terms, setTerms] = useState("7 day");
  const [location, setLocation] = useState("");
  const [date, setDate] = useState(todayIST());
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/parties").then((r) => r.json()).then((j) => setParties(Array.isArray(j) ? j : []));
    // Reps book finished goods of the client company (SIKOF), not labels or packaging.
    fetch("/api/companies").then((r) => r.json()).then(async (cs: any[]) => {
      const c = (Array.isArray(cs) ? cs : []).find((x) => String(x.name).toUpperCase() === "SIKOF");
      const r = await fetch(c ? `/api/items?company_id=${c.id}` : "/api/items");
      const j = await r.json();
      // Only finished goods that are on the report (labels, tape and packaging are not sold).
      setItems((Array.isArray(j) ? j : []).filter((x: Item) => x.report_product_id));
    });
    fetch("/api/pricelist").then((r) => r.json()).then((j) => { const m: Rates = {}; for (const r of j.rows ?? []) m[r.id] = r.rates; setRates(m); }).catch(() => {});
    fetch("/api/warehouse-stock").then((r) => r.json()).then((j) => { const m: Stock = {}; for (const r of j.rows ?? []) m[r.id] = { by: r.by, ddTransit: r.ddTransit }; setStock(m); }).catch(() => {});
  }, []);

  const cats = useMemo(() => Array.from(new Set(items.map((i) => i.category).filter(Boolean))) as string[], [items]);
  const shown = useMemo(() => {
    const t = search.trim().toLowerCase();
    return items.filter((i) => (!cat || i.category === cat) && (!t || i.name.toLowerCase().includes(t)));
  }, [items, cat, search]);

  const lines = items.filter((i) => Number(qty[i.id]) > 0);
  const totalUnits = lines.reduce((a, i) => a + Number(qty[i.id]), 0);
  // Rates from today's price list fill in by themselves (first warehouse that has one). The rep can edit them.
  useEffect(() => {
    const r: Record<number, string> = {}, l: Record<number, number> = {};
    for (const i of items) {
      const pr = i.report_product_id ? rates[i.report_product_id] : undefined;
      const w = pr ? ["Jejuri", "Mumbai", "Nagpur", "DD"].find((x) => pr[x]) : undefined;
      if (pr && w) { r[i.id] = String(pr[w].rate); l[i.id] = pr[w].rate; }
    }
    setRate((old) => ({ ...r, ...old }));
    setListRate((old) => ({ ...l, ...old }));
    // eslint-disable-next-line
  }, [rates, items]);

  const setQ = (id: number, v: number) => setQty({ ...qty, [id]: v > 0 ? String(v) : "" });

  async function book() {
    setError(""); setOk("");
    if (!newParty && !partyId) { setError("Select the party first"); return; }
    if (newParty && !newPartyName.trim()) { setError("Enter the new party's name"); return; }
    if (lines.length === 0) { setError("Enter a quantity on at least one product"); return; }
    const missing = lines.find((i) => !(Number(rate[i.id]) > 0));
    if (missing) { setError(`Enter a rate for ${missing.name}`); return; }

    setSaving(true);
    try {
      let pid = partyId;
      if (newParty) {
        const r = await fetch("/api/parties", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: newPartyName.trim(), location }) });
        const j = await r.json();
        if (!r.ok) { setError(j.error || "Could not add party"); return; }
        pid = String(j.id);
      }
      const failed: string[] = [];
      for (const i of lines) {
        const r = await fetch("/api/sales-sauda", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ party_id: Number(pid), item_id: i.id, qty: Number(qty[i.id]), rate: Number(rate[i.id]), payment_terms: terms, booking_date: date, location, list_rate: listRate[i.id] ?? null }),
        });
        if (!r.ok) { const j = await r.json().catch(() => ({})); failed.push(`${i.name}: ${j.error || "not saved"}`); }
      }
      if (failed.length) {
        setError(`Some products were not booked: ${failed.join("; ")}`);
        const left = items.filter((i) => failed.some((f) => f.startsWith(i.name + ":")));
        setQty(Object.fromEntries(left.map((i) => [i.id, qty[i.id]])));
        return;
      }
      router.push("/sales");
      router.refresh();
    } finally { setSaving(false); }
  }

  const field = "w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white text-slate-900";
  return (
    <SalesShell active="new" note="You book saudas at your own rates. They go to admin for approval, then appear in My saudas. Stock and price list are for information only.">
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="text-xs font-semibold tracking-wide text-slate-500">PARTY</div>
        {!newParty ? (
          <SearchSelect value={partyId} onChange={setPartyId} placeholder="Select party…"
            options={parties.map((p) => ({ value: String(p.id), label: `${p.name}${p.location ? ` - ${p.location}` : ""}${p.status === "pending_review" ? " (pending review)" : ""}` }))} />
        ) : (
          <input className={field} placeholder="New party name (goes to admin for review)" value={newPartyName} onChange={(e) => setNewPartyName(e.target.value)} />
        )}
        <button type="button" onClick={() => setNewParty(!newParty)} className="text-xs font-semibold text-blue-800">{newParty ? "‹ Pick an existing party" : "+ New party"}</button>
        <div className="grid grid-cols-3 gap-2">
          <label className="text-xs text-slate-500">Date<input type="date" className={field + " mt-1"} value={date} onChange={(e) => setDate(e.target.value)} /></label>
          <label className="text-xs text-slate-500">Payment terms<input className={field + " mt-1"} value={terms} onChange={(e) => setTerms(e.target.value)} /></label>
          <div className="text-xs text-slate-500">Location
            <SearchSelect className="mt-1" value={location} onChange={setLocation} placeholder="Select"
              options={["Pune", "Mumbai", "Nashik", "Kolhapur", "Satara", "Nanded", "Chhatrapati Sambhajinagar", "Goa"].map((l) => ({ value: l, label: l }))} />
          </div>
        </div>
        <div className="text-xs text-slate-500">Lifting window: 45 days from the date, set automatically.</div>
      </div>

      <input className={field + " py-2.5"} placeholder="Search product…" value={search} onChange={(e) => setSearch(e.target.value)} />
      <div className="flex gap-2 overflow-x-auto pb-1">
        {["", ...cats].map((c) => (
          <button key={c || "all"} onClick={() => setCat(c)} className={`shrink-0 rounded-md border px-3 py-1 text-sm ${cat === c ? "border-blue-900 text-blue-900 bg-white font-semibold" : "border-slate-300 text-slate-600 bg-slate-50"}`}>{c || "All"}</button>
        ))}
      </div>

      {shown.map((i) => {
        const pr = i.report_product_id ? rates[i.report_product_id] : undefined;
        const st = i.report_product_id ? stock[i.report_product_id] : undefined;
        const stockLine = st ? WH.slice(1).filter((w) => (st.by[w] ?? 0) !== 0).map((w) => `${w} ${nf.format(st.by[w])}`).join(" · ") : "";
        const q = Number(qty[i.id] || 0);
        return (
          <div key={i.id} className={`bg-white border rounded-xl p-4 ${q > 0 ? "border-blue-900" : "border-slate-200"}`}>
            <div className="font-semibold text-slate-900">{i.name}</div>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm">
              {i.category && <span className="text-xs rounded bg-amber-50 border border-amber-200 text-amber-800 px-2 py-0.5">{i.category}</span>}
              {st ? <span className={`font-semibold ${stockLine ? "text-green-700" : "text-red-600"}`}>{stockLine ? `avail: ${stockLine}` : "no stock"}</span> : null}
              {st && st.ddTransit > 0 && <span className="text-xs text-slate-500">DD in transit {nf.format(st.ddTransit)}</span>}
            </div>
            {pr && Object.keys(pr).length > 0 && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-slate-500">Price list:</span>
                {WH.filter((w) => pr[w]).map((w) => (
                  <button key={w} type="button" onClick={() => { setRate({ ...rate, [i.id]: String(pr[w].rate) }); setListRate({ ...listRate, [i.id]: pr[w].rate }); }}
                    className="rounded-full border border-slate-300 px-2 py-0.5 text-slate-700 hover:bg-slate-50">{w} ₹{pr[w].rate.toLocaleString("en-IN")}</button>
                ))}
              </div>
            )}
            {listRate[i.id] && Number(rate[i.id]) > 0 && Number(rate[i.id]) !== listRate[i.id] && (
              <div className="mt-2 text-xs text-amber-700">List ₹{listRate[i.id].toLocaleString("en-IN")} · your rate ₹{Number(rate[i.id]).toLocaleString("en-IN")} ({Number(rate[i.id]) - listRate[i.id] > 0 ? "+" : ""}{Number(rate[i.id]) - listRate[i.id]}). Admin will see this change on approval.</div>
            )}
            <div className="mt-3 flex items-center justify-between gap-3">
              <label className="text-xs text-slate-500 flex items-center gap-2">Rate ₹
                <input type="number" inputMode="decimal" value={rate[i.id] ?? ""} onChange={(e) => setRate({ ...rate, [i.id]: e.target.value })} className="w-28 border border-slate-300 rounded-lg px-2 py-1.5 text-sm text-right bg-white text-slate-900" />
              </label>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setQ(i.id, q - 1)} disabled={q === 0} className="w-10 h-10 rounded-full bg-slate-100 text-slate-500 text-xl disabled:opacity-50">−</button>
                <input type="number" inputMode="numeric" value={qty[i.id] ?? "0"} onChange={(e) => setQ(i.id, Number(e.target.value))} className="w-16 h-10 text-center border border-slate-300 rounded-lg bg-white text-slate-900" />
                <button type="button" onClick={() => setQ(i.id, q + 1)} className="w-10 h-10 rounded-full border-2 border-blue-900 text-blue-900 text-xl bg-white">+</button>
              </div>
            </div>
          </div>
        );
      })}
      {shown.length === 0 && <p className="text-sm text-slate-500 text-center py-6">No products match.</p>}

      <div className="h-24" />
      <div className="fixed bottom-0 inset-x-0 bg-white border-t border-slate-200 shadow-lg">
        <div className="max-w-3xl mx-auto px-4 py-3 space-y-1">
          {error && <p className="text-xs text-red-600">{error}</p>}
          {ok && <p className="text-xs text-green-700">{ok}</p>}
          <div className="flex items-center justify-between gap-3">
            <div className="text-sm"><b>{lines.length}</b> product{lines.length === 1 ? "" : "s"} · <b>{nf.format(totalUnits)}</b> units</div>
            <button onClick={book} disabled={saving || lines.length === 0} className="bg-[#0f2942] text-white rounded-lg px-6 py-2.5 text-sm font-semibold disabled:opacity-40">{saving ? "Booking…" : "Book sauda"}</button>
          </div>
        </div>
      </div>
    </SalesShell>
  );
}

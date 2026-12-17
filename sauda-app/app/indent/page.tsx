"use client";

import { useEffect, useMemo, useState } from "react";
import AppHeader from "@/app/components/AppHeader";
import SearchSelect from "@/app/components/SearchSelect";
import { boxKg } from "@/lib/weight";

type Company = { id: number; name: string };
type Tranche = { id: number; item_id: number; report_product_id: number | null; item_name: string; rate: string; booking_date: string; expiry_date: string; available_to_indent: string };
type Need = { id: number; party_name: string; item_id: number; report_product_id: number | null; item_name: string; qty: string; rate: string; booking_date: string; to_indent: string };
type Indent = { id: number; item_name: string; party_name: string | null; rate: string; qty: string; status: string; indent_date: string; warehouse: string | null; batch_id: string | null; invoice_no: string | null; vehicle_mt: string | null; received_at: string | null; indent_qty: string | null };
type Sku = { key: string; name: string; tranches: Tranche[]; available: number; kg: number | null; cat: string; rate: number };

const VEHICLES = [10, 17, 21, 25, 30];
const WHS = ["DD", "Jejuri", "Nagpur", "Mumbai"];
const nf = new Intl.NumberFormat("en-IN");
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dmon = (d: string) => `${Number(d.slice(8, 10))}-${MON[Number(d.slice(5, 7)) - 1]}`;

export default function IndentPage() {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [companyId, setCompanyId] = useState("");
  const [tranches, setTranches] = useState<Tranche[]>([]);
  const [needs, setNeeds] = useState<Need[]>([]);
  const [list, setList] = useState<Indent[]>([]);
  const [cats, setCats] = useState<Record<number, string>>({});
  const [vehicle, setVehicle] = useState<number | null>(null);
  const [warehouse, setWarehouse] = useState("");
  const [party, setParty] = useState("");
  const [search, setSearch] = useState("");
  const [cat, setCat] = useState("");
  const [qty, setQty] = useState<Record<string, number>>({});
  const [kgOver, setKgOver] = useState<Record<string, number>>({});
  const [notes, setNotes] = useState("");
  const [inv, setInv] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [saving, setSaving] = useState(false);

  function loadAll(cid = companyId) {
    if (cid) fetch(`/api/purchase-sauda/open?company_id=${cid}`).then((r) => r.json()).then((j) => setTranches(Array.isArray(j) ? j : []));
    fetch("/api/indent-sauda/to-indent").then((r) => r.json()).then((j) => setNeeds(Array.isArray(j) ? j : []));
    fetch("/api/indent-sauda").then((r) => r.json()).then((j) => setList(Array.isArray(j) ? j : []));
  }
  useEffect(() => {
    fetch("/api/companies").then((r) => r.json()).then((cs: Company[]) => {
      setCompanies(cs);
      const sikof = cs.find((c) => c.name.toUpperCase() === "SIKOF") ?? cs[0];
      if (sikof) setCompanyId(String(sikof.id));
    });
    fetch("/api/pricelist").then((r) => r.json()).then((j) => { const m: Record<number, string> = {}; for (const r of j.rows ?? []) m[r.id] = r.category || ""; setCats(m); }).catch(() => {});
  }, []);
  useEffect(() => { loadAll(); /* eslint-disable-next-line */ }, [companyId]);

  const skus: Sku[] = useMemo(() => {
    const m = new Map<string, Tranche[]>();
    for (const t of tranches) { if (!m.has(t.item_name)) m.set(t.item_name, []); m.get(t.item_name)!.push(t); }
    return Array.from(m.entries()).map(([name, ts]) => {
      ts.sort((a, b) => a.booking_date.localeCompare(b.booking_date) || a.id - b.id);
      return { key: name, name, tranches: ts, available: ts.reduce((a, t) => a + Number(t.available_to_indent), 0), kg: kgOver[name] ?? boxKg(name), cat: (ts[0].report_product_id && cats[ts[0].report_product_id]) || "", rate: Number(ts[0].rate) };
    }).sort((a, b) => a.name.localeCompare(b.name));
  }, [tranches, cats, kgOver]);
  const catList = Array.from(new Set(skus.map((s) => s.cat).filter(Boolean)));
  const shown = skus.filter((s) => (!cat || s.cat === cat) && (!search || s.name.toLowerCase().includes(search.toLowerCase())));

  const partyNames = Array.from(new Set(needs.map((n) => n.party_name))).sort();
  const needFor = (s: Sku) => !party ? 0 : needs.filter((n) => n.party_name === party && (n.item_id === s.tranches[0].item_id || (s.tranches[0].report_product_id && n.report_product_id === s.tranches[0].report_product_id))).reduce((a, n) => a + Number(n.to_indent), 0);

  const picked = skus.filter((s) => (qty[s.key] || 0) > 0);
  const totalBoxes = picked.reduce((a, s) => a + qty[s.key], 0);
  const totalKg = picked.reduce((a, s) => a + qty[s.key] * (s.kg ?? 0), 0);
  const unknown = picked.filter((s) => s.kg === null);
  const cap = vehicle ? vehicle * 1000 : 0;
  const pct = cap ? Math.round((totalKg / cap) * 100) : 0;
  const barTone = pct > 110 ? "bg-red-500" : pct >= 90 ? "bg-green-600" : "bg-blue-600";

  const setQ = (s: Sku, v: number) => setQty({ ...qty, [s.key]: v > 0 ? Math.min(v, s.available) : 0 });

  async function submit() {
    setError(""); setOk("");
    if (!vehicle) { setError("Choose the vehicle size first"); return; }
    if (!warehouse) { setError("Choose the warehouse"); return; }
    if (picked.length === 0) { setError("Add a quantity on at least one SKU"); return; }
    // split each SKU over its purchase tranches (oldest first) and over the party's open saudas, if a party is chosen
    const payload: { purchase_sauda_id: number; sales_sauda_id?: number; qty: number }[] = [];
    for (const s of picked) {
      let remaining = qty[s.key];
      const nd = party ? needs.filter((n) => n.party_name === party && (n.item_id === s.tranches[0].item_id || (s.tranches[0].report_product_id && n.report_product_id === s.tranches[0].report_product_id)))
        .map((n) => ({ id: n.id, left: Number(n.to_indent) })).sort((a, b) => a.id - b.id) : [];
      for (const t of s.tranches) {
        if (remaining <= 0) break;
        let take = Math.min(remaining, Number(t.available_to_indent));
        remaining -= take;
        while (take > 0) {
          const n = nd.find((x) => x.left > 0);
          if (n) { const c = Math.min(take, n.left); payload.push({ purchase_sauda_id: t.id, sales_sauda_id: n.id, qty: c }); n.left -= c; take -= c; }
          else { payload.push({ purchase_sauda_id: t.id, qty: take }); take = 0; }
        }
      }
    }
    setSaving(true);
    try {
      const res = await fetch("/api/indent-sauda", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lines: payload, notes, warehouse, vehicle_mt: vehicle }) });
      const data = await res.json();
      if (!res.ok) { setError(data.error || "Could not save"); return; }
      setOk(`Indent placed: ${picked.length} SKU${picked.length > 1 ? "s" : ""}, ${nf.format(totalBoxes)} boxes on a ${vehicle} MT vehicle to ${warehouse}`);
      setQty({}); setNotes(""); window.scrollTo({ top: 0, behavior: "smooth" });
      loadAll();
    } catch { setError("Could not reach the server. Check your connection and try again."); }
    finally { setSaving(false); }
  }

  async function saveInvoice(batch: string) {
    const v = (inv[batch] || "").trim();
    if (!v) return;
    const r = await fetch("/api/indent-sauda/invoice", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ batch_id: batch, invoice_no: v }) });
    if (!r.ok) { const j = await r.json().catch(() => ({})); alert(j.error || "Could not save"); }
    loadAll();
  }
  async function cancelIndent(id: number) {
    if (!confirm("Cancel this indent line? The reserved quantity becomes available again.")) return;
    await fetch(`/api/indent-sauda/${id}/cancel`, { method: "POST" });
    loadAll();
  }

  const chip = (on: boolean) => `rounded-lg border px-3 py-2 text-sm font-semibold ${on ? "bg-white border-blue-900 text-blue-900 shadow-sm" : "bg-slate-50 border-slate-300 text-slate-600"}`;

  return (
    <div className="min-h-screen bg-slate-100 pb-28">
      <AppHeader subtitle="Indent" />
      <main className="max-w-2xl mx-auto p-4 space-y-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
          <div className="text-xs font-semibold tracking-wider text-slate-500">NEW INDENT</div>

          <div>
            <div className="text-xs font-semibold tracking-wider text-slate-500 mb-2">1 · VEHICLE SIZE</div>
            <div className="flex flex-wrap gap-2">{VEHICLES.map((v) => <button key={v} type="button" onClick={() => setVehicle(v)} className={chip(vehicle === v)}>{v} MT</button>)}</div>
          </div>
          <div>
            <div className="text-xs font-semibold tracking-wider text-slate-500 mb-2">2 · WAREHOUSE</div>
            <div className="flex flex-wrap gap-2">{WHS.map((w) => <button key={w} type="button" onClick={() => setWarehouse(w)} className={chip(warehouse === w)}>{w}</button>)}</div>
            <p className="text-xs text-slate-500 mt-1">Jejuri, Mumbai and Nagpur: stock is added when the warehouse confirms what arrived. DD stays in transit until you enter the invoice number.</p>
          </div>
          <div>
            <div className="text-xs font-semibold tracking-wider text-slate-500 mb-2">3 · PARTY <span className="font-normal normal-case tracking-normal">(optional, can be decided later)</span></div>
            <SearchSelect value={party} onChange={setParty} allLabel="No party yet" placeholder="No party yet" options={partyNames.map((p) => ({ value: p, label: p }))} />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex justify-between items-baseline">
            <div className="font-semibold text-slate-900">🚚 Load: {nf.format(Math.round(totalKg))} kg{vehicle ? ` / ${nf.format(cap)} kg` : ""}</div>
            <div className={`font-bold ${pct > 110 ? "text-red-600" : "text-green-700"}`}>{vehicle ? `${pct}%` : ""}</div>
          </div>
          <div className="h-2.5 rounded-full bg-slate-200 mt-2 overflow-hidden"><div className={`h-full ${barTone}`} style={{ width: `${Math.min(pct, 100)}%` }} /></div>
          <p className="text-xs text-slate-500 mt-2">{vehicle ? `Suggested load ${vehicle} MT (±10%): guidance only, any quantity can be submitted.` : "Choose the vehicle size to see the load."} Weight comes from the SKU name (15 KG = 15 kg per box).</p>
          {unknown.length > 0 && <p className="text-xs text-amber-700 mt-1">No weight found in the name for: {unknown.map((u) => u.name).join(", ")}. Not counted in the load.</p>}
        </div>

        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="🔍 Search product…" className="w-full bg-white border border-slate-300 rounded-xl px-4 py-3 text-sm text-slate-900" />
        <div className="flex gap-2 overflow-x-auto pb-1 items-center">
          <div className="w-32 shrink-0"><SearchSelect value={companyId} onChange={(v) => { setCompanyId(v); setQty({}); }} placeholder="Company" options={companies.map((c) => ({ value: String(c.id), label: c.name }))} /></div>
          {["", ...catList].map((c) => <button key={c || "all"} onClick={() => setCat(c)} className={`shrink-0 rounded-md border px-3 py-1 text-sm ${cat === c ? "border-blue-900 text-blue-900 bg-white font-semibold" : "border-slate-300 text-slate-600 bg-slate-50"}`}>{c || "All"}</button>)}
        </div>

        {shown.length === 0 && <p className="text-sm text-slate-500 text-center py-6">No open purchase saudas match.</p>}
        {shown.map((s) => {
          const q = qty[s.key] || 0, need = needFor(s);
          return (
            <div key={s.key} className={`bg-white border rounded-xl p-4 ${q > 0 ? "border-blue-900" : "border-slate-200"}`}>
              <div className="font-semibold text-slate-900">{s.name}</div>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-sm">
                <button type="button" title="Tap to change kg per box" onClick={() => { const v = prompt(`Kg per box for ${s.name}`, String(s.kg ?? "")); if (v && Number(v) > 0) setKgOver({ ...kgOver, [s.key]: Number(v) }); }}
                  className={`text-xs rounded px-2 py-0.5 border ${s.kg === null ? "bg-amber-50 border-amber-300 text-amber-800" : "bg-blue-50 border-blue-100 text-blue-900"}`}>{s.kg === null ? "weight? tap to set" : `${s.kg} kg/box`}</button>
                {s.cat && <span className="text-xs rounded bg-amber-50 border border-amber-200 text-amber-800 px-2 py-0.5">{s.cat}</span>}
                <span className="text-xs text-slate-600">₹{nf.format(s.rate)}{s.tranches.length > 1 ? ` +${s.tranches.length - 1} more rate` : ""}</span>
                <span className="text-xs font-semibold text-green-700">{nf.format(s.available)} available</span>
                {party && need > 0 && <span className="text-xs font-semibold text-blue-800">{party.split(" ")[0]} needs {nf.format(need)}</span>}
              </div>
              <div className="mt-3 flex items-center justify-between gap-3">
                <div className="text-xs text-slate-500">{q > 0 && s.kg !== null ? `${nf.format(Math.round(q * s.kg))} kg` : ""}</div>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => setQ(s, q - 1)} disabled={q === 0} className="w-10 h-10 rounded-full bg-slate-100 text-slate-500 text-xl disabled:opacity-50">−</button>
                  <input type="number" inputMode="numeric" value={q || ""} placeholder="0" onChange={(e) => setQ(s, Number(e.target.value))} className="w-20 h-10 text-center border border-slate-300 rounded-lg bg-white text-slate-900" />
                  <button type="button" onClick={() => setQ(s, q + 1)} className="w-10 h-10 rounded-full border-2 border-blue-900 text-blue-900 text-xl bg-white">+</button>
                </div>
              </div>
            </div>
          );
        })}

        <label className="block text-sm text-slate-600">Notes (optional)
          <input value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full bg-white text-slate-900 border border-slate-300 rounded-lg px-3 py-2 mt-1 text-sm" />
        </label>

        <div>
          <h2 className="text-sm font-medium text-slate-600 mb-2">Recent indents</h2>
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {list.length === 0 && <p className="p-3 text-sm text-slate-500">None yet.</p>}
            {list.slice(0, 60).map((ind) => (
              <div key={ind.id} className="flex items-center justify-between gap-2 px-3 py-2 border-t border-slate-100 first:border-0 text-sm">
                <div className="min-w-0">
                  <div className="text-slate-900 truncate">{ind.party_name ?? "No party"} · {ind.item_name}</div>
                  <div className="text-xs text-slate-500">
                    {dmon(ind.indent_date.slice(0, 10))} · {ind.status}{ind.warehouse ? ` · ${ind.warehouse}` : ""}{ind.vehicle_mt ? ` · ${Number(ind.vehicle_mt)} MT` : ""}
                    {ind.warehouse && ind.warehouse !== "DD" && ind.status !== "cancelled" ? (ind.received_at ? " · received" : " · on the way") : ""}
                    {ind.received_at && ind.indent_qty && Number(ind.indent_qty) !== Number(ind.qty) ? ` (indented ${nf.format(Number(ind.indent_qty))})` : ""}
                    {ind.invoice_no ? ` · Invoice ${ind.invoice_no}` : ""}
                  </div>
                  {ind.warehouse === "DD" && !ind.invoice_no && ind.status !== "cancelled" && ind.batch_id && (
                    <div className="flex gap-1 mt-1">
                      <input value={inv[ind.batch_id] ?? ""} onChange={(e) => setInv({ ...inv, [ind.batch_id as string]: e.target.value })} placeholder="Invoice no. (takes it out of transit)" className="border border-slate-300 rounded px-2 py-1 text-xs w-52 bg-white text-slate-900" />
                      <button onClick={() => saveInvoice(ind.batch_id as string)} className="text-xs bg-emerald-700 text-white rounded px-2">Save</button>
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <b className="tabular-nums">{nf.format(Number(ind.qty))}</b>
                  {ind.status === "pending" && !ind.received_at && <button onClick={() => cancelIndent(ind.id)} className="text-red-600 text-xs">Cancel</button>}
                </div>
              </div>
            ))}
          </div>
        </div>
      </main>

      <div className="fixed bottom-0 inset-x-0 bg-white border-t border-slate-200 shadow-lg">
        <div className="max-w-2xl mx-auto px-4 py-3 space-y-1">
          {error && <p className="text-sm text-red-600">{error}</p>}
          {ok && <p className="text-sm text-emerald-700">{ok}</p>}
          <div className="flex items-center justify-between gap-3">
            <div className="text-sm"><div className="font-semibold text-slate-900">{nf.format(totalBoxes)} boxes · {nf.format(Math.round(totalKg))} kg</div><div className="text-xs text-slate-500">{vehicle ? `${vehicle} MT` : "no vehicle"} · {warehouse || "no warehouse"}{party ? ` · ${party}` : ""}</div></div>
            <button onClick={submit} disabled={saving} className="bg-[#0f2942] text-white rounded-xl px-6 py-3 text-sm font-semibold disabled:opacity-50">{saving ? "Placing…" : "Place indent"}</button>
          </div>
        </div>
      </div>
    </div>
  );
}

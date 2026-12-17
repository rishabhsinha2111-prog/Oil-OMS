"use client";

import { useEffect, useMemo, useState } from "react";
import AppHeader from "@/app/components/AppHeader";
import SearchSelect from "@/app/components/SearchSelect";

type Company = { id: number; name: string };
type Tranche = {
  id: number; item_id: number; report_product_id: number | null; item_name: string;
  rate: string; booking_date: string; expiry_date: string; available_to_indent: string;
};
type Need = {
  id: number; party_name: string; item_id: number; report_product_id: number | null; item_name: string;
  qty: string; rate: string; booking_date: string; to_indent: string;
};
type Indent = {
  id: number; item_name: string; party_name: string | null; rate: string; qty: string;
  status: string; indent_date: string; warehouse: string | null; batch_id: string | null; invoice_no: string | null;
};
type Line = { needId: string; trancheId: string; qty: string };

const nf = new Intl.NumberFormat("en-IN");
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dmon = (d: string) => `${Number(d.slice(8, 10))}-${MON[Number(d.slice(5, 7)) - 1]}`;
const blank = (): Line => ({ needId: "", trancheId: "", qty: "" });

export default function IndentPage() {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [companyId, setCompanyId] = useState("");
  const [tranches, setTranches] = useState<Tranche[]>([]);
  const [needs, setNeeds] = useState<Need[]>([]);
  const [list, setList] = useState<Indent[]>([]);
  const [lines, setLines] = useState<Line[]>([blank()]);
  const [notes, setNotes] = useState("");
  const [warehouse, setWarehouse] = useState("");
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
  }, []);
  useEffect(() => { loadAll(); /* eslint-disable-next-line */ }, [companyId]);

  const needOf = (id: string) => needs.find((n) => String(n.id) === id);
  const needsFor = (t: Tranche | undefined) =>
    t ? needs.filter((n) => n.item_id === t.item_id || (t.report_product_id && n.report_product_id === t.report_product_id)) : [];
  const skus = useMemo(() => {
    const m = new Map<string, Tranche[]>();
    for (const t of tranches) { if (!m.has(t.item_name)) m.set(t.item_name, []); m.get(t.item_name)!.push(t); }
    return Array.from(m.entries());
  }, [tranches]);
  // quantity already used by other rows of this form, so the maxima shown stay honest
  const usedT = (skip: number, tid: string) => lines.reduce((a, l, i) => (i !== skip && l.trancheId === tid ? a + Number(l.qty || 0) : a), 0);
  const usedN = (skip: number, nid: string) => lines.reduce((a, l, i) => (i !== skip && l.needId === nid ? a + Number(l.qty || 0) : a), 0);

  function setLine(i: number, patch: Partial<Line>) {
    setLines((ls) => ls.map((l, k) => {
      if (k !== i) return l;
      const nl = { ...l, ...patch };
      if (patch.trancheId !== undefined && patch.needId === undefined) nl.qty = "";
      if (patch.needId) {
        const need = needOf(nl.needId);
        const t = tranches.find((x) => String(x.id) === nl.trancheId);
        if (need && t) {
          const max = Math.min(Number(need.to_indent) - usedN(i, nl.needId), Number(t.available_to_indent) - usedT(i, nl.trancheId));
          nl.qty = max > 0 ? String(max) : "";
        }
      }
      return nl;
    }));
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(""); setOk("");
    const payload = lines.filter((l) => l.trancheId && l.needId && Number(l.qty) > 0)
      .map((l) => ({ sales_sauda_id: l.needId ? Number(l.needId) : undefined, purchase_sauda_id: Number(l.trancheId), qty: Number(l.qty) }));
    if (payload.length === 0) { setError("Pick a purchase sauda, a party sauda and a quantity on at least one line"); return; }
    if (!warehouse) { setError("Choose the warehouse"); return; }
    setSaving(true);
    try {
      const res = await fetch("/api/indent-sauda", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lines: payload, notes, warehouse }) });
      const data = await res.json();
      if (!res.ok) { setError(data.error || "Could not save"); return; }
      setOk(`Indent placed: ${data.lines} line${data.lines > 1 ? "s" : ""}`);
      setLines([blank()]); setNotes("");
      loadAll();
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
    } finally { setSaving(false); }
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

  const sel = "w-full bg-white text-slate-900 border border-slate-300 rounded-lg px-2 py-2 text-sm mt-1";
  const total = lines.reduce((a, l) => a + Number(l.qty || 0), 0);

  return (
    <div className="min-h-screen bg-slate-100">
      <AppHeader subtitle="Indent" />
      <main className="max-w-2xl mx-auto p-4 space-y-4">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">Indent</h1>
          <p className="text-sm text-slate-500">An indent can only be placed against the open purchase saudas listed below, SKU-wise. One indent can have many lines.</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between mb-2">
            <div className="text-sm font-semibold text-slate-900">Open purchase saudas, SKU-wise</div>
            <div className="w-40">
              <SearchSelect value={companyId} onChange={(v) => { setCompanyId(v); setLines([blank()]); }} placeholder="Company" options={companies.map((c) => ({ value: String(c.id), label: c.name }))} />
            </div>
          </div>
          {skus.length === 0 && <p className="text-sm text-slate-500">No open purchase saudas for this company.</p>}
          {skus.map(([item, ts]) => {
            const toIndent = needs.filter((n) => n.item_name === item || (ts[0].report_product_id && n.report_product_id === ts[0].report_product_id)).reduce((a, n) => a + Number(n.to_indent), 0);
            return (
              <div key={item} className="border-t border-slate-100 first:border-0 py-2">
                <div className="flex justify-between gap-2 text-sm">
                  <span className="font-medium text-slate-900">{item}</span>
                  <span className="text-xs text-slate-500 shrink-0">to indent {nf.format(toIndent)}</span>
                </div>
                {ts.map((t) => (
                  <div key={t.id} className="flex justify-between text-xs text-slate-600 pl-2">
                    <span>{dmon(t.booking_date.slice(0, 10))} @ ₹{Number(t.rate).toLocaleString("en-IN")} · exp {dmon(t.expiry_date.slice(0, 10))}</span>
                    <b className="tabular-nums text-slate-900">{nf.format(Number(t.available_to_indent))} available</b>
                  </div>
                ))}
              </div>
            );
          })}
        </div>

        <form onSubmit={submit} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">

          {lines.map((l, i) => {
            const tr = tranches.find((x) => String(x.id) === l.trancheId);
            return (
              <div key={i} className="border border-slate-200 rounded-xl p-3 space-y-2 bg-slate-50">
                <div className="flex justify-between text-xs text-slate-500">
                  <span>Line {i + 1}</span>
                  {lines.length > 1 && <button type="button" onClick={() => setLines(lines.filter((_, k) => k !== i))} className="text-red-600">Remove</button>}
                </div>
                <div>
                  <div className="text-sm text-slate-600">Purchase sauda (SKU, rate)</div>
                  <SearchSelect className="mt-1" value={l.trancheId} placeholder="Select a purchase sauda" onChange={(v) => setLine(i, { trancheId: v, needId: "" })}
                    options={tranches.map((t) => ({ value: String(t.id), label: `${t.item_name} · ${dmon(t.booking_date.slice(0, 10))} @ ₹${Number(t.rate).toLocaleString("en-IN")}`, hint: `available ${nf.format(Number(t.available_to_indent) - usedT(i, String(t.id)))}` }))} />
                </div>
                <div>
                  <div className="text-sm text-slate-600">Party sauda (sold, not yet indented)</div>
                  <SearchSelect className="mt-1" value={l.needId} disabled={!tr} placeholder={tr ? "Select party" : "Pick the purchase sauda first"} onChange={(v) => setLine(i, { needId: v })}
                    options={needsFor(tr).map((n) => ({ value: String(n.id), label: `${n.party_name} · ${dmon(n.booking_date.slice(0, 10))} @ ₹${Number(n.rate).toLocaleString("en-IN")}`, hint: `${nf.format(Number(n.to_indent) - usedN(i, String(n.id)))} to indent` }))} />
                </div>
                <label className="block text-sm text-slate-600">Quantity
                  <input type="number" min={0} className={sel} value={l.qty} onChange={(e) => setLines(lines.map((x, k) => (k === i ? { ...x, qty: e.target.value } : x)))} />
                </label>
              </div>
            );
          })}

          <button type="button" onClick={() => setLines([...lines, blank()])} className="w-full border border-dashed border-slate-400 rounded-lg py-2 text-sm text-slate-700 bg-white">+ Add line</button>

          <div>
            <div className="text-sm text-slate-600 mb-1">Warehouse</div>
            <div className="grid grid-cols-4 gap-2">
              {["DD", "Jejuri", "Nagpur", "Mumbai"].map((w) => (
                <button type="button" key={w} onClick={() => setWarehouse(w)} className={`rounded-lg border py-2 text-sm font-medium ${warehouse === w ? "bg-[#0f2942] text-white border-[#0f2942]" : "bg-white text-slate-700 border-slate-300"}`}>{w}</button>
              ))}
            </div>
            <p className="text-xs text-slate-500 mt-1">Jejuri, Mumbai and Nagpur add to that warehouse&apos;s stock. DD stays in transit until you enter the invoice number.</p>
          </div>
          <label className="block text-sm text-slate-600">Notes (optional)
            <input className={sel} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </label>
          <div className="flex justify-between text-sm font-semibold text-slate-900"><span>Total on this indent</span><span>{nf.format(total)}</span></div>
          {error && <p className="text-sm text-red-600">{error}</p>}
          {ok && <p className="text-sm text-emerald-700">{ok}</p>}
          <button disabled={saving} className="w-full bg-[#0f2942] text-white rounded-lg py-2.5 text-sm font-semibold disabled:opacity-50">{saving ? "Placing…" : "Place indent"}</button>
        </form>

        <div>
          <h2 className="text-sm font-medium text-slate-600 mb-2">Recent indents</h2>
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {list.length === 0 && <p className="p-3 text-sm text-slate-500">None yet.</p>}
            {list.map((ind) => (
              <div key={ind.id} className="flex items-center justify-between gap-2 px-3 py-2 border-t border-slate-100 first:border-0 text-sm">
                <div className="min-w-0">
                  <div className="text-slate-900 truncate">{ind.party_name ?? "No party"} · {ind.item_name}</div>
                  <div className="text-xs text-slate-500">{dmon(ind.indent_date.slice(0, 10))} · @ ₹{Number(ind.rate).toLocaleString("en-IN")} · {ind.status}{ind.warehouse ? ` · ${ind.warehouse}` : ""}{ind.invoice_no ? ` · Invoice ${ind.invoice_no}` : ""}</div>
                  {ind.warehouse === "DD" && !ind.invoice_no && ind.status !== "cancelled" && ind.batch_id && (
                    <div className="flex gap-1 mt-1">
                      <input value={inv[ind.batch_id] ?? ""} onChange={(e) => setInv({ ...inv, [ind.batch_id as string]: e.target.value })} placeholder="Invoice no. (takes it out of transit)" className="border border-slate-300 rounded px-2 py-1 text-xs w-52 bg-white text-slate-900" />
                      <button onClick={() => saveInvoice(ind.batch_id as string)} className="text-xs bg-emerald-700 text-white rounded px-2">Save</button>
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <b className="tabular-nums">{nf.format(Number(ind.qty))}</b>
                  {ind.status === "pending" && <button onClick={() => cancelIndent(ind.id)} className="text-red-600 text-xs">Cancel</button>}
                </div>
              </div>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}

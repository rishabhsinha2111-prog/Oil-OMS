"use client";

import { useEffect, useState } from "react";
import AppHeader from "@/app/components/AppHeader";

type Sug = { id: number; name: string; location: string | null };
type Un = { name: string; rows: number; suggestions: Sug[]; ambiguous: boolean };
type Prev = { ok: boolean; applied: boolean; rows: number; qty: number; parties: number; adminOwned: number; unmatched: Un[]; errors: string[]; prior: number; error?: string };
type P = { id: number; name: string; location: string | null };

const nf = new Intl.NumberFormat("en-IN");

export default function OldDataPage() {
  const [file, setFile] = useState<File | null>(null);
  const [all, setAll] = useState<P[]>([]);
  const [map, setMap] = useState<Record<string, number>>({});
  const [prev, setPrev] = useState<Prev | null>(null);
  const [replace, setReplace] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState("");

  useEffect(() => { fetch("/api/customers").then((r) => r.json()).then((j) => setAll(j.parties || [])); }, []);

  async function send(apply: boolean, m = map) {
    if (!file || busy) return;
    setBusy(true); setErr(""); setDone("");
    const fd = new FormData();
    fd.append("file", file); fd.append("map", JSON.stringify(m));
    if (apply) fd.append("apply", "1");
    if (replace) fd.append("replace", "1");
    try {
      const r = await fetch("/api/old-data", { method: "POST", body: fd });
      const j = await r.json();
      if (!r.ok) { setErr(j.error || "Upload failed"); return; }
      setPrev(j);
      if (j.applied) { setDone(`Saved: ${nf.format(j.rows)} saudas for ${j.parties} parties.`); setFile(null); }
    } catch { setErr("No connection. Try again."); }
    finally { setBusy(false); }
  }
  function choose(name: string, id: number) {
    const m = { ...map, [name]: id }; setMap(m); send(false, m);
  }
  const label = (p: P) => `${p.name} | ${p.location || "-"} | #${p.id}`;
  function typed(name: string, v: string) {
    const m = /#(\d+)\s*$/.exec(v); if (m) choose(name, Number(m[1]));
  }

  const blocked = !!prev && (prev.errors.length > 0 || prev.unmatched.length > 0 || (prev.prior > 0 && !replace));
  const field = "border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white text-slate-900";
  return (
    <div className="min-h-screen bg-slate-100">
      <AppHeader subtitle="Old data" />
      <main className="max-w-3xl mx-auto p-4 space-y-4">
        <div>
          <a href="/dashboard" className="text-sm text-slate-600">‹ Dashboard</a>
          <h1 className="text-lg font-semibold text-slate-900">Upload old sales saudas</h1>
          <p className="text-sm text-slate-600">Pending sales from the Excel template. They become approved, open saudas under each party&apos;s RSM. Nothing is saved until you press Confirm.</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <input type="file" accept=".xlsx,.xls" onChange={(e) => { setFile(e.target.files?.[0] || null); setPrev(null); setMap({}); setDone(""); }} className="text-sm" />
          <button onClick={() => send(false)} disabled={!file || busy} className="bg-brand text-white rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-40">{busy ? "Checking…" : "Check file"}</button>
        </div>

        {err && <div role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{err}</div>}
        {done && <div className="text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">✓ {done}</div>}

        {prev && !prev.applied && (
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
            <div className="text-sm text-slate-900"><b>{nf.format(prev.rows)}</b> rows ready · <b>{nf.format(prev.qty)}</b> units · <b>{prev.parties}</b> parties</div>
            {prev.adminOwned > 0 && <div className="text-xs text-slate-600">{prev.adminOwned} rows belong to parties whose RSM has no login yet. They are saved under the admin and can be regrouped once the RSM login exists.</div>}

            {prev.errors.length > 0 && (
              <div className="text-sm text-red-700 space-y-0.5">
                <div className="font-semibold">Fix these in the Excel, then check again:</div>
                {prev.errors.slice(0, 25).map((e, i) => <div key={i}>• {e}</div>)}
                {prev.errors.length > 25 && <div>…and {prev.errors.length - 25} more</div>}
              </div>
            )}

            {prev.unmatched.length > 0 && (
              <div className="space-y-3">
                <div className="text-sm font-semibold text-amber-800">{prev.unmatched.length} party name{prev.unmatched.length === 1 ? "" : "s"} not found in the customer master. Pick the right party for each:</div>
                {prev.unmatched.map((u) => (
                  <div key={u.name} className="border border-amber-200 bg-amber-50 rounded-lg p-3 space-y-2">
                    <div className="text-sm text-slate-900 font-medium">{u.name} <span className="text-xs text-slate-600 font-normal">({u.rows} rows){u.ambiguous ? " · several parties have this name" : ""}</span></div>
                    <div className="flex gap-2 flex-wrap">
                      {u.suggestions.map((s) => (
                        <button key={s.id} onClick={() => choose(u.name, s.id)} className="text-xs bg-white border border-slate-300 rounded-full px-3 py-1.5 text-slate-800 hover:bg-slate-50">{s.name}{s.location ? `, ${s.location}` : ""}</button>
                      ))}
                    </div>
                    <input list="old-parties" placeholder="Or search the master and choose…" className={`${field} w-full`} onChange={(e) => typed(u.name, e.target.value)} />
                  </div>
                ))}
                <datalist id="old-parties">{all.map((p) => <option key={p.id} value={label(p)} />)}</datalist>
              </div>
            )}

            {prev.prior > 0 && (
              <label className="flex items-start gap-2 text-sm text-slate-800">
                <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} className="mt-1" />
                <span>Old data was uploaded before ({prev.prior} saudas). Tick to <b>replace</b> it with this file. Only possible while none of them have been dispatched or indented.</span>
              </label>
            )}

            <button onClick={() => send(true)} disabled={blocked || busy || prev.rows === 0} className="bg-emerald-700 text-white rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-40">
              {busy ? "Saving…" : `Confirm and save ${nf.format(prev.rows)} saudas`}
            </button>
            {blocked && <div className="text-xs text-slate-600">Confirm unlocks when every row is clear.</div>}
          </div>
        )}
      </main>
    </div>
  );
}

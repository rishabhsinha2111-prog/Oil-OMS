"use client";

import { useEffect, useMemo, useState } from "react";
import AppHeader from "@/app/components/AppHeader";

type P = { id: number; name: string; location: string | null; status: string; salesman_name: string | null; extra_rsms: string[] };
const norm = (s: string | null) => (s || "").replace(/\s+/g, " ").trim().toLowerCase();

export default function CustomersPage() {
  const [parties, setParties] = useState<P[]>([]);
  const [reps, setReps] = useState<string[]>([]);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"all" | "fix" | "none">("all");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [showMove, setShowMove] = useState(false);
  const [nName, setNName] = useState(""); const [nLoc, setNLoc] = useState(""); const [nRsm, setNRsm] = useState("");
  const [showUp, setShowUp] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [prev, setPrev] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [from, setFrom] = useState(""); const [to, setTo] = useState("");

  function load() {
    fetch("/api/customers").then((r) => r.json()).then((j) => {
      setParties(j.parties || []); setReps(j.reps || []);
    });
  }
  useEffect(load, []);

  const repSet = useMemo(() => new Set(reps.map(norm)), [reps]);
  const orphan = (p: P) => !!norm(p.salesman_name) && !repSet.has(norm(p.salesman_name));
  const unassigned = (p: P) => !norm(p.salesman_name);

  // RSM names in the master that are not a login (for the bulk move)
  const oldNames = useMemo(() => {
    const m = new Map<string, number>();
    parties.forEach((p) => { if (orphan(p)) m.set(p.salesman_name!.trim(), (m.get(p.salesman_name!.trim()) || 0) + 1); });
    return Array.from(m.entries()).sort();
  }, [parties, repSet]);

  const shown = parties.filter((p) => {
    if (filter === "fix" && !orphan(p)) return false;
    if (filter === "none" && !unassigned(p)) return false;
    const t = q.trim().toLowerCase();
    return !t || p.name.toLowerCase().includes(t) || (p.location || "").toLowerCase().includes(t);
  });
  const fixCount = parties.filter(orphan).length;
  const noneCount = parties.filter(unassigned).length;

  async function call(method: string, body: any) {
    setErr(""); setMsg("");
    const r = await fetch("/api/customers", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json();
    if (!r.ok) { setErr(j.error || "Could not save"); return null; }
    return j;
  }
  async function setRsm(p: P, v: string) {
    setParties((ps) => ps.map((x) => (x.id === p.id ? { ...x, salesman_name: v || null } : x)));
    if (await call("PATCH", { id: p.id, salesman_name: v })) setMsg(`${p.name}: RSM set to ${v || "Unassigned"}.`); else load();
  }
  async function setExtra(p: P, list: string[]) {
    setParties((ps) => ps.map((x) => (x.id === p.id ? { ...x, extra_rsms: list } : x)));
    if (!(await call("PATCH", { id: p.id, extra_rsms: list }))) load();
  }
  async function toggle(p: P) {
    if (await call("PATCH", { id: p.id, active: p.status === "inactive" })) load();
  }
  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (await call("POST", { name: nName, location: nLoc, salesman_name: nRsm })) {
      setMsg(`${nName} added.`); setNName(""); setNLoc(""); setNRsm(""); setShowAdd(false); load();
    }
  }
  async function upload(apply: boolean) {
    if (!file) return;
    setBusy(true); setErr(""); setMsg("");
    const fd = new FormData(); fd.append("file", file); if (apply) fd.append("apply", "1");
    const r = await fetch("/api/customers/import", { method: "POST", body: fd });
    const j = await r.json(); setBusy(false);
    if (!r.ok) { setErr(j.error || "Upload failed"); return; }
    setPrev(j);
    if (j.applied) { setMsg(`Done: ${j.update} updated, ${j.add} added.`); setFile(null); setPrev(null); setShowUp(false); load(); }
  }
  async function move() {
    const j = await call("PUT", { from, to });
    if (j) { setMsg(`${j.moved} customers moved from "${from}" to "${to}".`); setFrom(""); setTo(""); load(); }
  }

  const field = "border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white text-slate-900";
  const chip = (on: boolean) => `px-3 py-1.5 rounded-full text-xs border ${on ? "bg-slate-900 text-white border-slate-900" : "bg-white text-slate-700 border-slate-300"}`;
  return (
    <div className="min-h-screen bg-slate-100">
      <AppHeader subtitle="Customers" />
      <main className="max-w-3xl mx-auto p-4 space-y-3">
        <div>
          <a href="/dashboard" className="text-sm text-slate-500">‹ Dashboard</a>
          <h1 className="text-lg font-semibold text-slate-900">Customers ({parties.length})</h1>
        </div>

        <div className="flex gap-2 flex-wrap">
          <button onClick={() => { setShowAdd(!showAdd); setShowMove(false); setShowUp(false); }} className="bg-slate-900 text-white rounded-lg px-3 py-2 text-sm font-medium">+ Add customer</button>
          <button onClick={() => { setShowMove(!showMove); setShowAdd(false); setShowUp(false); }} className="bg-white border border-slate-300 text-slate-700 rounded-lg px-3 py-2 text-sm font-medium">Move all to another RSM</button>
          <a href="/api/customers/export" className="bg-white border border-slate-300 text-slate-700 rounded-lg px-3 py-2 text-sm font-medium">⬇ Download master</a>
          <button onClick={() => { setShowUp(!showUp); setShowAdd(false); setShowMove(false); setPrev(null); }} className="bg-white border border-slate-300 text-slate-700 rounded-lg px-3 py-2 text-sm font-medium">⬆ Upload master</button>
        </div>

        {showUp && (
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="text-sm text-slate-600">Download the master, change the Customer Name, Location, RSM or Status in Excel, then upload it here. A row with no ID is added as a new customer. Nothing is saved until you press Confirm.</div>
            <input type="file" accept=".xlsx,.xls" onChange={(e) => { setFile(e.target.files?.[0] || null); setPrev(null); }} className="text-sm" />
            <button onClick={() => upload(false)} disabled={!file || busy} className="bg-slate-900 text-white rounded-lg px-3 py-2 text-sm font-medium disabled:opacity-40">{busy ? "Checking…" : "Check file"}</button>
            {prev && (
              <div className="text-sm space-y-2">
                <div className="text-slate-900">{prev.update} to update · {prev.add} new · {prev.unchanged} unchanged</div>
                {prev.errors?.length > 0 && (
                  <div className="text-red-600 space-y-0.5">
                    <div className="font-medium">Fix these in the Excel and upload again:</div>
                    {prev.errors.slice(0, 20).map((e: string, i: number) => <div key={i}>{e}</div>)}
                    {prev.errors.length > 20 && <div>…and {prev.errors.length - 20} more</div>}
                  </div>
                )}
                {!prev.errors?.length && (prev.update + prev.add > 0) && (
                  <button onClick={() => upload(true)} disabled={busy} className="bg-emerald-600 text-white rounded-lg px-3 py-2 text-sm font-medium">Confirm and save</button>
                )}
                {!prev.errors?.length && prev.update + prev.add === 0 && <div className="text-slate-500">No changes found in this file.</div>}
              </div>
            )}
          </div>
        )}

        {showAdd && (
          <form onSubmit={add} className="bg-white border border-slate-200 rounded-xl p-4 grid sm:grid-cols-3 gap-3">
            <input className={field} placeholder="Customer name" value={nName} onChange={(e) => setNName(e.target.value)} required />
            <input className={field} placeholder="Location (optional)" value={nLoc} onChange={(e) => setNLoc(e.target.value)} />
            <select className={field} value={nRsm} onChange={(e) => setNRsm(e.target.value)}>
              <option value="">Unassigned</option>
              {reps.map((r) => <option key={r}>{r}</option>)}
            </select>
            <button className="bg-slate-900 text-white rounded-lg px-3 py-2 text-sm font-medium sm:col-span-3">Save customer</button>
          </form>
        )}

        {showMove && (
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
            <div className="text-sm text-slate-600">Moves every customer under the first name to the second. Use this after a user rename.</div>
            <div className="grid sm:grid-cols-3 gap-3">
              <select className={field} value={from} onChange={(e) => setFrom(e.target.value)}>
                <option value="">From (old RSM name)</option>
                {oldNames.map(([n, c]) => <option key={n} value={n}>{n} ({c})</option>)}
              </select>
              <select className={field} value={to} onChange={(e) => setTo(e.target.value)}>
                <option value="">To (login name)</option>
                {reps.map((r) => <option key={r}>{r}</option>)}
              </select>
              <button onClick={move} disabled={!from || !to} className="bg-slate-900 text-white rounded-lg px-3 py-2 text-sm font-medium disabled:opacity-40">Move</button>
            </div>
          </div>
        )}

        <input className={`${field} w-full`} placeholder="Search customer…" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="flex gap-2 flex-wrap">
          <button className={chip(filter === "all")} onClick={() => setFilter("all")}>All</button>
          <button className={chip(filter === "fix")} onClick={() => setFilter("fix")}>RSM not a login ({fixCount})</button>
          <button className={chip(filter === "none")} onClick={() => setFilter("none")}>Unassigned ({noneCount})</button>
        </div>
        {msg && <div className="text-sm text-emerald-700">{msg}</div>}
        {err && <div className="text-sm text-red-600">{err}</div>}

        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {shown.slice(0, 200).map((p) => {
            const off = p.status === "inactive";
            const bad = orphan(p);
            return (
              <div key={p.id} className={`p-3 flex items-center gap-3 flex-wrap ${off ? "opacity-60" : ""}`}>
                <div className="flex-1 min-w-[180px]">
                  <div className="text-sm font-medium text-slate-900">{p.name}{off && <span className="text-xs text-red-500 ml-1">(inactive)</span>}</div>
                  <div className="text-xs text-slate-500">{p.location || "—"}{bad && <span className="text-amber-600"> · RSM &quot;{p.salesman_name}&quot; is not a login</span>}</div>
                </div>
                <select className={`${field} ${bad ? "border-amber-400" : ""}`} value={p.salesman_name || ""} onChange={(e) => setRsm(p, e.target.value)}>
                  <option value="">Unassigned</option>
                  {bad && <option value={p.salesman_name!}>{p.salesman_name} (old)</option>}
                  {reps.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
                <button onClick={() => toggle(p)} className={`text-xs rounded-md px-2 py-1 border ${off ? "border-emerald-500 text-emerald-700" : "border-red-400 text-red-600"}`}>{off ? "Reactivate" : "Deactivate"}</button>
                <div className="w-full flex items-center gap-2 flex-wrap text-xs text-slate-500">
                  <span>Other RSMs:</span>
                  {(p.extra_rsms || []).map((n) => (
                    <span key={n} className="bg-slate-100 border border-slate-200 rounded-full px-2 py-0.5 text-slate-700">{n} <button onClick={() => setExtra(p, p.extra_rsms.filter((x) => x !== n))} className="text-slate-400 ml-1">×</button></span>
                  ))}
                  <select className="border border-slate-300 rounded-md px-2 py-1 text-xs bg-white" value="" onChange={(e) => e.target.value && setExtra(p, [...(p.extra_rsms || []), e.target.value])}>
                    <option value="">+ add RSM</option>
                    {reps.filter((r) => norm(r) !== norm(p.salesman_name) && !(p.extra_rsms || []).some((x) => norm(x) === norm(r))).map((r) => <option key={r}>{r}</option>)}
                  </select>
                </div>
              </div>
            );
          })}
          {shown.length === 0 && <div className="p-4 text-sm text-slate-500">No customers found.</div>}
          {shown.length > 200 && <div className="p-3 text-xs text-slate-500">Showing first 200 of {shown.length}. Use search to narrow.</div>}
        </div>
      </main>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import AppHeader from "@/app/components/AppHeader";

type U = { id: number; name: string; role: string; pin: string; active: boolean; warehouse: string | null; dispatch_tabs: string | null; rsm_name: string | null };
const TABS = [["approvals", "Approvals"], ["held", "Held"], ["approved", "Approved"], ["dispatched", "Dispatched"], ["all", "All"]] as const;
const ROLE_LABEL: Record<string, string> = { admin: "Admin", purchase: "Purchase / Accounts", sales: "Sales", warehouse: "Warehouse" };

export default function UsersPage() {
  const [rows, setRows] = useState<U[]>([]);
  const [name, setName] = useState("");
  const [role, setRole] = useState("sales");
  const [pin, setPin] = useState("");
  const [wh, setWh] = useState("Jejuri");
  const [rsm, setRsm] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [edit, setEdit] = useState<{ id: number; name: string; role: string; pin: string; warehouse: string; dispatch_tabs: string[]; rsm_name: string } | null>(null);

  function load() { fetch("/api/users").then((r) => r.json()).then((j) => setRows(Array.isArray(j) ? j : [])); }
  useEffect(load, []);

  async function add(e: React.FormEvent) {
    e.preventDefault(); setErr(""); setMsg("");
    const r = await fetch("/api/users", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, role, pin, warehouse: wh, rsm_name: rsm }) });
    const j = await r.json();
    if (!r.ok) { setErr(j.error || "Could not add"); return; }
    setMsg(`${name} added. Login: name "${name}" and PIN ${pin}.`);
    setName(""); setPin(""); setRsm(""); load();
  }
  async function patch(body: any) {
    setErr(""); setMsg("");
    const r = await fetch("/api/users", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json();
    if (!r.ok) setErr(j.error || "Could not save"); else load();
  }
  async function saveEdit() {
    if (!edit) return;
    setErr(""); setMsg("");
    const r = await fetch("/api/users", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(edit) });
    const j = await r.json();
    if (!r.ok) { setErr(j.error || "Could not save"); return; }
    setMsg("Saved."); setEdit(null); load();
  }
  const changePin = (u: U) => { const v = prompt(`New 4-digit PIN for ${u.name}`); if (v) patch({ id: u.id, pin: v.trim() }); };

  const field = "w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white text-slate-900";
  return (
    <div className="min-h-screen bg-slate-100">
      <AppHeader subtitle="Users" />
      <main className="max-w-3xl mx-auto p-4 space-y-4">
        <div>
          <a href="/dashboard" className="text-sm text-slate-500">‹ Dashboard</a>
          <h1 className="text-lg font-semibold text-slate-900">Users</h1>
        </div>

        <form onSubmit={add} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="text-sm font-semibold text-slate-900">Add new user</div>
          <div className="grid sm:grid-cols-2 gap-3">
            <label className="text-sm text-slate-600">Name
              <input className={field + " mt-1"} value={name} onChange={(e) => setName(e.target.value)} placeholder="Full name as the sales rep appears on parties" />
            </label>
            <label className="text-sm text-slate-600">4-digit PIN
              <input className={field + " mt-1"} inputMode="numeric" maxLength={4} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} placeholder="e.g. 4821" />
            </label>
            <label className="text-sm text-slate-600">Role
              <select className={field + " mt-1"} value={role} onChange={(e) => setRole(e.target.value)}>
                {Object.entries(ROLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
            {role === "sales" && (
              <label className="text-sm text-slate-600">RSM name in Focus
                <input className={field + " mt-1"} value={rsm} onChange={(e) => setRsm(e.target.value)} placeholder="Same as in the customer master (blank = same as name)" />
              </label>
            )}
            {role === "warehouse" && (
              <label className="text-sm text-slate-600">Warehouse
                <select className={field + " mt-1"} value={wh} onChange={(e) => setWh(e.target.value)}>
                  {["Jejuri", "Mumbai", "Nagpur"].map((w) => <option key={w}>{w}</option>)}
                </select>
              </label>
            )}
          </div>
          {role === "sales" && <p className="text-xs text-slate-500">A sales rep sees the parties mapped to his RSM name in Focus. The login name can be anything, but the RSM name must match the customer master exactly.</p>}
          {err && <p className="text-sm text-red-600">{err}</p>}
          {msg && <p className="text-sm text-emerald-700">{msg}</p>}
          <button className="bg-brand text-white rounded-lg px-4 py-2 text-sm font-semibold">Add user</button>
        </form>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {rows.map((u) => (
            <div key={u.id} className="border-t border-slate-100 first:border-0">
            {edit && edit.id === u.id && (
              <div className="px-4 py-3 bg-blue-50 space-y-3">
                <div className="text-sm font-semibold text-slate-900">Edit {u.name}</div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <label className="text-sm text-slate-600">Name<input className={field + " mt-1"} value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></label>
                  <label className="text-sm text-slate-600">4-digit PIN<input className={field + " mt-1"} inputMode="numeric" maxLength={4} value={edit.pin} onChange={(e) => setEdit({ ...edit, pin: e.target.value.replace(/\D/g, "") })} /></label>
                  <label className="text-sm text-slate-600">Role
                    <select className={field + " mt-1"} value={edit.role} onChange={(e) => setEdit({ ...edit, role: e.target.value })}>
                      {Object.entries(ROLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                  </label>
                  {edit.role === "sales" && (
                    <label className="text-sm text-slate-600">RSM name in Focus<input className={field + " mt-1"} value={edit.rsm_name} onChange={(e) => setEdit({ ...edit, rsm_name: e.target.value })} /></label>
                  )}
                  {edit.role === "warehouse" && (
                    <label className="text-sm text-slate-600">Warehouse
                      <select className={field + " mt-1"} value={edit.warehouse} onChange={(e) => setEdit({ ...edit, warehouse: e.target.value })}>
                        {["Jejuri", "Mumbai", "Nagpur"].map((w) => <option key={w}>{w}</option>)}
                      </select>
                    </label>
                  )}
                </div>
                {edit.role === "purchase" && (
                  <div>
                    <div className="text-sm text-slate-600 mb-1">Dispatch request screen: which tabs can this person see?</div>
                    <div className="flex flex-wrap gap-3">
                      {TABS.map(([k, label]) => (
                        <label key={k} className="text-sm text-slate-700 flex items-center gap-1">
                          <input type="checkbox" checked={edit.dispatch_tabs.includes(k)} onChange={(e) => setEdit({ ...edit, dispatch_tabs: e.target.checked ? [...edit.dispatch_tabs, k] : edit.dispatch_tabs.filter((x) => x !== k) })} /> {label}
                        </label>
                      ))}
                    </div>
                    <p className="text-xs text-slate-500 mt-1">Nothing ticked = full access to every screen. Ticking any tab limits this person to the Dispatch request screen, with only those tabs. They need to log in again for it to apply.</p>
                  </div>
                )}
                <p className="text-xs text-slate-500">Changing the login name moves this person&apos;s existing saudas, requests and indents to the new name. It does not change the customer master.</p>
                {err && <p className="text-sm text-red-600">{err}</p>}
                <div className="flex gap-2">
                  <button onClick={saveEdit} className="bg-brand text-white rounded-lg px-4 py-2 text-sm font-semibold">Save changes</button>
                  <button onClick={() => setEdit(null)} className="border border-slate-300 bg-white rounded-lg px-4 py-2 text-sm">Cancel</button>
                </div>
              </div>
            )}
            <div className={`flex items-center justify-between gap-2 px-4 py-3 ${u.active ? "" : "opacity-50"}`}>
              <div className="min-w-0">
                <div className="font-medium text-slate-900">{u.name}{!u.active && <span className="ml-2 text-xs text-red-600">switched off</span>}</div>
                <div className="text-xs text-slate-500">{ROLE_LABEL[u.role] ?? u.role}{u.warehouse ? ` · ${u.warehouse}` : ""}{u.role === "sales" && u.rsm_name ? ` · RSM in Focus: ${u.rsm_name}` : ""}{u.dispatch_tabs ? ` · Dispatch tabs: ${u.dispatch_tabs.split(",").join(", ")}` : ""} · PIN {u.pin}</div>
              </div>
              <div className="flex gap-2 shrink-0">
                <button onClick={() => { setErr(""); setEdit({ id: u.id, name: u.name, role: u.role, pin: u.pin, warehouse: u.warehouse || "Jejuri", rsm_name: u.rsm_name || u.name, dispatch_tabs: u.dispatch_tabs ? u.dispatch_tabs.split(",") : [] }); }} className="text-xs border border-blue-900 text-blue-900 rounded-lg px-3 py-1.5 bg-white font-semibold">Edit</button>
                <button onClick={() => changePin(u)} className="text-xs border border-slate-300 rounded-lg px-3 py-1.5 bg-white">Change PIN</button>
                <button onClick={() => patch({ id: u.id, active: !u.active })} className="text-xs border border-slate-300 rounded-lg px-3 py-1.5 bg-white">{u.active ? "Switch off" : "Switch on"}</button>
              </div>
            </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import LogoutButton from "@/app/components/LogoutButton";

export type Tab = { key: string; label: string; href: string };

const ROLE: Record<string, { label: string; pill: string; note: string }> = {
  sales: { label: "Sales", pill: "bg-blue-700", note: "bg-blue-50 border-blue-100 text-blue-800" },
  purchase: { label: "Accounts", pill: "bg-amber-600", note: "bg-amber-50 border-amber-100 text-amber-800" },
  admin: { label: "Admin", pill: "bg-indigo-600", note: "bg-indigo-50 border-indigo-100 text-indigo-800" },
  warehouse: { label: "Warehouse", pill: "bg-green-700", note: "bg-green-50 border-green-100 text-green-800" },
};

// Shared frame for the sales, accounts and warehouse screens, in the style of the OMS order screens.
export default function AppShell({ active, note, tabs, wide, children }: { active?: string; note?: string; tabs?: Tab[]; wide?: boolean; children: React.ReactNode }) {
  const [user, setUser] = useState<{ name: string; role: string } | null>(null);
  const [time, setTime] = useState("");
  useEffect(() => {
    fetch("/api/me").then((r) => (r.ok ? r.json() : null)).then(setUser).catch(() => {});
    setTime(new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" }).toLowerCase());
  }, []);
  const role = ROLE[user?.role ?? "sales"] ?? ROLE.sales;
  const width = wide ? "max-w-5xl" : "max-w-3xl";

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="bg-white border-b border-slate-200">
        <div className={`${width} mx-auto px-4 py-3 flex items-center justify-between gap-3`}>
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-[#0f2942] text-white flex items-center justify-center font-bold text-sm shrink-0">RMC</div>
            <div className="min-w-0">
              <div className="font-semibold leading-tight">RMC Oil Sauda</div>
              <div className="text-xs text-slate-500 truncate hidden sm:block">Sauda Management System</div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {user && <span className="text-sm font-medium hidden sm:inline">{user.name}</span>}
            <span className={`text-xs font-semibold px-2.5 py-1 rounded-full text-white ${role.pill}`}>{role.label}</span>
            <button onClick={() => location.reload()} className="text-xs font-semibold border border-slate-300 rounded-full px-2.5 py-1.5 bg-white">↻<span className="hidden sm:inline"> Refresh</span></button>
            <LogoutButton className="text-xs border border-slate-300 rounded-full px-2.5 py-1.5 bg-white text-slate-700" />
          </div>
        </div>
        <div className={`${width} mx-auto px-4 pb-2 text-xs text-slate-500 flex flex-wrap gap-x-2`}>
          <span>Updated {time}</span><span>·</span>
          <span>Sales requests</span><span>→</span><span>Accounts approve</span><span>→</span><span>Warehouse dispatches + invoice no.</span>
        </div>
      </header>
      {note !== "" && (
        <div className={`border-b ${role.note}`}>
          <div className={`${width} mx-auto px-4 py-2 text-xs`}>{note}</div>
        </div>
      )}
      <main className={`${width} mx-auto px-4 py-4 space-y-3`}>
        {tabs && (
          <div className="flex gap-2 flex-wrap">
            {tabs.map((t) => (
              <a key={t.key} href={t.href}
                className={`rounded-lg border px-4 py-2 text-sm font-semibold ${active === t.key ? "bg-white border-blue-900 text-blue-900 shadow-sm" : "bg-slate-100 border-slate-200 text-slate-600"}`}>
                {t.label}
              </a>
            ))}
          </div>
        )}
        {children}
      </main>
    </div>
  );
}

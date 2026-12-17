"use client";

import { useEffect, useState } from "react";
import LogoutButton from "@/app/components/LogoutButton";

const TABS = [
  { key: "new", label: "New sauda", href: "/sales/new" },
  { key: "mine", label: "My saudas", href: "/sales" },
  { key: "stock", label: "Stock", href: "/sales/stock" },
];

// Shared frame for every sales screen, in the style of the OMS order screen.
export default function SalesShell({ active, note, children }: { active: "new" | "mine" | "stock" | ""; note?: string; children: React.ReactNode }) {
  const [user, setUser] = useState<{ name: string; role: string } | null>(null);
  const [time, setTime] = useState("");
  useEffect(() => {
    fetch("/api/me").then((r) => (r.ok ? r.json() : null)).then(setUser).catch(() => {});
    setTime(new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" }).toLowerCase());
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-[#0f2942] text-white flex items-center justify-center font-bold text-sm shrink-0">RMC</div>
            <div className="min-w-0">
              <div className="font-semibold leading-tight">RMC Oil Sauda</div>
              <div className="text-xs text-slate-500 truncate hidden sm:block">Sauda Management System</div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {user && <span className="text-sm font-medium hidden sm:inline">{user.name}</span>}
            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-blue-700 text-white">Sales</span>
            <button onClick={() => location.reload()} className="text-xs font-semibold border border-slate-300 rounded-full px-2.5 py-1.5 bg-white">↻<span className="hidden sm:inline"> Refresh</span></button>
            <LogoutButton className="text-xs border border-slate-300 rounded-full px-2.5 py-1.5 bg-white text-slate-700" />
          </div>
        </div>
        <div className="max-w-3xl mx-auto px-4 pb-2 text-xs text-slate-500 flex flex-wrap gap-x-2">
          <span>Updated {time}</span><span>·</span>
          <span>Sales books</span><span>→</span><span>Admin approves</span><span>→</span><span>Accounts approve + invoice</span><span>→</span><span>Warehouse dispatches</span>
        </div>
      </header>
      <div className="bg-blue-50 border-b border-blue-100">
        <div className="max-w-3xl mx-auto px-4 py-2 text-xs text-blue-800">{note ?? "You book saudas at your own rates. Admin approves them. Stock and price list are for information only."}</div>
      </div>
      <main className="max-w-3xl mx-auto px-4 py-4 space-y-3">
        <div className="flex gap-2 flex-wrap">
          {TABS.map((t) => (
            <a key={t.key} href={t.href}
              className={`rounded-lg border px-4 py-2 text-sm font-semibold ${active === t.key ? "bg-white border-blue-900 text-blue-900 shadow-sm" : "bg-slate-100 border-slate-200 text-slate-600"}`}>
              {t.label}
            </a>
          ))}
        </div>
        {children}
      </main>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import LogoutButton from "@/app/components/LogoutButton";

const ROLE_LABEL: Record<string, string> = {
  admin: "Admin",
  purchase: "Purchase",
  sales: "Sales",
  warehouse: "Warehouse",
};

const ROLE_COLOR: Record<string, string> = {
  admin: "bg-indigo-600",
  purchase: "bg-amber-700",
  sales: "bg-emerald-700",
  warehouse: "bg-green-700",
};

export default function AppHeader({ subtitle }: { subtitle?: string }) {
  const [user, setUser] = useState<{ name: string; role: string } | null>(null);

  useEffect(() => {
    fetch("/api/me")
      .then((r) => (r.ok ? r.json() : null))
      .then(setUser)
      .catch(() => setUser(null));
  }, []);

  return (
    <header className="bg-brand text-white">
      <div className="max-w-5xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="bg-white rounded-lg p-1 flex"><img src="/rmc-icon-192.png" alt="RMC" className="w-7 h-7 object-contain" /></span>
            <span className="text-lg font-semibold tracking-tight whitespace-nowrap">RMC Oil Sauda</span>
            <span className="hidden sm:inline text-xs text-slate-400 whitespace-nowrap">Oil division</span>
          </div>
          {subtitle && <p className="text-xs text-slate-300 mt-0.5">{subtitle}</p>}
        </div>
        {user && (
          <div className="flex items-center gap-3 whitespace-nowrap">
            <span className="text-sm">{user.name}</span>
            <span className={`text-xs font-medium px-2 py-1 rounded-full ${ROLE_COLOR[user.role] ?? "bg-slate-600"}`}>
              {ROLE_LABEL[user.role] ?? user.role}
            </span>
            <LogoutButton className="inline-flex items-center min-h-[44px] text-sm text-slate-300 underline underline-offset-2 hover:text-white" />
          </div>
        )}
      </div>
    </header>
  );
}

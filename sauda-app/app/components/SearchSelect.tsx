"use client";

import { useEffect, useMemo, useRef, useState } from "react";

export type Opt = { value: string; label: string; hint?: string };

// A dropdown with a search box. Works like a normal select: value + onChange(value).
export default function SearchSelect({
  value, onChange, options, placeholder = "Select", disabled, className = "", allLabel,
}: {
  value: string; onChange: (v: string) => void; options: Opt[]; placeholder?: string;
  disabled?: boolean; className?: string; allLabel?: string; // allLabel adds a first "clear" option, e.g. "All parties"
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function away(e: MouseEvent) { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); }
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, []);

  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    const list = t ? options.filter((o) => (o.label + " " + (o.hint ?? "")).toLowerCase().includes(t)) : options;
    return list.slice(0, 200);
  }, [q, options]);

  const current = options.find((o) => o.value === value);
  const pick = (v: string) => { onChange(v); setOpen(false); setQ(""); };

  return (
    <div ref={box} className={`relative ${className}`}>
      <button type="button" disabled={disabled} onClick={() => setOpen(!open)}
        className="w-full text-start bg-white text-slate-900 border border-slate-300 rounded-lg px-2.5 py-2 text-sm flex items-center justify-between gap-2 disabled:bg-slate-100 disabled:text-slate-400">
        <span className={`truncate ${current ? "" : "text-slate-500"}`}>{current ? current.label : value === "" && allLabel ? allLabel : placeholder}</span>
        <span className="text-slate-500 text-xs">▾</span>
      </button>
      {open && (
        <div className="absolute z-30 mt-1 w-full min-w-[220px] bg-white border border-slate-300 rounded-lg shadow-lg">
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search…"
            className="w-full px-3 py-2 text-sm border-b border-slate-200 rounded-t-lg outline-none text-slate-900" />
          <div className="max-h-60 overflow-y-auto">
            {allLabel && <div onClick={() => pick("")} className="px-3 py-2 text-sm text-slate-500 hover:bg-slate-50 cursor-pointer">{allLabel}</div>}
            {shown.map((o) => (
              <div key={o.value} onClick={() => pick(o.value)}
                className={`px-3 py-2 text-sm cursor-pointer hover:bg-slate-50 ${o.value === value ? "bg-slate-100 font-medium" : ""} text-slate-900`}>
                {o.label}
                {o.hint && <div className="text-xs text-slate-500">{o.hint}</div>}
              </div>
            ))}
            {shown.length === 0 && <div className="px-3 py-2 text-sm text-slate-500">No match</div>}
          </div>
        </div>
      )}
    </div>
  );
}

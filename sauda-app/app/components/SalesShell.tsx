"use client";

import AppShell from "@/app/components/AppShell";

const TABS = [
  { key: "new", label: "New sauda", href: "/sales/new" },
  { key: "mine", label: "My saudas", href: "/sales" },
  { key: "dispatches", label: "Dispatches", href: "/sales/dispatches" },
  { key: "stock", label: "Stock", href: "/sales/stock" },
];

export default function SalesShell({ active, note, children }: { active: "new" | "mine" | "dispatches" | "stock" | ""; note?: string; children: React.ReactNode }) {
  return (
    <AppShell active={active} tabs={TABS} note={note ?? "You book saudas at your own rates. Admin approves them. Stock and price list are for information only."}>
      {children}
    </AppShell>
  );
}

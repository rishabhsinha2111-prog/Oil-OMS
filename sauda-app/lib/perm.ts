import { query } from "@/lib/db";
import type { SessionUser } from "@/lib/session";

// Which Dispatch request tabs an accounts-role user may use. NULL in the database = full access.
export const DISPATCH_TABS = ["approvals", "held", "approved", "dispatched", "all"] as const;
export const TAB_LABEL: Record<string, string> = { approvals: "Approvals", held: "Held", approved: "Approved", dispatched: "Dispatched", all: "All" };
const TAB_STATUS: Record<string, string[]> = {
  approvals: ["pending"],
  held: ["held"],
  approved: ["approved"],
  dispatched: ["dispatched"],
};

export function parseTabs(v: string | null | undefined): string[] | null {
  if (v === null || v === undefined || v.trim() === "") return null;
  const t = v.split(",").map((x) => x.trim()).filter((x) => (DISPATCH_TABS as readonly string[]).includes(x));
  return t.length ? t : null;
}

// null = unrestricted
export async function dispatchTabsFor(user: SessionUser): Promise<string[] | null> {
  if (user.role !== "purchase") return null;
  const r = await query<{ dispatch_tabs: string | null }>(`SELECT dispatch_tabs FROM users WHERE id = $1`, [user.id]);
  return parseTabs(r[0]?.dispatch_tabs);
}

// statuses the user may see, or null for all of them
export function allowedStatuses(tabs: string[] | null): string[] | null {
  if (!tabs || tabs.includes("all")) return null;
  return tabs.flatMap((t) => TAB_STATUS[t] ?? []);
}

export function canSeeStatus(tabs: string[] | null, status: string): boolean {
  const a = allowedStatuses(tabs);
  return a === null || a.includes(status);
}

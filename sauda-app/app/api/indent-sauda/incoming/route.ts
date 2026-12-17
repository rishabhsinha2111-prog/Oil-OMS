export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getSessionUser } from "@/lib/session";

// Vehicles on the way to a warehouse (indents not yet received), or ?done=1 for recent receipts. Quantities only, no rates or parties.
export async function GET(req: NextRequest) {
  const user = getSessionUser();
  if (!user || !["warehouse", "purchase", "admin"].includes(user.role)) return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  const done = req.nextUrl.searchParams.get("done") === "1";
  const params: any[] = [];
  let where = `ind.status <> 'cancelled' AND ind.warehouse IN ('Jejuri','Mumbai','Nagpur') AND ind.batch_id IS NOT NULL AND ind.received_at ${done ? "IS NOT NULL" : "IS NULL"}`;
  if (user.role === "warehouse") { params.push(user.warehouse || ""); where += ` AND ind.warehouse = $1`; }
  const rows = await query<any>(
    `SELECT ind.id, ind.batch_id, ind.warehouse, ind.vehicle_mt, ind.indent_date::text AS indent_date, ind.created_by, ind.qty, ind.indent_qty, ind.received_at, i.name AS item_name
     FROM indent_sauda ind JOIN purchase_sauda ps ON ps.id = ind.purchase_sauda_id JOIN items i ON i.id = ps.item_id
     WHERE ${where} ORDER BY ind.created_at DESC, i.name LIMIT 400`, params);
  const m = new Map<string, any>();
  for (const r of rows) {
    if (!m.has(r.batch_id)) m.set(r.batch_id, { batch_id: r.batch_id, warehouse: r.warehouse, vehicle_mt: r.vehicle_mt, indent_date: r.indent_date, created_by: r.created_by, received_at: r.received_at, lines: [] });
    const g = m.get(r.batch_id);
    const ex = g.lines.find((x: any) => x.item_name === r.item_name);
    // the same SKU can come from two purchase tranches: show it as one line, remember the row ids
    if (ex) { ex.ids.push(r.id); ex.qty += Number(r.qty); ex.indent_qty += Number(r.indent_qty ?? r.qty); }
    else g.lines.push({ ids: [r.id], item_name: r.item_name, qty: Number(r.qty), indent_qty: Number(r.indent_qty ?? r.qty) });
  }
  return NextResponse.json(Array.from(m.values()).slice(0, 60));
}

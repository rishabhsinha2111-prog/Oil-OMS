export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { cleanDate, todayIST } from "@/lib/dates";

// Warehouse-wise stock: the latest stock sheet on or before the date, plus indents placed after it.
export async function GET(req: NextRequest) {
  const user = getSessionUser();
  if (!user) return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  const date = cleanDate(req.nextUrl.searchParams.get("date") || todayIST());

  const products = await query<any>(`SELECT id, name, short_name, category FROM report_products ORDER BY sort_order`);
  const snap = await query<any>(
    `SELECT report_product_id AS pid, location, SUM(qty) AS qty, MAX(stock_date)::text AS sd
     FROM stock_levels WHERE stock_date = (SELECT MAX(stock_date) FROM stock_levels WHERE stock_date <= $1::date)
     GROUP BY 1,2`, [date]);
  const stockDate: string | null = snap[0]?.sd ?? null;
  const adj = await query<any>(
    `SELECT i.report_product_id AS pid, ind.warehouse, (ind.warehouse = 'DD' OR ind.received_at IS NULL OR (ind.received_at AT TIME ZONE 'Asia/Kolkata')::date > $1::date) AS in_transit, SUM(ind.qty) AS qty
     FROM indent_sauda ind JOIN purchase_sauda ps ON ps.id = ind.purchase_sauda_id JOIN items i ON i.id = ps.item_id
     WHERE ind.status <> 'cancelled' AND ind.indent_date <= $1::date AND ind.warehouse IS NOT NULL AND i.report_product_id IS NOT NULL
       AND (
         (ind.warehouse = 'DD' AND (ind.invoiced_at IS NULL OR (ind.invoiced_at AT TIME ZONE 'Asia/Kolkata')::date > $1::date))
         OR (ind.warehouse IN ('Jejuri','Mumbai','Nagpur') AND (ind.received_at IS NULL OR (ind.received_at AT TIME ZONE 'Asia/Kolkata')::date > $1::date
              OR (ind.received_at AT TIME ZONE 'Asia/Kolkata')::date > COALESCE($2::date, DATE '1900-01-01')))
       )
     GROUP BY 1,2,3`, [date, stockDate]);

  const wh = ["Jejuri", "Mumbai", "Nagpur"];
  for (const r of snap) if (r.location !== "Transit" && !wh.includes(r.location)) wh.push(r.location);
  const rows = products.map((p: any) => {
    const by: Record<string, number> = {};
    for (const w of wh) by[w] = 0;
    let transit = 0;
    for (const r of snap) if (r.pid === p.id) { if (r.location === "Transit") transit += Number(r.qty); else by[r.location] = (by[r.location] ?? 0) + Number(r.qty); }
    let ddTransit = 0;
    for (const a of adj) if (a.pid === p.id) { if (a.in_transit) ddTransit += Number(a.qty); else by[a.warehouse] = (by[a.warehouse] ?? 0) + Number(a.qty); }
    const total = Object.values(by).reduce((x, y) => x + y, 0) + transit + ddTransit;
    return { id: p.id, name: p.name, short_name: p.short_name, category: p.category, by, transit, ddTransit, total };
  });
  return NextResponse.json({ date, stock_date: stockDate, warehouses: wh, rows });
}

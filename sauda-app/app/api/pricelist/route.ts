export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { pool, query } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { cleanDate, todayIST } from "@/lib/dates";
import { WAREHOUSES } from "@/lib/warehouses";

// Everyone signed in can read the price list. For each SKU and warehouse the newest rate on or before the date applies.
export async function GET(req: NextRequest) {
  const user = getSessionUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const date = cleanDate(req.nextUrl.searchParams.get("date") || todayIST());
  const products = await query<any>(`SELECT id, name, category FROM report_products ORDER BY sort_order`);
  const rates = await query<any>(
    `SELECT DISTINCT ON (report_product_id, warehouse) report_product_id AS pid, warehouse, rate, price_date::text AS price_date
     FROM price_list WHERE price_date <= $1::date ORDER BY report_product_id, warehouse, price_date DESC`, [date]);
  const exact = await query<any>(`SELECT COUNT(*) AS n FROM price_list WHERE price_date = $1::date`, [date]);
  const rows = products.map((p: any) => {
    const r: Record<string, { rate: number; price_date: string }> = {};
    for (const x of rates) if (x.pid === p.id) r[x.warehouse] = { rate: Number(x.rate), price_date: x.price_date };
    return { id: p.id, name: p.name, category: p.category, rates: r };
  });
  return NextResponse.json({ date, entered_today: Number(exact[0].n), warehouses: WAREHOUSES, rows });
}

// Admin saves the grid for a date. A blank cell removes that day's rate.
export async function POST(req: NextRequest) {
  const user = getSessionUser();
  if (!user || user.role !== "admin") return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  const { date, rates } = await req.json();
  const day = cleanDate(String(date || todayIST()));
  const list: { report_product_id: number; warehouse: string; rate: number | null }[] = Array.isArray(rates) ? rates : [];
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    for (const r of list) {
      if (!(WAREHOUSES as readonly string[]).includes(r.warehouse)) continue;
      if (r.rate === null || r.rate === undefined || Number.isNaN(Number(r.rate))) {
        await client.query(`DELETE FROM price_list WHERE price_date = $1::date AND report_product_id = $2 AND warehouse = $3`, [day, r.report_product_id, r.warehouse]);
      } else {
        await client.query(
          `INSERT INTO price_list (price_date, report_product_id, warehouse, rate, uploaded_by) VALUES ($1::date,$2,$3,$4,$5)
           ON CONFLICT (price_date, report_product_id, warehouse) DO UPDATE SET rate = EXCLUDED.rate, uploaded_by = EXCLUDED.uploaded_by`,
          [day, r.report_product_id, r.warehouse, Number(r.rate), user.name]);
      }
    }
    await client.query("COMMIT");
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    await client.query("ROLLBACK").catch(() => {});
    return NextResponse.json({ error: e?.message ?? "Could not save" }, { status: 500 });
  } finally { client.release(); }
}

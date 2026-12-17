export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { pool } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { parseStockSheet, normName } from "@/lib/stock";
import { cleanDate } from "@/lib/dates";
import { WAREHOUSES } from "@/lib/warehouses";

// Same shape as the stock sheet: a Product column, then one column per warehouse (DD, Jejuri, Mumbai, Nagpur) holding the rate.
export async function POST(req: NextRequest) {
  const user = getSessionUser();
  if (!user || user.role !== "admin") return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Choose the price list Excel file first" }, { status: 400 });
  const day = cleanDate(String(form.get("price_date") ?? ""));

  let grid: any[][];
  try {
    const wb = XLSX.read(Buffer.from(await file.arrayBuffer()), { type: "buffer" });
    grid = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: null, raw: true }) as any[][];
  } catch { return NextResponse.json({ error: "Could not read that file as Excel" }, { status: 400 }); }

  const parsed = parseStockSheet(grid);
  if (parsed.error) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const whByNorm = new Map(WAREHOUSES.map((w) => [normName(w), w as string]));

  const client = await pool.connect();
  try {
    const rp = await client.query(`SELECT id, name FROM report_products`);
    const idByName = new Map<string, number>(rp.rows.map((r: any) => [normName(r.name), r.id]));
    const unmatched: string[] = []; const badCols = new Set<string>();
    let loaded = 0;
    await client.query("BEGIN");
    for (const e of parsed.entries) {
      const w = whByNorm.get(normName(e.location));
      if (!w) { badCols.add(e.location); continue; }
      const id = idByName.get(normName(e.name));
      if (!id) { if (!unmatched.includes(e.name)) unmatched.push(e.name); continue; }
      await client.query(
        `INSERT INTO price_list (price_date, report_product_id, warehouse, rate, uploaded_by) VALUES ($1::date,$2,$3,$4,$5)
         ON CONFLICT (price_date, report_product_id, warehouse) DO UPDATE SET rate = EXCLUDED.rate, uploaded_by = EXCLUDED.uploaded_by`,
        [day, id, w, e.qty, user.name]);
      loaded++;
    }
    await client.query("COMMIT");
    return NextResponse.json({ price_date: day, rates_loaded: loaded, unmatched, ignored_columns: Array.from(badCols) });
  } catch (e: any) {
    await client.query("ROLLBACK").catch(() => {});
    return NextResponse.json({ error: e?.message ?? "Upload failed" }, { status: 500 });
  } finally { client.release(); }
}

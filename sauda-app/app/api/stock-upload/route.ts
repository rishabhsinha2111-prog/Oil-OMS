export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { pool } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { parseStockSheet, normName } from "@/lib/stock";
import { cleanDate } from "@/lib/dates";

export async function POST(req: NextRequest) {
  const user = getSessionUser();
  if (!user || (user.role !== "admin" && user.role !== "purchase")) {
    return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  }

  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Choose the stock Excel file first" }, { status: 400 });
  }
  const stockDate = cleanDate(String(form.get("stock_date") ?? ""));

  let grid: any[][];
  try {
    const wb = XLSX.read(Buffer.from(await file.arrayBuffer()), { type: "buffer" });
    const sheetName = wb.SheetNames.find((n) => n.toLowerCase() === "stock") ?? wb.SheetNames[0];
    grid = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1, defval: null, raw: true }) as any[][];
  } catch {
    return NextResponse.json({ error: "Could not read that file as Excel" }, { status: 400 });
  }

  const parsed = parseStockSheet(grid);
  if (parsed.error) return NextResponse.json({ error: parsed.error }, { status: 400 });

  const client = await pool.connect();
  try {
    const rp = await client.query(`SELECT id, name FROM report_products`);
    const idByName = new Map<string, number>(rp.rows.map((r: any) => [normName(r.name), r.id]));

    const unmatched: { name: string; qty: number }[] = [];
    const rows: { id: number; location: string; qty: number }[] = [];
    for (const e of parsed.entries) {
      const id = idByName.get(normName(e.name));
      if (!id) {
        const hit = unmatched.find((u) => u.name === e.name);
        if (hit) hit.qty += e.qty; else unmatched.push({ name: e.name, qty: e.qty });
        continue;
      }
      rows.push({ id, location: e.location, qty: e.qty });
    }

    await client.query("BEGIN");
    await client.query(`DELETE FROM stock_levels WHERE stock_date = $1::date`, [stockDate]);
    for (const r of rows) {
      await client.query(
        `INSERT INTO stock_levels (stock_date, report_product_id, location, qty, uploaded_by)
         VALUES ($1::date, $2, $3, $4, $5)
         ON CONFLICT (stock_date, report_product_id, location) DO UPDATE SET qty = stock_levels.qty + EXCLUDED.qty`,
        [stockDate, r.id, r.location, r.qty, user.name]
      );
    }
    await client.query("COMMIT");

    return NextResponse.json({
      stock_date: stockDate,
      locations: parsed.locations,
      lines_loaded: rows.length,
      total_qty: rows.reduce((a, r) => a + r.qty, 0),
      unmatched,
    });
  } catch (e: any) {
    await client.query("ROLLBACK").catch(() => {});
    return NextResponse.json({ error: e?.message ?? "Stock upload failed" }, { status: 500 });
  } finally {
    client.release();
  }
}

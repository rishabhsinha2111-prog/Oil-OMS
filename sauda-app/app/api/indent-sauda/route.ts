export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { pool, query } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { WAREHOUSES } from "@/lib/warehouses";

export async function GET() {
  const user = getSessionUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const rows =
    user.role === "admin"
      ? await query(
          `SELECT ind.*, c.name AS company_name, i.name AS item_name, ps.rate, ps.expiry_date, sp.name AS party_name
           FROM indent_sauda ind
           JOIN purchase_sauda ps ON ps.id = ind.purchase_sauda_id
           JOIN companies c ON c.id = ps.company_id
           JOIN items i ON i.id = ps.item_id
           LEFT JOIN sales_sauda sx ON sx.id = ind.sales_sauda_id
           LEFT JOIN parties sp ON sp.id = sx.party_id
           ORDER BY ind.created_at DESC`
        )
      : await query(
          `SELECT ind.*, c.name AS company_name, i.name AS item_name, ps.rate, ps.expiry_date, sp.name AS party_name
           FROM indent_sauda ind
           JOIN purchase_sauda ps ON ps.id = ind.purchase_sauda_id
           JOIN companies c ON c.id = ps.company_id
           JOIN items i ON i.id = ps.item_id
           LEFT JOIN sales_sauda sx ON sx.id = ind.sales_sauda_id
           LEFT JOIN parties sp ON sp.id = sx.party_id
           WHERE ind.created_by = $1
           ORDER BY ind.created_at DESC`,
          [user.name]
        );

  return NextResponse.json(rows);
}

export async function POST(req: NextRequest) {
  const user = getSessionUser();
  if (!user || (user.role !== "purchase" && user.role !== "admin")) {
    return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  }

  const body = await req.json();
  // Accept many lines at once; keep the old single-line shape working too.
  const lines: { sales_sauda_id?: number; purchase_sauda_id: number; qty: number }[] = Array.isArray(body.lines)
    ? body.lines
    : [{ purchase_sauda_id: body.purchase_sauda_id, qty: body.qty }];
  const notes: string | null = body.notes ?? null;
  const warehouse: string = String(body.warehouse || "");
  if (!(WAREHOUSES as readonly string[]).includes(warehouse)) {
    return NextResponse.json({ error: "Choose the warehouse: DD, Jejuri, Nagpur or Mumbai" }, { status: 400 });
  }
  const vehicle = body.vehicle_mt === undefined || body.vehicle_mt === null || body.vehicle_mt === "" ? null : Number(body.vehicle_mt);
  if (vehicle !== null && ![10, 17, 21, 25, 30].includes(vehicle)) {
    return NextResponse.json({ error: "Choose the vehicle size: 10, 17, 21, 25 or 30 MT" }, { status: 400 });
  }
  const clean = lines.filter((l) => l.purchase_sauda_id && Number(l.qty) > 0);
  if (clean.length === 0) {
    return NextResponse.json({ error: "Add at least one line with a quantity" }, { status: 400 });
  }

  const batch = `B${Date.now()}`;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const usedP = new Map<number, number>(); // qty already placed in this batch, per purchase sauda
    const usedS = new Map<number, number>(); // same, per sales sauda

    for (let n = 0; n < clean.length; n++) {
      const l = clean[n];
      const lineNo = n + 1;
      const qty = Number(l.qty);

      const pr = await client.query(
        `SELECT ps.qty, ps.dispatched_qty, ps.status, ps.item_id, i.report_product_id
         FROM purchase_sauda ps JOIN items i ON i.id = ps.item_id WHERE ps.id = $1 FOR UPDATE`,
        [l.purchase_sauda_id]
      );
      if (pr.rows.length === 0) throw new Error(`Line ${lineNo}: purchase sauda not found`);
      const ps = pr.rows[0];
      if (!["open", "partially_lifted"].includes(ps.status)) throw new Error(`Line ${lineNo}: that purchase sauda is no longer open`);

      const reserved = await client.query(
        `SELECT COALESCE(SUM(qty),0) AS r FROM indent_sauda WHERE purchase_sauda_id = $1 AND status = 'pending'`,
        [l.purchase_sauda_id]
      );
      const available = Number(ps.qty) - Number(ps.dispatched_qty) - Number(reserved.rows[0].r) - (usedP.get(l.purchase_sauda_id) ?? 0);
      if (qty > available) throw new Error(`Line ${lineNo}: only ${available} available on that purchase sauda`);
      usedP.set(l.purchase_sauda_id, (usedP.get(l.purchase_sauda_id) ?? 0) + qty);

      if (l.sales_sauda_id) {
        const sr = await client.query(
          `SELECT ss.qty, ss.status, ss.item_id, i.report_product_id,
                  COALESCE((SELECT SUM(x.qty) FROM indent_sauda x WHERE x.sales_sauda_id = ss.id AND x.status IN ('pending','fulfilled')),0) AS indented
           FROM sales_sauda ss JOIN items i ON i.id = ss.item_id WHERE ss.id = $1 FOR UPDATE`,
          [l.sales_sauda_id]
        );
        if (sr.rows.length === 0) throw new Error(`Line ${lineNo}: sales sauda not found`);
        const ss = sr.rows[0];
        if (ss.status !== "booked") throw new Error(`Line ${lineNo}: that sales sauda is not open`);
        const sameProduct = ss.item_id === ps.item_id || (ss.report_product_id && ss.report_product_id === ps.report_product_id);
        if (!sameProduct) throw new Error(`Line ${lineNo}: the party's product does not match the purchase sauda's product`);
        const toIndent = Number(ss.qty) - Number(ss.indented) - (usedS.get(l.sales_sauda_id) ?? 0);
        if (qty > toIndent) throw new Error(`Line ${lineNo}: only ${toIndent} left to indent for that party`);
        usedS.set(l.sales_sauda_id, (usedS.get(l.sales_sauda_id) ?? 0) + qty);
      }

      await client.query(
        `INSERT INTO indent_sauda (purchase_sauda_id, sales_sauda_id, qty, indent_qty, created_by, notes, batch_id, warehouse, vehicle_mt)
         VALUES ($1,$2,$3,$3,$4,$5,$6,$7,$8)`,
        [l.purchase_sauda_id, l.sales_sauda_id ?? null, qty, user.name, notes, batch, warehouse, vehicle]
      );
    }

    await client.query("COMMIT");
    return NextResponse.json({ ok: true, lines: clean.length, batch });
  } catch (err: any) {
    await client.query("ROLLBACK");
    return NextResponse.json({ error: err?.message ?? "Unexpected server error" }, { status: 400 });
  } finally {
    client.release();
  }
}

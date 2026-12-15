export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { getSessionUser } from "@/lib/session";

// Accounts enter the invoice number. That is the moment the quantity counts as lifted.
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const user = getSessionUser();
  if (!user || (user.role !== "purchase" && user.role !== "admin")) return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  const { invoice_no } = await req.json();
  const inv = String(invoice_no || "").trim();
  if (!inv) return NextResponse.json({ error: "Enter the invoice number" }, { status: 400 });
  const id = Number(params.id);

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const dr = await client.query(`SELECT status FROM dispatch_requests WHERE id=$1 FOR UPDATE`, [id]);
    if (!dr.rows[0] || dr.rows[0].status !== "approved") throw new Error("Approve the request before entering the invoice number");
    const lines = await client.query(`SELECT sales_sauda_id, qty FROM dispatch_request_lines WHERE request_id=$1`, [id]);
    const day = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
    for (const l of lines.rows) {
      const s = await client.query(
        `SELECT qty, status, COALESCE((SELECT SUM(x.qty) FROM sales_lifts x WHERE x.sales_sauda_id = sales_sauda.id),0) AS lifted FROM sales_sauda WHERE id=$1 FOR UPDATE`,
        [l.sales_sauda_id]
      );
      const row = s.rows[0];
      if (!row || row.status === "cancelled") throw new Error("A sauda in this request was cancelled. Reject the request instead.");
      const pending = Number(row.qty) - Number(row.lifted);
      if (Number(l.qty) > pending) throw new Error(`Sauda #${l.sales_sauda_id} has only ${pending} pending now`);
      await client.query(
        `INSERT INTO sales_lifts (sales_sauda_id, qty, lift_date, bill_no, created_by, dispatch_request_id) VALUES ($1,$2,$3::date,$4,$5,$6)`,
        [l.sales_sauda_id, l.qty, day, inv, user.name, id]
      );
      const now = Number(row.lifted) + Number(l.qty);
      await client.query(`UPDATE sales_sauda SET sold_qty=$2, status = CASE WHEN $2 >= qty THEN 'closed' ELSE status END WHERE id=$1`, [l.sales_sauda_id, now]);
    }
    await client.query(`UPDATE dispatch_requests SET status='invoiced', invoice_no=$2, invoiced_by=$3, invoiced_at=now() WHERE id=$1`, [id, inv, user.name]);
    await client.query("COMMIT");
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    await client.query("ROLLBACK");
    return NextResponse.json({ error: e.message || "Could not save" }, { status: 400 });
  } finally {
    client.release();
  }
}

export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { getSessionUser } from "@/lib/session";

// Confirm a dispatch: the rep says which saudas, and how much of each, go on this truck.
export async function POST(req: NextRequest) {
  const user = getSessionUser();
  if (!user || (user.role !== "sales" && user.role !== "admin")) {
    return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  }
  const { lines, bill_no, lift_date } = await req.json();
  const items: { sales_sauda_id: number; qty: number }[] = (Array.isArray(lines) ? lines : []).filter(
    (l: any) => Number(l.qty) > 0
  );
  if (items.length === 0) return NextResponse.json({ error: "Enter a quantity for at least one sauda" }, { status: 400 });

  const day: string = lift_date || new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    for (const l of items) {
      const r = await client.query(
        `SELECT id, qty, status, created_by,
                COALESCE((SELECT SUM(x.qty) FROM sales_lifts x WHERE x.sales_sauda_id = sales_sauda.id), 0) AS lifted
         FROM sales_sauda WHERE id = $1 FOR UPDATE`,
        [l.sales_sauda_id]
      );
      const s = r.rows[0];
      if (!s || (user.role === "sales" && s.created_by !== user.name)) throw new Error("Sauda not found");
      if (s.status === "cancelled") throw new Error("A cancelled sauda cannot be lifted");
      const pending = Number(s.qty) - Number(s.lifted);
      if (Number(l.qty) > pending) throw new Error(`Only ${pending} pending on sauda #${s.id}`);
      await client.query(
        `INSERT INTO sales_lifts (sales_sauda_id, qty, lift_date, bill_no, created_by) VALUES ($1,$2,$3::date,$4,$5)`,
        [s.id, Number(l.qty), day, bill_no || null, user.name]
      );
      const nowLifted = Number(s.lifted) + Number(l.qty);
      await client.query(
        `UPDATE sales_sauda SET sold_qty = $2, status = CASE WHEN $2 >= qty THEN 'closed' ELSE status END WHERE id = $1`,
        [s.id, nowLifted]
      );
    }
    await client.query("COMMIT");
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    await client.query("ROLLBACK");
    return NextResponse.json({ error: e.message || "Could not save" }, { status: 400 });
  } finally {
    client.release();
  }
}

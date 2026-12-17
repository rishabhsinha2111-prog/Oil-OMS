export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { pool } from "@/lib/db";
import { getSessionUser } from "@/lib/session";

// The warehouse confirms what actually arrived on a vehicle. Only the received quantity counts in stock;
// the shortfall goes back to pending purchase (and back to the party's "to indent") because the indent shrinks to what was received.
export async function POST(req: NextRequest) {
  const user = getSessionUser();
  if (!user || !["warehouse", "purchase", "admin"].includes(user.role)) return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  const { batch_id, lines } = await req.json();
  const list: { ids: number[]; received: number }[] = Array.isArray(lines) ? lines : [];
  if (!batch_id || list.length === 0) return NextResponse.json({ error: "Nothing to receive" }, { status: 400 });

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const rows = (await client.query(
      `SELECT id, warehouse, qty, status, received_at FROM indent_sauda WHERE batch_id = $1 AND warehouse IN ('Jejuri','Mumbai','Nagpur') FOR UPDATE`, [batch_id])).rows;
    if (rows.length === 0) throw new Error("Vehicle not found");
    if (user.role === "warehouse" && rows.some((r) => r.warehouse !== user.warehouse)) throw new Error("This vehicle is not for your warehouse");
    const open = rows.filter((r) => r.status !== "cancelled" && !r.received_at);
    if (open.length === 0) throw new Error("This vehicle is already received");
    const covered = new Set<number>();
    for (const l of list) {
      const rec = Number(l.received);
      if (!(rec >= 0) || !Number.isFinite(rec)) throw new Error("Enter a valid received quantity");
      const mine = open.filter((r) => (l.ids || []).includes(r.id));
      if (mine.length === 0) throw new Error("Line not found on this vehicle");
      const total = mine.reduce((a, r) => a + Number(r.qty), 0);
      if (rec > total) throw new Error(`Received (${rec}) cannot be more than indented (${total})`);
      // spread the received quantity over the rows in order; the shortfall comes off the last rows first
      let left = rec;
      for (const r of mine) {
        const take = Math.min(left, Number(r.qty));
        left -= take;
        if (take === 0) await client.query(`UPDATE indent_sauda SET qty = 0, status = 'cancelled', received_at = now(), received_by = $2 WHERE id = $1`, [r.id, user.name]);
        else await client.query(`UPDATE indent_sauda SET qty = $3, received_at = now(), received_by = $2 WHERE id = $1`, [r.id, user.name, take]);
        covered.add(r.id);
      }
    }
    if (open.some((r) => !covered.has(r.id))) throw new Error("Enter the received quantity for every line");
    await client.query("COMMIT");
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    await client.query("ROLLBACK");
    return NextResponse.json({ error: e.message || "Failed" }, { status: 400 });
  } finally { client.release(); }
}

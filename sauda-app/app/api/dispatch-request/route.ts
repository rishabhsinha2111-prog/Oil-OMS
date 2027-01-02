export const dynamic = "force-dynamic";

import { effRsm } from "@/lib/rsm";
import { NextRequest, NextResponse } from "next/server";
import { itemLabel } from "@/lib/shortname";
import { pool, query } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { WAREHOUSES } from "@/lib/warehouses";
import { dispatchTabsFor, allowedStatuses } from "@/lib/perm";

// List dispatch requests. Reps see their own; accounts (purchase role) and admin see all.
export async function GET(req: NextRequest) {
  const user = getSessionUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const status = req.nextUrl.searchParams.get("status"); // pending | approved | invoiced | all
  const params: any[] = [];
  let where = "WHERE 1=1";
  if (user.role === "sales") { params.push(user.name); where += ` AND dr.requested_by = $${params.length}`; }
  if (user.role === "warehouse") { params.push(user.warehouse || ""); where += ` AND dr.warehouse = $${params.length} AND dr.status IN ('approved','dispatched')`; }
  const allowed = allowedStatuses(await dispatchTabsFor(user));
  if (allowed) { params.push(allowed); where += ` AND dr.status = ANY($${params.length})`; }
  if (status && status !== "all") { params.push(status); where += ` AND dr.status = $${params.length}`; }
  const rows = await query(
    `SELECT dr.id, dr.status, dr.rsm, dr.requested_by, dr.requested_at, dr.decided_by, dr.decided_at, dr.reject_reason,
            dr.invoice_no, dr.vehicle_no, dr.invoiced_at, dr.notes, dr.warehouse, dr.hold_reason, p.name AS party_name,
            (SELECT json_agg(json_build_object('sales_sauda_id', l.sales_sauda_id, 'qty', l.qty, 'rate', ss.rate, 'item', ${itemLabel(user.role)}) ORDER BY i.name, l.id)
               FROM dispatch_request_lines l JOIN sales_sauda ss ON ss.id = l.sales_sauda_id JOIN items i ON i.id = ss.item_id
              WHERE l.request_id = dr.id) AS lines
     FROM dispatch_requests dr JOIN parties p ON p.id = dr.party_id
     ${where}
     ORDER BY dr.requested_at DESC LIMIT 500`,
    params
  );
  // Warehouse managers see quantities only, never pricing.
  if (user.role === "warehouse") {
    for (const r of rows as any[]) for (const l of r.lines ?? []) delete l.rate;
  }
  return NextResponse.json(rows);
}

// A rep asks for a dispatch for one party, across any of the party's open saudas.
export async function POST(req: NextRequest) {
  const user = getSessionUser();
  if (!user || (user.role !== "sales" && user.role !== "admin")) return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  const { lines, notes, warehouse } = await req.json();
  if (!(WAREHOUSES as readonly string[]).includes(String(warehouse))) return NextResponse.json({ error: "Choose the warehouse" }, { status: 400 });
  const items: { sales_sauda_id: number; qty: number }[] = (Array.isArray(lines) ? lines : []).filter((l: any) => Number(l.qty) > 0);
  if (items.length === 0) return NextResponse.json({ error: "Enter a quantity for at least one sauda" }, { status: 400 });

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    let partyId: number | null = null;
    let rsm: string | null = null;
    const seen = new Map<number, number>();
    for (const l of items) {
      const r = await client.query(
        `SELECT ss.id, ss.qty, ss.status, ss.approval_status, ss.created_by, ss.party_id, ${effRsm("p", "ss")} AS salesman_name,
                COALESCE((SELECT SUM(x.qty) FROM sales_lifts x WHERE x.sales_sauda_id = ss.id),0) AS lifted,
                COALESCE((SELECT SUM(x.qty) FROM dispatch_request_lines x JOIN dispatch_requests d ON d.id = x.request_id
                          WHERE x.sales_sauda_id = ss.id AND d.status IN ('pending','approved')),0) AS requested
         FROM sales_sauda ss JOIN parties p ON p.id = ss.party_id WHERE ss.id = $1 FOR UPDATE OF ss`,
        [l.sales_sauda_id]
      );
      const s = r.rows[0];
      if (!s || (user.role === "sales" && s.created_by !== user.name)) throw new Error("Sauda not found");
      if (s.status !== "booked" || s.approval_status !== "approved") throw new Error("Only approved, open saudas can be dispatched");
      if (partyId !== null && partyId !== s.party_id) throw new Error("One request can cover only one party");
      partyId = s.party_id;
      rsm = (s.salesman_name || "").trim() || user.name;
      const free = Number(s.qty) - Number(s.lifted) - Number(s.requested) - (seen.get(s.id) ?? 0);
      if (Number(l.qty) > free) throw new Error(`Only ${free} left to request on sauda #${s.id}`);
      seen.set(s.id, (seen.get(s.id) ?? 0) + Number(l.qty));
    }
    const ins = await client.query(
      `INSERT INTO dispatch_requests (party_id, rsm, requested_by, notes, warehouse) VALUES ($1,$2,$3,$4,$5) RETURNING id`,
      [partyId, rsm, user.name, notes || null, warehouse]
    );
    for (const l of items) {
      await client.query(`INSERT INTO dispatch_request_lines (request_id, sales_sauda_id, qty) VALUES ($1,$2,$3)`, [ins.rows[0].id, l.sales_sauda_id, Number(l.qty)]);
    }
    await client.query("COMMIT");
    return NextResponse.json({ ok: true, id: ins.rows[0].id });
  } catch (e: any) {
    await client.query("ROLLBACK");
    return NextResponse.json({ error: e.message || "Could not save" }, { status: 400 });
  } finally {
    client.release();
  }
}

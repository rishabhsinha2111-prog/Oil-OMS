export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { itemLabel } from "@/lib/shortname";
import { query } from "@/lib/db";
import { getSessionUser } from "@/lib/session";

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const user = getSessionUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const id = Number(params.id);
  if (!Number.isInteger(id)) return NextResponse.json({ error: "Bad id" }, { status: 400 });

  const rows = await query<any>(
    `SELECT ss.*, p.name AS party_name, p.location AS party_location, ${itemLabel(user.role)} AS item_name,
            COALESCE((SELECT SUM(l.qty) FROM sales_lifts l WHERE l.sales_sauda_id = ss.id), 0) AS lifted_qty
     FROM sales_sauda ss
     JOIN parties p ON p.id = ss.party_id
     JOIN items i ON i.id = ss.item_id
     WHERE ss.id = $1`,
    [id]
  );
  const s = rows[0];
  if (!s || (user.role === "sales" && s.created_by !== user.name)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const lifts = await query(
    `SELECT id, qty, lift_date, bill_no, created_by FROM sales_lifts WHERE sales_sauda_id = $1 ORDER BY lift_date, id`,
    [id]
  );
  const requests = await query(
    `SELECT dr.id, dr.status, dr.requested_at, dr.invoice_no, dr.reject_reason, l.qty
     FROM dispatch_request_lines l JOIN dispatch_requests dr ON dr.id = l.request_id
     WHERE l.sales_sauda_id = $1 ORDER BY dr.requested_at DESC`,
    [id]
  );
  return NextResponse.json({ sauda: s, lifts, requests });
}

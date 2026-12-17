export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getSessionUser } from "@/lib/session";

export async function GET(req: NextRequest) {
  const user = getSessionUser();
  if (!user || user.role !== "admin") return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  const st = req.nextUrl.searchParams.get("status") || "pending";
  const where = st === "all" ? "ss.approval_status IN ('pending','approved','rejected')" : `ss.approval_status = '${st === "approved" ? "approved" : st === "rejected" ? "rejected" : "pending"}'`;
  const rows = await query(
    `SELECT ss.id, ss.qty, ss.rate, ss.list_rate, ss.booking_date::text AS booking_date, ss.created_by, ss.approval_status, ss.approved_by,
            ss.approved_on::text AS approved_on, ss.reject_reason,
            COALESCE(NULLIF(btrim(p.salesman_name),''), ss.created_by) AS rsm,
            p.name AS party_name, i.name AS item_name
     FROM sales_sauda ss
     JOIN parties p ON p.id = ss.party_id
     JOIN items i ON i.id = ss.item_id
     WHERE ${where} ${st === "pending" ? "" : "AND ss.approved_on >= now() - interval '30 days'"}
     ORDER BY rsm, p.name, ss.booking_date DESC, ss.id DESC LIMIT 1500`
  );
  return NextResponse.json(rows);
}

export async function POST(req: NextRequest) {
  const user = getSessionUser();
  if (!user || user.role !== "admin") return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  const { ids, action, reason } = await req.json();
  const list: number[] = (Array.isArray(ids) ? ids : []).map(Number).filter((n) => Number.isInteger(n));
  if (list.length === 0) return NextResponse.json({ error: "Nothing selected" }, { status: 400 });
  if (action === "reject" && !String(reason || "").trim()) return NextResponse.json({ error: "A reason is required to reject" }, { status: 400 });

  const rows =
    action === "approve"
      ? await query(
          `UPDATE sales_sauda SET approval_status = 'approved', approved_by = $2, approved_on = now()
           WHERE id = ANY($1::int[]) AND approval_status = 'pending' AND status = 'booked' RETURNING id`,
          [list, user.name]
        )
      : action === "reject"
      ? await query(
          `UPDATE sales_sauda SET approval_status = 'rejected', approved_by = $2, approved_on = now(), reject_reason = $3,
                  status = 'cancelled', cancel_reason = $3, cancelled_qty = 0, cancelled_on = (now() AT TIME ZONE 'Asia/Kolkata')::date
           WHERE id = ANY($1::int[]) AND approval_status = 'pending' AND status = 'booked' RETURNING id`,
          [list, user.name, String(reason).trim()]
        )
      : null;
  if (rows === null) return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  return NextResponse.json({ ok: true, changed: rows.length });
}

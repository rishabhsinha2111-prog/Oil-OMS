export const dynamic = "force-dynamic";

import { mappedTo, rsmNameOf } from "@/lib/rsm";
import { NextRequest, NextResponse } from "next/server";
import { itemLabel } from "@/lib/shortname";
import { query } from "@/lib/db";
import { getSessionUser } from "@/lib/session";

export async function GET() {
  const user = getSessionUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  // Sales reps see only their own bookings. Admin sees everything.
  const base = `SELECT ss.*, p.name AS party_name, p.location AS party_location, ${itemLabel(user.role)} AS item_name, i.category AS item_category,
            COALESCE((SELECT SUM(l.qty) FROM sales_lifts l WHERE l.sales_sauda_id = ss.id), 0) AS lifted_qty,
            COALESCE((SELECT SUM(x.qty) FROM dispatch_request_lines x JOIN dispatch_requests d ON d.id = x.request_id
                      WHERE x.sales_sauda_id = ss.id AND d.status IN ('pending','approved')), 0) AS requested_qty
     FROM sales_sauda ss
     JOIN parties p ON p.id = ss.party_id
     JOIN items i ON i.id = ss.item_id`;
  const rows =
    user.role === "admin"
      ? await query(`${base} ORDER BY ss.booking_date, ss.id`)
      : await query(`${base} WHERE ss.created_by = $1 ORDER BY ss.booking_date, ss.id`, [user.name]);

  return NextResponse.json(rows);
}

export async function POST(req: NextRequest) {
  const user = getSessionUser();
  if (!user || (user.role !== "sales" && user.role !== "admin")) {
    return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  }

  const { party_id, item_id, qty, rate, payment_terms, location, booking_date, notes, list_rate } =
    await req.json();

  if (!party_id || !item_id || !qty || !rate) {
    return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
  }

  // Reps can only book for parties mapped to them in the customer master (admin can book for any).
  if (user.role === "sales") {
    const ok = await query(
      `SELECT 1 FROM parties
       WHERE id = $1 AND ${mappedTo("parties", "$2")}`,
      [party_id, await rsmNameOf(user.name)]
    );
    if (ok.length === 0) {
      return NextResponse.json({ error: "This party is not mapped to you. Ask admin to map it first." }, { status: 403 });
    }
  }

  // Sales saudas run for 45 days from the booking date.
  const bookedOn: string = booking_date || new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
  const expiry = new Date(bookedOn + "T00:00:00Z");
  expiry.setUTCDate(expiry.getUTCDate() + 45);

  const rows = await query(
    `INSERT INTO sales_sauda
      (party_id, item_id, qty, rate, payment_terms, location, booking_date, created_by, notes, expiry_date, approval_status, approved_by, approved_on, list_rate)
     VALUES ($1,$2,$3,$4,$5,$6, $7::date, $8, $9, $10::date,
             CASE WHEN $11 = 'admin' THEN 'approved' ELSE 'pending' END,
             CASE WHEN $11 = 'admin' THEN $8 ELSE NULL END,
             CASE WHEN $11 = 'admin' THEN now() ELSE NULL END, $12)
     RETURNING *`,
    [party_id, item_id, qty, rate, payment_terms ?? null, location ?? null, bookedOn, user.name, notes ?? null, expiry.toISOString().slice(0, 10), user.role, Number(list_rate) > 0 ? Number(list_rate) : null]
  );

  return NextResponse.json(rows[0]);
}

export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getSessionUser } from "@/lib/session";

export async function GET() {
  const user = getSessionUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  // Sales reps see only their own bookings. Admin sees everything.
  const rows =
    user.role === "admin"
      ? await query(
          `SELECT ss.*, p.name AS party_name, i.name AS item_name
           FROM sales_sauda ss
           JOIN parties p ON p.id = ss.party_id
           JOIN items i ON i.id = ss.item_id
           ORDER BY ss.created_at DESC`
        )
      : await query(
          `SELECT ss.*, p.name AS party_name, i.name AS item_name
           FROM sales_sauda ss
           JOIN parties p ON p.id = ss.party_id
           JOIN items i ON i.id = ss.item_id
           WHERE ss.created_by = $1
           ORDER BY ss.created_at DESC`,
          [user.name]
        );

  return NextResponse.json(rows);
}

export async function POST(req: NextRequest) {
  const user = getSessionUser();
  if (!user || (user.role !== "sales" && user.role !== "admin")) {
    return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  }

  const { party_id, item_id, qty, rate, payment_terms, location, booking_date, notes } =
    await req.json();

  if (!party_id || !item_id || !qty || !rate) {
    return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
  }

  // Reps can only book for parties mapped to them in the customer master (admin can book for any).
  if (user.role === "sales") {
    const ok = await query(
      `SELECT 1 FROM parties
       WHERE id = $1
         AND lower(btrim(regexp_replace(coalesce(salesman_name,''), '\\s+', ' ', 'g'))) =
             lower(btrim(regexp_replace($2::text, '\\s+', ' ', 'g')))`,
      [party_id, user.name]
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
      (party_id, item_id, qty, rate, payment_terms, location, booking_date, created_by, notes, expiry_date)
     VALUES ($1,$2,$3,$4,$5,$6, $7::date, $8, $9, $10::date)
     RETURNING *`,
    [party_id, item_id, qty, rate, payment_terms ?? null, location ?? null, bookedOn, user.name, notes ?? null, expiry.toISOString().slice(0, 10)]
  );

  return NextResponse.json(rows[0]);
}

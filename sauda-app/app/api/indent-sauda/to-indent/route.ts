export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getSessionUser } from "@/lib/session";

// Sales saudas that still have quantity not yet indented (sold, not yet indented).
export async function GET() {
  const user = getSessionUser();
  if (!user || (user.role !== "purchase" && user.role !== "admin")) {
    return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  }
  const rows = await query(
    `SELECT ss.id, ss.qty, ss.rate, ss.booking_date, ss.expiry_date, ss.created_by AS salesman,
            p.name AS party_name, i.id AS item_id, i.name AS item_name, i.report_product_id,
            COALESCE(ind.indented, 0) AS indented,
            ss.qty - COALESCE(ind.indented, 0) AS to_indent
     FROM sales_sauda ss
     JOIN parties p ON p.id = ss.party_id
     JOIN items i ON i.id = ss.item_id
     LEFT JOIN (SELECT sales_sauda_id, SUM(qty) AS indented FROM indent_sauda
                WHERE status IN ('pending','fulfilled') AND sales_sauda_id IS NOT NULL GROUP BY sales_sauda_id) ind
            ON ind.sales_sauda_id = ss.id
     WHERE ss.status = 'booked' AND ss.approval_status = 'approved' AND ss.qty - COALESCE(ind.indented, 0) > 0
     ORDER BY i.name, p.name, ss.booking_date, ss.id`
  );
  return NextResponse.json(rows);
}

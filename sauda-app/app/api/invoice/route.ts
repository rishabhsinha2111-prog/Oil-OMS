export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getSessionUser } from "@/lib/session";

// Ganesh enters the invoice number against a DD indent; that takes the quantity out of Transit.
export async function POST(req: NextRequest) {
  const user = getSessionUser();
  if (!user || (user.role !== "purchase" && user.role !== "admin")) return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  const { batch_id, invoice_no } = await req.json();
  const inv = String(invoice_no || "").trim();
  if (!batch_id || !inv) return NextResponse.json({ error: "Enter the invoice number" }, { status: 400 });
  const rows = await query(
    `UPDATE indent_sauda SET invoice_no = $2, invoiced_at = now()
     WHERE batch_id = $1 AND warehouse = 'DD' AND invoice_no IS NULL AND status <> 'cancelled' RETURNING id`,
    [batch_id, inv]
  );
  if (rows.length === 0) return NextResponse.json({ error: "No DD lines waiting for an invoice on this indent" }, { status: 404 });
  return NextResponse.json({ ok: true, lines: rows.length });
}

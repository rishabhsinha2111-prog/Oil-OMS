export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getSessionUser } from "@/lib/session";

// Accounts approve or reject a pending dispatch request. The requester can cancel their own pending request.
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const user = getSessionUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { action, reason } = await req.json();
  const id = Number(params.id);
  const accounts = user.role === "purchase" || user.role === "admin";

  let rows: any[] = [];
  if (action === "approve" && accounts) {
    rows = await query(`UPDATE dispatch_requests SET status='approved', decided_by=$2, decided_at=now() WHERE id=$1 AND status='pending' RETURNING id`, [id, user.name]);
  } else if (action === "reject" && accounts) {
    if (!String(reason || "").trim()) return NextResponse.json({ error: "A reason is required to reject" }, { status: 400 });
    rows = await query(`UPDATE dispatch_requests SET status='rejected', decided_by=$2, decided_at=now(), reject_reason=$3 WHERE id=$1 AND status IN ('pending','approved') RETURNING id`, [id, user.name, String(reason).trim()]);
  } else if (action === "cancel") {
    rows = await query(`UPDATE dispatch_requests SET status='cancelled', decided_by=$2, decided_at=now() WHERE id=$1 AND status='pending' AND ($3 OR requested_by=$2) RETURNING id`, [id, user.name, accounts]);
  } else {
    return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  }
  if (rows.length === 0) return NextResponse.json({ error: "Request not found or already decided" }, { status: 404 });
  return NextResponse.json({ ok: true });
}

export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { dispatchTabsFor, canSeeStatus } from "@/lib/perm";

// Accounts approve, hold or reject. The requester can cancel their own pending request.
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const user = getSessionUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const { action, reason } = await req.json();
  const id = Number(params.id);
  const accounts = user.role === "purchase" || user.role === "admin";
  const why = String(reason || "").trim();

  if (accounts && action !== "cancel") {
    const cur = await query<{ status: string }>(`SELECT status FROM dispatch_requests WHERE id=$1`, [id]);
    if (cur[0] && !canSeeStatus(await dispatchTabsFor(user), cur[0].status)) return NextResponse.json({ error: "You do not have access to this tab" }, { status: 403 });
  }
  let rows: any[] = [];
  if (action === "approve" && accounts) {
    rows = await query(`UPDATE dispatch_requests SET status='approved', decided_by=$2, decided_at=now(), hold_reason=NULL WHERE id=$1 AND status IN ('pending','held') RETURNING id`, [id, user.name]);
  } else if (action === "hold" && accounts) {
    if (!why) return NextResponse.json({ error: "A reason is required to hold" }, { status: 400 });
    rows = await query(`UPDATE dispatch_requests SET status='held', decided_by=$2, decided_at=now(), hold_reason=$3 WHERE id=$1 AND status IN ('pending','approved') RETURNING id`, [id, user.name, why]);
  } else if (action === "reject" && accounts) {
    if (!why) return NextResponse.json({ error: "A reason is required to reject" }, { status: 400 });
    rows = await query(`UPDATE dispatch_requests SET status='rejected', decided_by=$2, decided_at=now(), reject_reason=$3 WHERE id=$1 AND status IN ('pending','held','approved') RETURNING id`, [id, user.name, why]);
  } else if (action === "cancel") {
    rows = await query(`UPDATE dispatch_requests SET status='cancelled', decided_by=$2, decided_at=now() WHERE id=$1 AND status IN ('pending','held') AND ($3 OR requested_by=$2) RETURNING id`, [id, user.name, accounts]);
  } else {
    return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  }
  if (rows.length === 0) return NextResponse.json({ error: "Request not found or not in a state that allows this" }, { status: 404 });
  return NextResponse.json({ ok: true });
}

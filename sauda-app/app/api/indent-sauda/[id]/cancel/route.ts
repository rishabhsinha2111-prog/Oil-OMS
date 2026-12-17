export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getSessionUser } from "@/lib/session";

export async function POST(_req: NextRequest, { params }: { params: { id: string } }) {
  const user = getSessionUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const ownershipClause = user.role === "admin" ? "" : "AND created_by = $2";
  const paramsArr = user.role === "admin" ? [params.id] : [params.id, user.name];

  const rows = await query(
    `UPDATE indent_sauda SET status = 'cancelled'
     WHERE id = $1 AND status = 'pending' AND received_at IS NULL ${ownershipClause}
     RETURNING *`,
    paramsArr
  );

  if (rows.length === 0) {
    return NextResponse.json({ error: "Indent not found, already resolved, or not yours" }, { status: 404 });
  }

  return NextResponse.json(rows[0]);
}

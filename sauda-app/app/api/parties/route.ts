export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getSessionUser } from "@/lib/session";

export async function GET() {
  const user = getSessionUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  // A sales rep only sees the parties mapped to them in the customer master.
  const rows =
    user.role === "sales"
      ? await query(
          `SELECT id, name, location, status FROM parties
           WHERE lower(btrim(regexp_replace(coalesce(salesman_name,''), '\\s+', ' ', 'g'))) =
                 lower(btrim(regexp_replace($1::text, '\\s+', ' ', 'g')))
           AND status <> 'inactive'
           ORDER BY name`,
          [user.name]
        )
      : await query(`SELECT id, name, location, status FROM parties WHERE status <> 'inactive' ORDER BY name`);
  return NextResponse.json(rows);
}

// Quick-add from the Sales Sauda entry form.
// New parties land as pending_review so they don't silently pollute the master -
// an admin/Ganesh confirms them later.
export async function POST(req: NextRequest) {
  const user = getSessionUser();
  if (!user || user.role === "purchase") {
    return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  }

  const { name, location } = await req.json();
  if (!name) {
    return NextResponse.json({ error: "Party name required" }, { status: 400 });
  }

  const rows = await query(
    `INSERT INTO parties (name, location, status, created_by, salesman_name)
     VALUES ($1, $2, 'pending_review', $3, $4)
     ON CONFLICT (name, location) DO UPDATE SET name = EXCLUDED.name
     RETURNING id, name, location, status`,
    [name, location ?? null, user.name, user.role === "sales" ? user.name : null]
  );

  return NextResponse.json(rows[0]);
}

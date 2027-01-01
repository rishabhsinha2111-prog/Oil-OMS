export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getSessionUser } from "@/lib/session";

function admin() {
  const u = getSessionUser();
  return u && u.role === "admin" ? u : null;
}

// Customer master (admin only): every party with its RSM, plus the list of sales logins.
export async function GET() {
  if (!admin()) return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  const parties = await query(
    `SELECT id, name, location, status, salesman_name FROM parties ORDER BY name, location`
  );
  const ex = await query(`SELECT party_id, rsm_name FROM party_rsms ORDER BY rsm_name`);
  const extra = new Map<number, string[]>();
  ex.forEach((e: any) => { if (!extra.has(e.party_id)) extra.set(e.party_id, []); extra.get(e.party_id)!.push(e.rsm_name); });
  parties.forEach((p: any) => { p.extra_rsms = extra.get(p.id) || []; });
  const reps = await query(`SELECT DISTINCT COALESCE(NULLIF(btrim(rsm_name),''), name) AS name FROM users WHERE role = 'sales' AND active = true ORDER BY 1`);
  return NextResponse.json({ parties, reps: reps.map((r: any) => r.name) });
}

// Add a customer.
export async function POST(req: NextRequest) {
  if (!admin()) return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  const b = await req.json();
  const name = String(b.name || "").trim();
  const location = String(b.location || "").trim() || null;
  const rsm = String(b.salesman_name || "").trim() || null;
  if (!name) return NextResponse.json({ error: "Customer name required" }, { status: 400 });
  const dup = await query(
    `SELECT id FROM parties WHERE lower(btrim(name)) = lower($1) AND coalesce(lower(location),'') = coalesce(lower($2::text),'')`,
    [name, location]
  );
  if (dup.length) return NextResponse.json({ error: "This customer already exists" }, { status: 400 });
  await query(
    `INSERT INTO parties (name, location, status, created_by, salesman_name) VALUES ($1,$2,'active','Admin',$3)`,
    [name, location, rsm]
  );
  return NextResponse.json({ ok: true });
}

// Change a customer's RSM, or switch it off / on. Nothing is deleted.
export async function PATCH(req: NextRequest) {
  if (!admin()) return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  const b = await req.json();
  const id = Number(b.id);
  if (!id) return NextResponse.json({ error: "Customer id missing" }, { status: 400 });
  if (b.salesman_name !== undefined) {
    const rsm = String(b.salesman_name || "").trim() || null;
    await query(`UPDATE parties SET salesman_name = $2 WHERE id = $1`, [id, rsm]);
  }
  if (b.active !== undefined) {
    await query(`UPDATE parties SET status = $2 WHERE id = $1`, [id, b.active ? "active" : "inactive"]);
  }
  if (b.extra_rsms !== undefined) {
    const list: string[] = Array.from(new Set((b.extra_rsms as string[]).map((x) => String(x).trim()).filter(Boolean)));
    await query(`DELETE FROM party_rsms WHERE party_id = $1`, [id]);
    for (const n of list) {
      await query(`INSERT INTO party_rsms (party_id, rsm_name) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [id, n]);
    }
  }
  return NextResponse.json({ ok: true });
}

// Bulk move: all customers currently under one RSM name go to another.
export async function PUT(req: NextRequest) {
  if (!admin()) return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  const { from, to } = await req.json();
  if (!from || !to) return NextResponse.json({ error: "Choose both names" }, { status: 400 });
  const r = await query(
    `UPDATE parties SET salesman_name = $2 WHERE lower(btrim(salesman_name)) = lower(btrim($1)) RETURNING id`,
    [from, to]
  );
  await query(`UPDATE party_rsms SET rsm_name = $2 WHERE lower(btrim(rsm_name)) = lower(btrim($1))`, [from, to]);
  return NextResponse.json({ ok: true, moved: r.length });
}

export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getSessionUser } from "@/lib/session";

const ROLES = ["admin", "purchase", "sales", "warehouse"];
const WHS = ["Jejuri", "Mumbai", "Nagpur"];

function admin() {
  const u = getSessionUser();
  return u && u.role === "admin" ? u : null;
}

export async function GET() {
  if (!admin()) return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  const rows = await query(`SELECT id, name, role, pin, active, warehouse FROM users ORDER BY active DESC, role, name`);
  return NextResponse.json(rows);
}

// Add a user.
export async function POST(req: NextRequest) {
  if (!admin()) return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  const b = await req.json();
  const name = String(b.name || "").trim().replace(/\s+/g, " ");
  const role = String(b.role || "");
  const pin = String(b.pin || "").trim();
  const warehouse = role === "warehouse" ? String(b.warehouse || "") : null;
  if (!name) return NextResponse.json({ error: "Enter the name" }, { status: 400 });
  if (!ROLES.includes(role)) return NextResponse.json({ error: "Choose the role" }, { status: 400 });
  if (!/^\d{4}$/.test(pin)) return NextResponse.json({ error: "PIN must be exactly 4 digits" }, { status: 400 });
  if (role === "warehouse" && !WHS.includes(warehouse || "")) return NextResponse.json({ error: "Choose the warehouse for this login" }, { status: 400 });
  const dup = await query(`SELECT 1 FROM users WHERE lower(name) = lower($1)`, [name]);
  if (dup.length) return NextResponse.json({ error: "A user with this name already exists" }, { status: 409 });
  const rows = await query(`INSERT INTO users (name, role, pin, active, warehouse) VALUES ($1,$2,$3,true,$4) RETURNING id`, [name, role, pin, warehouse]);
  return NextResponse.json({ ok: true, id: (rows[0] as any).id });
}

// Change a PIN or switch a user on/off.
export async function PATCH(req: NextRequest) {
  const me = admin();
  if (!me) return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  const b = await req.json();
  const id = Number(b.id);
  if (!id) return NextResponse.json({ error: "Choose a user" }, { status: 400 });
  if (b.pin !== undefined) {
    if (!/^\d{4}$/.test(String(b.pin))) return NextResponse.json({ error: "PIN must be exactly 4 digits" }, { status: 400 });
    await query(`UPDATE users SET pin = $2 WHERE id = $1`, [id, String(b.pin)]);
  }
  if (b.active !== undefined) {
    if (id === me.id && !b.active) return NextResponse.json({ error: "You cannot switch off your own login" }, { status: 400 });
    await query(`UPDATE users SET active = $2 WHERE id = $1`, [id, !!b.active]);
  }
  return NextResponse.json({ ok: true });
}

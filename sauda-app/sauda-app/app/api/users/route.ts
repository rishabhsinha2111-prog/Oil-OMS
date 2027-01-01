export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { pool, query } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { DISPATCH_TABS } from "@/lib/perm";

const ROLES = ["admin", "purchase", "sales", "warehouse"];
const WHS = ["Jejuri", "Mumbai", "Nagpur"];

function admin() {
  const u = getSessionUser();
  return u && u.role === "admin" ? u : null;
}

export async function GET() {
  if (!admin()) return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  const rows = await query(`SELECT id, name, role, pin, active, warehouse, dispatch_tabs, COALESCE(NULLIF(btrim(rsm_name),''), name) AS rsm_name FROM users ORDER BY active DESC, role, name`);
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
  const rsmName = role === "sales" ? String(b.rsm_name || "").trim().replace(/\s+/g, " ") || name : null;
  if (!name) return NextResponse.json({ error: "Enter the name" }, { status: 400 });
  if (!ROLES.includes(role)) return NextResponse.json({ error: "Choose the role" }, { status: 400 });
  if (!/^\d{4}$/.test(pin)) return NextResponse.json({ error: "PIN must be exactly 4 digits" }, { status: 400 });
  if (role === "warehouse" && !WHS.includes(warehouse || "")) return NextResponse.json({ error: "Choose the warehouse for this login" }, { status: 400 });
  const dup = await query(`SELECT 1 FROM users WHERE lower(name) = lower($1)`, [name]);
  if (dup.length) return NextResponse.json({ error: "A user with this name already exists" }, { status: 409 });
  const rows = await query(`INSERT INTO users (name, role, pin, active, warehouse, rsm_name) VALUES ($1,$2,$3,true,$4,$5) RETURNING id`, [name, role, pin, warehouse, rsmName]);
  return NextResponse.json({ ok: true, id: (rows[0] as any).id });
}

// Edit a user (name, role, warehouse, PIN) or switch them on/off.
export async function PATCH(req: NextRequest) {
  const me = admin();
  if (!me) return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  const b = await req.json();
  const id = Number(b.id);
  if (!id) return NextResponse.json({ error: "Choose a user" }, { status: 400 });
  const cur = (await query<any>(`SELECT id, name, role FROM users WHERE id = $1`, [id]))[0];
  if (!cur) return NextResponse.json({ error: "User not found" }, { status: 404 });

  if (b.pin !== undefined && !/^\d{4}$/.test(String(b.pin))) return NextResponse.json({ error: "PIN must be exactly 4 digits" }, { status: 400 });
  if (b.active !== undefined && id === me.id && !b.active) return NextResponse.json({ error: "You cannot switch off your own login" }, { status: 400 });
  let name: string | undefined;
  if (b.name !== undefined) {
    name = String(b.name).trim().replace(/\s+/g, " ");
    if (!name) return NextResponse.json({ error: "Enter the name" }, { status: 400 });
    const dup = await query(`SELECT 1 FROM users WHERE lower(name) = lower($1) AND id <> $2`, [name, id]);
    if (dup.length) return NextResponse.json({ error: "Another user already has this name" }, { status: 409 });
  }
  let role: string | undefined, warehouse: string | null | undefined;
  if (b.role !== undefined) {
    role = String(b.role);
    if (!ROLES.includes(role)) return NextResponse.json({ error: "Choose the role" }, { status: 400 });
    if (id === me.id && role !== "admin") return NextResponse.json({ error: "You cannot change your own role" }, { status: 400 });
    warehouse = role === "warehouse" ? String(b.warehouse || "") : null;
    if (role === "warehouse" && !WHS.includes(warehouse || "")) return NextResponse.json({ error: "Choose the warehouse for this login" }, { status: 400 });
  }

  let tabs: string | null | undefined;
  if (b.dispatch_tabs !== undefined) {
    const arr = Array.isArray(b.dispatch_tabs) ? b.dispatch_tabs.map(String).filter((t: string) => (DISPATCH_TABS as readonly string[]).includes(t)) : [];
    tabs = arr.length ? arr.join(",") : null; // none ticked = full access
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    if (tabs !== undefined) await client.query(`UPDATE users SET dispatch_tabs = $2 WHERE id = $1`, [id, tabs]);
    if (b.rsm_name !== undefined) {
      const rn = String(b.rsm_name).trim().replace(/\s+/g, " ");
      await client.query(`UPDATE users SET rsm_name = $2 WHERE id = $1`, [id, rn || null]);
    }
    if (b.pin !== undefined) await client.query(`UPDATE users SET pin = $2 WHERE id = $1`, [id, String(b.pin)]);
    if (b.active !== undefined) await client.query(`UPDATE users SET active = $2 WHERE id = $1`, [id, !!b.active]);
    if (role !== undefined) await client.query(`UPDATE users SET role = $2, warehouse = $3 WHERE id = $1`, [id, role, warehouse]);
    if (name !== undefined && name !== cur.name) {
      await client.query(`UPDATE users SET name = $2 WHERE id = $1`, [id, name]);
      // keep the person's own history attached to the new login name (the customer master and RSM name are not touched)
      await client.query(`UPDATE sales_sauda SET created_by = $2 WHERE created_by = $1`, [cur.name, name]);
      await client.query(`UPDATE dispatch_requests SET requested_by = $2 WHERE requested_by = $1`, [cur.name, name]);
      await client.query(`UPDATE indent_sauda SET created_by = $2 WHERE created_by = $1`, [cur.name, name]);
    }
    await client.query("COMMIT");
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    await client.query("ROLLBACK");
    return NextResponse.json({ error: e.message || "Could not save" }, { status: 500 });
  } finally { client.release(); }
}

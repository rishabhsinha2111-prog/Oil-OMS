export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { pool } from "@/lib/db";
import { getSessionUser } from "@/lib/session";

const s = (v: any) => (v === null || v === undefined ? "" : String(v).replace(/\s+/g, " ").trim());
const norm = (v: any) => s(v).toLowerCase();

// Re-upload the edited customer master.
// POST multipart: file, apply=1 to save (without apply it is only a preview).
// Rows with an ID update that customer; rows without an ID are added as new customers.
export async function POST(req: NextRequest) {
  const u = getSessionUser();
  if (!u || u.role !== "admin") return NextResponse.json({ error: "Not authorized" }, { status: 403 });

  const form = await req.formData();
  const file = form.get("file") as File | null;
  const apply = form.get("apply") === "1";
  if (!file) return NextResponse.json({ error: "Choose the Excel file first" }, { status: 400 });

  let grid: any[][];
  try {
    const wb = XLSX.read(Buffer.from(await file.arrayBuffer()), { type: "buffer" });
    grid = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: null, raw: true }) as any[][];
  } catch {
    return NextResponse.json({ error: "Could not read this file. Use the downloaded Customer_master.xlsx." }, { status: 400 });
  }
  const head = (grid[0] || []).map(norm);
  const col = (n: string) => head.indexOf(n);
  const cId = col("id"), cName = col("customer name"), cLoc = col("location"), cRsm = col("rsm"), cSt = col("status");
  if (cName < 0 || cRsm < 0) {
    return NextResponse.json({ error: "Columns not found. Keep the header row: ID, Customer Name, Location, RSM, Status." }, { status: 400 });
  }

  const client = await pool.connect();
  try {
    const cur = (await client.query(`SELECT id, name, location, salesman_name, status FROM parties`)).rows;
    const byId = new Map<number, any>(cur.map((r: any) => [r.id, r]));
    const reps = (await client.query(`SELECT name FROM users WHERE role='sales' AND active=true`)).rows.map((r: any) => r.name);
    const repMap = new Map<string, string>(reps.map((n: string) => [norm(n), n]));

    const updates: { id: number; name: string; location: string | null; rsm: string | null; status: string }[] = [];
    const adds: { name: string; location: string | null; rsm: string | null; status: string }[] = [];
    const errors: string[] = [];
    let unchanged = 0;

    for (let i = 1; i < grid.length; i++) {
      const row = grid[i] || [];
      const name = s(row[cName]);
      if (!name && !s(row[cId >= 0 ? cId : 0])) continue; // blank line
      const line = i + 1;
      const location = cLoc >= 0 ? s(row[cLoc]) || null : null;
      const rsmRaw = s(row[cRsm]);
      let rsm: string | null = null;
      const idEarly = cId >= 0 && row[cId] !== null && s(row[cId]) !== "" ? Number(row[cId]) : 0;
      const curRow = idEarly ? byId.get(idEarly) : null;
      if (rsmRaw) {
        const hit = repMap.get(rsmRaw.toLowerCase());
        if (hit) rsm = hit;
        else if (curRow && norm(curRow.salesman_name) === rsmRaw.toLowerCase()) rsm = curRow.salesman_name; // unchanged legacy name (GOA, Other...) is allowed
        else { errors.push(`Row ${line}: RSM "${rsmRaw}" is not a sales login`); continue; }
      }
      const stRaw = cSt >= 0 ? norm(row[cSt]) : "active";
      if (stRaw && stRaw !== "active" && stRaw !== "inactive") { errors.push(`Row ${line}: Status must be Active or Inactive`); continue; }
      const status = stRaw === "inactive" ? "inactive" : "active";
      if (!name) { errors.push(`Row ${line}: Customer Name is empty`); continue; }

      const id = cId >= 0 && row[cId] !== null && s(row[cId]) !== "" ? Number(row[cId]) : 0;
      if (id) {
        const c = byId.get(id);
        if (!c) { errors.push(`Row ${line}: ID ${id} does not exist (leave ID empty for a new customer)`); continue; }
        const same =
          c.name === name && (c.location ?? null) === location && (c.salesman_name ?? null) === rsm &&
          (c.status === "inactive" ? "inactive" : "active") === status;
        if (same) { unchanged++; continue; }
        updates.push({ id, name, location, rsm, status });
      } else {
        adds.push({ name, location, rsm, status });
      }
    }

    // duplicate check for adds and renames (name + location must stay unique)
    const keyOf = (n: string, l: string | null) => `${norm(n)}|${norm(l)}`;
    const after = new Map<string, number>();
    cur.forEach((r: any) => after.set(keyOf(r.name, r.location), r.id));
    for (const x of updates) {
      const c = byId.get(x.id);
      if (keyOf(c.name, c.location) !== keyOf(x.name, x.location)) {
        const o = after.get(keyOf(x.name, x.location));
        if (o && o !== x.id) errors.push(`"${x.name}" (${x.location || "no location"}) already exists`);
      }
    }
    for (const x of adds) {
      if (after.has(keyOf(x.name, x.location))) errors.push(`New customer "${x.name}" (${x.location || "no location"}) already exists`);
    }

    const summary = { update: updates.length, add: adds.length, unchanged, errors };
    if (errors.length || !apply) return NextResponse.json({ ok: !errors.length, applied: false, ...summary });

    await client.query("BEGIN");
    for (const x of updates) {
      await client.query(
        `UPDATE parties SET name=$2, location=$3, salesman_name=$4, status=$5 WHERE id=$1`,
        [x.id, x.name, x.location, x.rsm, x.status]
      );
    }
    for (const x of adds) {
      await client.query(
        `INSERT INTO parties (name, location, status, created_by, salesman_name) VALUES ($1,$2,$3,'Admin upload',$4)`,
        [x.name, x.location, x.status, x.rsm]
      );
    }
    await client.query("COMMIT");
    return NextResponse.json({ ok: true, applied: true, ...summary });
  } catch (e: any) {
    try { await client.query("ROLLBACK"); } catch {}
    return NextResponse.json({ error: e.message || "Upload failed" }, { status: 500 });
  } finally {
    client.release();
  }
}

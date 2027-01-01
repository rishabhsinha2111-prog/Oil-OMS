export const dynamic = "force-dynamic";
export const maxDuration = 60;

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
  const cId = col("id"), cName = col("customer name"), cLoc = col("location"), cRsm = col("rsm"), cSt = col("status"), cOth = col("other rsms");
  if (cName < 0 || cRsm < 0) {
    return NextResponse.json({ error: "Columns not found. Keep the header row: ID, Customer Name, Location, RSM, Status." }, { status: 400 });
  }

  const client = await pool.connect();
  try {
    const cur = (await client.query(`SELECT id, name, location, salesman_name, status FROM parties`)).rows;
    const byId = new Map<number, any>(cur.map((r: any) => [r.id, r]));
    const reps = (await client.query(`SELECT DISTINCT COALESCE(NULLIF(btrim(rsm_name),''), name) AS name FROM users WHERE role='sales' AND active=true`)).rows.map((r: any) => r.name);
    const repMap = new Map<string, string>(reps.map((n: string) => [norm(n), n]));

    const exRows = (await client.query(`SELECT party_id, rsm_name FROM party_rsms`)).rows;
    const curExtra = new Map<number, string[]>();
    exRows.forEach((e: any) => { if (!curExtra.has(e.party_id)) curExtra.set(e.party_id, []); curExtra.get(e.party_id)!.push(e.rsm_name); });
    const updates: { id: number; name: string; location: string | null; rsm: string | null; status: string; extra: string[] }[] = [];
    const adds: { name: string; location: string | null; rsm: string | null; status: string; extra: string[] }[] = [];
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
      // Other RSMs: comma separated, each must be a sales login (unchanged legacy names allowed)
      const extra: string[] = [];
      let extraBad = false;
      if (cOth >= 0 && s(row[cOth])) {
        const old = (curRow ? curExtra.get(curRow.id) || [] : []).map((x) => x.toLowerCase());
        for (const part of s(row[cOth]).split(/[,;\/]/).map((x) => x.trim()).filter(Boolean)) {
          const hit = repMap.get(part.toLowerCase());
          if (hit) { if (!extra.includes(hit)) extra.push(hit); }
          else if (old.includes(part.toLowerCase())) extra.push(part);
          else { errors.push(`Row ${line}: Other RSM "${part}" is not a sales login`); extraBad = true; }
        }
      }
      if (extraBad) continue;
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
          (c.status === "inactive" ? "inactive" : "active") === status &&
          (cOth < 0 || [...(curExtra.get(id) || [])].sort().join("|").toLowerCase() === [...extra].sort().join("|").toLowerCase());
        if (same) { unchanged++; continue; }
        updates.push({ id, name, location, rsm, status, extra });
      } else {
        adds.push({ name, location, rsm, status, extra });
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
    if (updates.length) {
      // one statement for all updates (fast), not one per row
      await client.query(
        `UPDATE parties p SET name = v.name, location = v.location, salesman_name = v.rsm, status = v.status
         FROM unnest($1::int[], $2::text[], $3::text[], $4::text[], $5::text[]) AS v(id, name, location, rsm, status)
         WHERE p.id = v.id`,
        [updates.map((x) => x.id), updates.map((x) => x.name), updates.map((x) => x.location), updates.map((x) => x.rsm), updates.map((x) => x.status)]
      );
      if (cOth >= 0) {
        await client.query(`DELETE FROM party_rsms WHERE party_id = ANY($1::int[])`, [updates.map((x) => x.id)]);
        const pid: number[] = [], nm: string[] = [];
        for (const x of updates) for (const n of x.extra) { pid.push(x.id); nm.push(n); }
        if (pid.length) await client.query(`INSERT INTO party_rsms (party_id, rsm_name) SELECT * FROM unnest($1::int[], $2::text[]) ON CONFLICT DO NOTHING`, [pid, nm]);
      }
    }
    for (const x of adds) {
      await client.query(
        `INSERT INTO parties (name, location, status, created_by, salesman_name) VALUES ($1,$2,$3,'Admin upload',$4)`,
        [x.name, x.location, x.status, x.rsm]
      );
      if (x.extra.length) {
        const nid = (await client.query(`SELECT id FROM parties WHERE name=$1 AND location IS NOT DISTINCT FROM $2`, [x.name, x.location])).rows[0].id;
        for (const n of x.extra) await client.query(`INSERT INTO party_rsms (party_id, rsm_name) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [nid, n]);
      }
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

export const dynamic = "force-dynamic";
export const maxDuration = 60;

import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { pool } from "@/lib/db";
import { getSessionUser } from "@/lib/session";

const norm = (v: any) => String(v ?? "").replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
const NOTE = "Opening balance (old data)";

function bigrams(s: string) {
  const t = s.replace(/[^a-z0-9]/g, "");
  const m = new Map<string, number>();
  for (let i = 0; i < t.length - 1; i++) m.set(t.slice(i, i + 2), (m.get(t.slice(i, i + 2)) || 0) + 1);
  return m;
}
function dice(a: Map<string, number>, b: Map<string, number>) {
  let inter = 0, ta = 0, tb = 0;
  a.forEach((v) => (ta += v)); b.forEach((v) => (tb += v));
  a.forEach((v, k) => { inter += Math.min(v, b.get(k) || 0); });
  return ta + tb ? (2 * inter) / (ta + tb) : 0;
}
function parseDate(v: any): string | null {
  if (v instanceof Date && !isNaN(v.getTime())) return new Date(v.getTime() + 12 * 3600 * 1000).toISOString().slice(0, 10); // noon shift: no timezone slip
  if (typeof v === "number" && v > 30000) return new Date(Math.round((v - 25569) * 86400000)).toISOString().slice(0, 10);
  const m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(String(v ?? "").trim());
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return null;
}

// Old (opening) pending SALES saudas from Excel.
// multipart: file, apply=1 to save, replace=1 to replace an earlier opening upload, map = JSON { "<name in file>": party_id }
export async function POST(req: NextRequest) {
  const user = getSessionUser();
  if (!user || user.role !== "admin") return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  const form = await req.formData();
  const file = form.get("file") as File | null;
  const apply = form.get("apply") === "1";
  const replace = form.get("replace") === "1";
  let map: Record<string, number> = {};
  try { map = JSON.parse(String(form.get("map") || "{}")); } catch {}
  if (!file) return NextResponse.json({ error: "Choose the Excel file first" }, { status: 400 });

  let grid: any[][];
  try {
    const wb = XLSX.read(Buffer.from(await file.arrayBuffer()), { type: "buffer", cellDates: true });
    const sh = wb.Sheets["Pending Sales"] || wb.Sheets[wb.SheetNames[0]];
    grid = XLSX.utils.sheet_to_json(sh, { header: 1, defval: null, raw: true }) as any[][];
  } catch {
    return NextResponse.json({ error: "Could not read this file. Use the Old_data_upload_template.xlsx." }, { status: 400 });
  }
  const head = (grid[0] || []).map((h) => norm(h));
  const find = (...keys: string[]) => head.findIndex((h) => keys.some((k) => h.startsWith(k)));
  const cP = find("party"), cI = find("product"), cQ = find("pending qty", "qty"), cR = find("rate"), cD = find("booking date", "date"), cRem = find("remark");
  if (cP < 0 || cI < 0 || cQ < 0 || cR < 0 || cD < 0) {
    return NextResponse.json({ error: "Columns not found. Keep the header row: Party Name, Product, Pending Qty, Rate, Booking Date." }, { status: 400 });
  }

  const client = await pool.connect();
  try {
    const parties = (await client.query(`SELECT id, name, location, salesman_name FROM parties WHERE status <> 'inactive'`)).rows;
    const byName = new Map<string, any[]>();
    parties.forEach((p: any) => { const k = norm(p.name); if (!byName.has(k)) byName.set(k, []); byName.get(k)!.push(p); });
    const partyById = new Map<number, any>(parties.map((p: any) => [p.id, p]));
    const prods = (await client.query(
      `SELECT rp.name, (SELECT MIN(i.id) FROM items i WHERE i.report_product_id = rp.id AND i.active) AS item_id FROM report_products rp`)).rows;
    const itemByName = new Map<string, number>(prods.filter((p: any) => p.item_id).map((p: any) => [norm(p.name), p.item_id]));
    const loginRows = (await client.query(`SELECT name, COALESCE(NULLIF(btrim(rsm_name),''), name) AS rsm FROM users WHERE role = 'sales' AND active = true`)).rows;
    const loginBy = new Map<string, string>(loginRows.map((r: any) => [norm(r.rsm), r.name as string])); // Focus RSM name -> login name
    const extra = (await client.query(`SELECT party_id, rsm_name FROM party_rsms`)).rows;
    const extraBy = new Map<number, string[]>();
    extra.forEach((e: any) => { if (!extraBy.has(e.party_id)) extraBy.set(e.party_id, []); extraBy.get(e.party_id)!.push(e.rsm_name); });

    const errors: string[] = [];
    const lines: { party_id: number; item_id: number; qty: number; rate: number; date: string; owner: string; ownerIsLogin: boolean }[] = [];
    const unmatched = new Map<string, number>();     // party name in file -> rows
    const badProducts = new Map<string, number>();
    const ownerOf = (p: any) => {
      const main = loginBy.get(norm(p.salesman_name));
      if (main) return { name: main, login: true };
      const ex = (extraBy.get(p.id) || []).map((n) => loginBy.get(norm(n))).find(Boolean);
      return ex ? { name: ex, login: true } : { name: user.name, login: false };
    };

    for (let i = 1; i < grid.length; i++) {
      const row = grid[i] || [];
      const pName = String(row[cP] ?? "").replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
      if (!pName && !row[cI]) continue;
      if (/^sample/i.test(pName) || (cRem >= 0 && /sample/i.test(String(row[cRem] ?? "")))) continue;
      const line = i + 1;
      const qty = Number(row[cQ]), rate = Number(row[cR]);
      const date = parseDate(row[cD]);
      if (!pName) { errors.push(`Row ${line}: Party Name is empty`); continue; }
      if (!(qty > 0)) { errors.push(`Row ${line}: Pending Qty must be more than 0`); continue; }
      if (!(rate > 0)) { errors.push(`Row ${line}: Rate is missing`); continue; }
      if (!date) { errors.push(`Row ${line}: Booking Date not understood (use DD-MM-YYYY)`); continue; }
      const itemId = itemByName.get(norm(row[cI]));
      if (!itemId) { const k = String(row[cI] ?? "").trim() || "(empty)"; badProducts.set(k, (badProducts.get(k) || 0) + 1); continue; }

      let party: any = null;
      const hit = byName.get(norm(pName));
      if (map[pName] && partyById.get(Number(map[pName]))) party = partyById.get(Number(map[pName]));
      else if (hit && hit.length === 1) party = hit[0];
      if (!party) { unmatched.set(pName, (unmatched.get(pName) || 0) + 1); continue; }
      const o = ownerOf(party);
      lines.push({ party_id: party.id, item_id: itemId, qty, rate, date, owner: o.name, ownerIsLogin: o.login });
    }
    badProducts.forEach((n, k) => errors.push(`Product "${k}" is not in the product list (${n} rows)`));

    // suggestions for names that did not match
    const unmatchedOut = Array.from(unmatched.entries()).map(([name, rows]) => {
      const bg = bigrams(norm(name));
      const sug = parties
        .map((p: any) => ({ id: p.id, name: p.name, location: p.location, score: dice(bg, bigrams(norm(p.name))) }))
        .sort((a, b) => b.score - a.score).slice(0, 3).filter((s) => s.score > 0.35)
        .map((s) => ({ id: s.id, name: s.name, location: s.location }));
      const many = byName.get(norm(name));
      return { name, rows, suggestions: sug, ambiguous: !!(many && many.length > 1) };
    });

    const prior = (await client.query(`SELECT count(*)::int AS n FROM sales_sauda WHERE notes = $1`, [NOTE])).rows[0].n;
    const summary = {
      rows: lines.length,
      qty: lines.reduce((a, l) => a + l.qty, 0),
      parties: new Set(lines.map((l) => l.party_id)).size,
      adminOwned: lines.filter((l) => !l.ownerIsLogin).length,
      unmatched: unmatchedOut,
      errors,
      prior,
    };
    const blocked = errors.length > 0 || unmatchedOut.length > 0 || (prior > 0 && !replace);
    if (!apply || blocked) return NextResponse.json({ ok: !blocked, applied: false, ...summary });
    if (lines.length === 0) return NextResponse.json({ error: "Nothing to upload" }, { status: 400 });

    await client.query("BEGIN");
    if (prior > 0 && replace) {
      const used = (await client.query(
        `SELECT count(*)::int AS n FROM sales_sauda s WHERE s.notes = $1 AND (EXISTS (SELECT 1 FROM sales_lifts l WHERE l.sales_sauda_id = s.id)
           OR EXISTS (SELECT 1 FROM dispatch_request_lines d WHERE d.sales_sauda_id = s.id) OR EXISTS (SELECT 1 FROM indent_sauda x WHERE x.sales_sauda_id = s.id))`, [NOTE])).rows[0].n;
      if (used > 0) throw new Error(`${used} earlier opening saudas already have dispatches or indents, so they cannot be replaced.`);
      await client.query(`DELETE FROM sales_sauda WHERE notes = $1`, [NOTE]);
    }
    await client.query(
      `INSERT INTO sales_sauda (party_id, item_id, qty, rate, booking_date, created_by, notes, expiry_date, approval_status, approved_by, approved_on, list_rate)
       SELECT v.party_id, v.item_id, v.qty, v.rate, v.d::date, v.owner, $7, v.d::date + 45, 'approved', $8, now(), v.rate
       FROM unnest($1::int[], $2::int[], $3::numeric[], $4::numeric[], $5::text[], $6::text[]) AS v(party_id, item_id, qty, rate, d, owner)`,
      [lines.map((l) => l.party_id), lines.map((l) => l.item_id), lines.map((l) => l.qty), lines.map((l) => l.rate), lines.map((l) => l.date), lines.map((l) => l.owner), NOTE, user.name]
    );
    await client.query("COMMIT");
    return NextResponse.json({ ok: true, applied: true, ...summary });
  } catch (e: any) {
    try { await client.query("ROLLBACK"); } catch {}
    return NextResponse.json({ error: e.message || "Upload failed" }, { status: 400 });
  } finally {
    client.release();
  }
}

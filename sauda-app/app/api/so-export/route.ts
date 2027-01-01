export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { pool } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { dispatchTabsFor, canSeeStatus } from "@/lib/perm";

const HEADERS = ["DocNo","Date","Time","CustomerAC","Branch","Salesman","Cost Center","Branch Master","Narration","Customer PO No","Customer PO Date","Payment Term","Delivery Term","Vehicle No","Order Due Date","FSSAI LIC NO","Item","Description","Unit","Quantity","Basic Rate","Rate","Gross","Discount %","Discount Amount","Lumsum Discount","Packing & Forwarding","Freight","Other Charges 1","Other Charges 2","Taxable Value","CGST","CGST Value","SGST","SGST Value","IGST","IGST Value","Cess","Cess Value","Sub Total","Remarks","Delivery Date","Other Charges (F1)","TCS","Final Amount","Round Off"];

function fy(d: Date) {
  const ist = new Date(d.getTime() + 5.5 * 3600 * 1000);
  const y = ist.getUTCFullYear(), m = ist.getUTCMonth() + 1;
  const a = m >= 4 ? y : y - 1;
  return `${String(a).slice(2)}-${String(a + 1).slice(2)}`;
}

// Sales order Excel for approved dispatch requests: ?id=12 for one, or ?all=1 for every approved request.
export async function GET(req: NextRequest) {
  const user = getSessionUser();
  if (!user || (user.role !== "purchase" && user.role !== "admin")) return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  const tabs = await dispatchTabsFor(user);
  if (!canSeeStatus(tabs, "approved") && !canSeeStatus(tabs, "dispatched")) return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  const id = Number(req.nextUrl.searchParams.get("id"));
  const all = req.nextUrl.searchParams.get("all") === "1";
  if (!id && !all) return NextResponse.json({ error: "Choose a request" }, { status: 400 });

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const reqs = await client.query(
      `SELECT dr.id, dr.rsm, dr.warehouse, dr.so_no, dr.notes, dr.vehicle_no, p.name AS party, COALESCE(NULLIF(p.cost_center,''),'OIL') AS cost_center
       FROM dispatch_requests dr JOIN parties p ON p.id = dr.party_id
       WHERE ${id ? "dr.id = $1" : "dr.status = 'approved' AND $1::int IS NULL"} AND dr.status IN ('approved','dispatched')
       ORDER BY dr.id FOR UPDATE OF dr`, [id || null]);
    if (reqs.rows.length === 0) { await client.query("ROLLBACK"); return NextResponse.json({ error: "No approved requests" }, { status: 404 }); }

    const now = new Date();
    // Date column: today's date only (IST), no time
    const ist = new Date(now.getTime() + 5.5 * 3600 * 1000);
    const today = Math.round(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()) / 86400000) + 25569; // Excel date number, no time
    const rows: any[][] = [];
    for (const r of reqs.rows) {
      let docNo: string = r.so_no;
      let branch = r.warehouse;
      const c = (await client.query(`SELECT code, branch FROM so_counters WHERE warehouse = $1 FOR UPDATE`, [r.warehouse])).rows[0];
      if (c) branch = c.branch;
      if (!docNo) {
        if (!c) throw new Error(`No numbering set for ${r.warehouse}`);
        const n = (await client.query(`UPDATE so_counters SET next_no = next_no + 1 WHERE warehouse = $1 RETURNING next_no - 1 AS n`, [r.warehouse])).rows[0].n;
        docNo = `${fy(now)}/${c.code}/${n}`;
        await client.query(`UPDATE dispatch_requests SET so_no = $1 WHERE id = $2`, [docNo, r.id]);
      }
      const lines = await client.query(
        `SELECT i.name AS item, l.qty, ss.rate FROM dispatch_request_lines l
         JOIN sales_sauda ss ON ss.id = l.sales_sauda_id JOIN items i ON i.id = ss.item_id
         WHERE l.request_id = $1 ORDER BY i.name, l.id`, [r.id]);
      for (const l of lines.rows) {
        const row: any[] = new Array(HEADERS.length).fill("");
        row[0] = docNo; row[1] = today; row[3] = r.party; row[4] = branch; row[5] = (r.rsm || "").trim();
        row[6] = r.cost_center; row[7] = "MAHARASHTRA"; row[8] = r.notes || ""; row[13] = r.vehicle_no || "";
        row[16] = l.item; row[17] = l.item; row[18] = "Box"; row[19] = Number(l.qty); row[20] = Number(l.rate);
        rows.push(row);
      }
    }
    await client.query("COMMIT");

    const ws = XLSX.utils.aoa_to_sheet([HEADERS, ...rows], { cellDates: true });
    for (let i = 1; i <= rows.length; i++) { const cell = ws[XLSX.utils.encode_cell({ r: i, c: 1 })]; if (cell) cell.z = "dd-mm-yyyy"; }
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Sheet1");
    const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx", cellDates: true });
    const name = id ? `Sales_Order_DR-${id}.xlsx` : "Sales_Orders_approved.xlsx";
    return new NextResponse(buf, { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="${name}"` } });
  } catch (e: any) {
    await client.query("ROLLBACK");
    return NextResponse.json({ error: e.message || "Failed" }, { status: 500 });
  } finally {
    client.release();
  }
}

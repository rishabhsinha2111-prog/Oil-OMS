export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { query } from "@/lib/db";
import { getSessionUser } from "@/lib/session";

// Download the customer master as Excel (admin only).
export async function GET() {
  const u = getSessionUser();
  if (!u || u.role !== "admin") return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  const rows = await query(
    `SELECT p.id, p.name, p.location, p.salesman_name, p.status,
            (SELECT string_agg(pr.rsm_name, ', ' ORDER BY pr.rsm_name) FROM party_rsms pr WHERE pr.party_id = p.id) AS others
     FROM parties p ORDER BY p.name, p.location`
  );
  const data = [["ID", "Customer Name", "Location", "RSM", "Status", "Other RSMs"]];
  for (const r of rows) {
    data.push([r.id, r.name, r.location ?? "", r.salesman_name ?? "", r.status === "inactive" ? "Inactive" : "Active", r.others ?? ""]);
  }
  const ws = XLSX.utils.aoa_to_sheet(data);
  ws["!cols"] = [{ wch: 8 }, { wch: 48 }, { wch: 22 }, { wch: 24 }, { wch: 10 }, { wch: 36 }];
  const reps = await query(`SELECT DISTINCT COALESCE(NULLIF(btrim(rsm_name),''), name) AS name FROM users WHERE role='sales' AND active=true ORDER BY 1`);
  const wr = XLSX.utils.aoa_to_sheet([["Valid RSM names (use exactly)"], ...reps.map((x: any) => [x.name])]);
  wr["!cols"] = [{ wch: 34 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Customers");
  XLSX.utils.book_append_sheet(wb, wr, "RSM names");
  const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
  return new NextResponse(buf, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="Customer_master.xlsx"',
    },
  });
}

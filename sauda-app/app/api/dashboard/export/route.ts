export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { query } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { buildDashboard } from "@/lib/dashboard";
import { cleanDate } from "@/lib/dates";

const dmy = (d: string) => d.split("-").reverse().join("-");

export async function GET(req: NextRequest) {
  const user = getSessionUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  }
  const sp = req.nextUrl.searchParams;
  const date = cleanDate(sp.get("date"));
  const d = await buildDashboard(query, date, { location: sp.get("location") || null, salesman: sp.get("salesman") || null });

  const blank = (v: number | null | undefined) => (v === null || v === undefined ? "" : v);
  const aoa: any[][] = [
    ["RMC INDIA PVT LTD"],
    ["MAHARASHTRA"],
    ["AS ON", dmy(date)],
    d.filtered ? ["Filtered view", [sp.get("location"), sp.get("salesman")].filter(Boolean).join(" / ")] : [],
    [],
    ["Product", "SIKOF", "", "", "", "RMC", "", "", "", "", "Transit", "Stock", "Net RMC", "Unsold", "Unsold", "Difference", "Remark", "Avg purchase rate", "Avg sale rate"],
    ["", "OP", "Saude", "Dispatch", "Clo", "OP", "Saude", "Cancel", "Sales", "Clo", "", "", "", dmy(date), dmy(d.prev_date), "", "", "", ""],
  ];
  let cat = "";
  for (const r of d.rows) {
    if (r.category !== cat) { cat = r.category; aoa.push([cat]); }
    aoa.push([
      r.name,
      blank(r.sikof?.op), blank(r.sikof?.saude), blank(r.sikof?.dispatch), blank(r.sikof?.clo),
      r.rmc.op, r.rmc.saude, r.rmc.cancel, r.rmc.sales, r.rmc.clo,
      blank(r.transit), blank(r.stock), blank(r.net), blank(r.unsold), blank(r.prev), blank(r.diff), "",
      r.avg_buy == null ? "" : Math.round(r.avg_buy * 100) / 100,
      r.avg_sell == null ? "" : Math.round(r.avg_sell * 100) / 100,
    ]);
  }
  const t = d.totals;
  aoa.push([
    "Grand Total",
    blank(t.sikof?.op), blank(t.sikof?.saude), blank(t.sikof?.dispatch), blank(t.sikof?.clo),
    t.rmc.op, t.rmc.saude, t.rmc.cancel, t.rmc.sales, t.rmc.clo,
    blank(t.transit), blank(t.stock), blank(t.net), blank(t.unsold), blank(t.prev), blank(t.diff),
  ]);
  const flagged = d.rows.filter((r) => r.unit_flag).map((r) => r.name);
  if (flagged.length) aoa.push([], ["Note: sale rate unit differs from purchase rate unit for: " + flagged.join(", ")]);

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws["!merges"] = [{ s: { r: 5, c: 1 }, e: { r: 5, c: 4 } }, { s: { r: 5, c: 5 }, e: { r: 5, c: 9 } }];
  ws["!cols"] = [{ wch: 38 }, ...Array(18).fill({ wch: 12 })];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "S Working");
  const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });

  return new NextResponse(buf, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="Pending Sauda ${dmy(date)}.xlsx"`,
    },
  });
}

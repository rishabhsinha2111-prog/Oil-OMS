export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { itemLabel } from "@/lib/shortname";
import { query } from "@/lib/db";
import { getSessionUser } from "@/lib/session";

// Items are strictly mapped to one client company each.
// ?company_id= filters the picker so a sales rep only ever sees items
// that legitimately belong to the company they're routing stock from.
export async function GET(req: NextRequest) {
  const role = getSessionUser()?.role;
  const companyId = req.nextUrl.searchParams.get("company_id");

  const rows = companyId
    ? await query(
        `SELECT id, ${itemLabel(role)} AS name, category, company_id, report_product_id FROM items i WHERE active = true AND company_id = $1 ORDER BY i.name`,
        [companyId]
      )
    : await query(
        `SELECT id, ${itemLabel(role)} AS name, category, company_id, report_product_id FROM items i WHERE active = true ORDER BY i.name`
      );

  return NextResponse.json(rows);
}

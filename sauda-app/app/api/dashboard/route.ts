export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { buildDashboard } from "@/lib/dashboard";
import { cleanDate } from "@/lib/dates";

export async function GET(req: NextRequest) {
  const user = getSessionUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  }
  const sp = req.nextUrl.searchParams;
  try {
    const data = await buildDashboard(query, cleanDate(sp.get("date")), {
      location: sp.get("location") || null,
      salesman: sp.get("salesman") || null,
    });
    return NextResponse.json(data);
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? "Could not build the dashboard" }, { status: 500 });
  }
}

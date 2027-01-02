// Builds the admin dashboard (the "S Working" sheet) from the sauda ledgers.
// Every figure is derived from bookings, lifts and cancellations with dates,
// so any "as on" date can be reproduced and yesterday's Unsold needs no saved snapshot.

export type Query = <T = any>(text: string, params?: any[]) => Promise<T[]>;
export type DashFilter = { location?: string | null; salesman?: string | null };

type Num = Record<number, number>;
type Pos = {
  pBookedTo: Num; pSaudeOn: Num; pLiftedTo: Num; pLiftedOn: Num; avgBuy?: Num;
  sBookedTo: Num; sSaudeOn: Num; sCancelTo: Num; sCancelOn: Num; sLiftedTo: Num; sLiftedOn: Num; avgSell?: Num;
  stock: Num; transit: Num; stockDate: string | null;
};

const SIKOF = `c.name = 'SIKOF'`;
const SALES_FILTER = `AND ($2::text IS NULL OR lower(ss.location) = lower($2)) AND ($3::text IS NULL OR ss.created_by = $3)`;

function toMap(rows: any[], field: string): Num {
  const m: Num = {};
  for (const r of rows) m[Number(r.pid)] = Number(r[field] ?? 0);
  return m;
}

async function position(q: Query, date: string, f: DashFilter, withAvg: boolean): Promise<Pos> {
  const loc = f.location || null;
  const sm = f.salesman || null;
  const p1 = [date];
  const p3 = [date, loc, sm];

  const [pb, pl, sb, sl, st, ab, as_] = await Promise.all([
    q(
      `SELECT COALESCE(i.report_product_id,0) AS pid,
              COALESCE(SUM(ps.qty) FILTER (WHERE ps.booking_date <= $1::date),0) AS booked_to,
              COALESCE(SUM(ps.qty) FILTER (WHERE ps.booking_date = $1::date),0) AS saude_on
       FROM purchase_sauda ps JOIN items i ON i.id = ps.item_id JOIN companies c ON c.id = ps.company_id
       WHERE ${SIKOF} AND ps.status <> 'cancelled' GROUP BY 1`, p1),
    q(
      `SELECT COALESCE(i.report_product_id,0) AS pid,
              COALESCE(SUM(l.qty) FILTER (WHERE l.lift_date <= $1::date),0) AS lifted_to,
              COALESCE(SUM(l.qty) FILTER (WHERE l.lift_date = $1::date),0) AS lifted_on
       FROM purchase_lifts l JOIN purchase_sauda ps ON ps.id = l.purchase_sauda_id
       JOIN items i ON i.id = ps.item_id JOIN companies c ON c.id = ps.company_id
       WHERE ${SIKOF} AND ps.status <> 'cancelled' GROUP BY 1`, p1),
    q(
      `SELECT COALESCE(i.report_product_id,0) AS pid,
              COALESCE(SUM(ss.qty) FILTER (WHERE ss.booking_date <= $1::date),0) AS booked_to,
              COALESCE(SUM(ss.qty) FILTER (WHERE ss.booking_date = $1::date),0) AS saude_on,
              COALESCE(SUM(ss.cancelled_qty) FILTER (WHERE ss.cancelled_on <= $1::date),0) AS cancel_to,
              COALESCE(SUM(ss.cancelled_qty) FILTER (WHERE ss.cancelled_on = $1::date),0) AS cancel_on
       FROM sales_sauda ss JOIN items i ON i.id = ss.item_id JOIN companies c ON c.id = i.company_id
       WHERE ${SIKOF} AND ss.approval_status = 'approved' ${SALES_FILTER} GROUP BY 1`, p3),
    q(
      `SELECT COALESCE(i.report_product_id,0) AS pid,
              COALESCE(SUM(l.qty) FILTER (WHERE l.lift_date <= $1::date),0) AS lifted_to,
              COALESCE(SUM(l.qty) FILTER (WHERE l.lift_date = $1::date),0) AS lifted_on
       FROM sales_lifts l JOIN sales_sauda ss ON ss.id = l.sales_sauda_id
       JOIN items i ON i.id = ss.item_id JOIN companies c ON c.id = i.company_id
       WHERE ${SIKOF} AND ss.approval_status = 'approved' ${SALES_FILTER} GROUP BY 1`, p3),
    q(
      `SELECT pid, COALESCE(SUM(stock),0) AS stock, COALESCE(SUM(transit),0) AS transit, MAX(sd) AS stock_date FROM (
         SELECT report_product_id AS pid,
                SUM(qty) FILTER (WHERE location <> 'Transit') AS stock,
                SUM(qty) FILTER (WHERE location = 'Transit') AS transit,
                MAX(stock_date)::text AS sd
         FROM stock_levels
         WHERE stock_date = (SELECT MAX(stock_date) FROM stock_levels WHERE stock_date <= $1::date)
         GROUP BY 1
         UNION ALL
         -- Indents placed after the stock sheet: Jejuri/Mumbai/Nagpur go straight into stock,
         -- DD stays in transit until Ganesh enters the invoice number.
         SELECT i.report_product_id AS pid,
                SUM(ind.qty) FILTER (WHERE ind.warehouse IN ('Jejuri','Mumbai','Nagpur') AND ind.received_at IS NOT NULL
                  AND (ind.received_at AT TIME ZONE 'Asia/Kolkata')::date <= $1::date
                  AND (ind.received_at AT TIME ZONE 'Asia/Kolkata')::date > COALESCE((SELECT MAX(stock_date) FROM stock_levels WHERE stock_date <= $1::date), DATE '1900-01-01')) AS stock,
                SUM(ind.qty) FILTER (WHERE (ind.warehouse = 'DD' AND (ind.invoiced_at IS NULL OR (ind.invoiced_at AT TIME ZONE 'Asia/Kolkata')::date > $1::date))
                  OR (ind.warehouse IN ('Jejuri','Mumbai','Nagpur') AND (ind.received_at IS NULL OR (ind.received_at AT TIME ZONE 'Asia/Kolkata')::date > $1::date))) AS transit,
                NULL::text AS sd
         FROM indent_sauda ind
         JOIN purchase_sauda ps ON ps.id = ind.purchase_sauda_id
         JOIN items i ON i.id = ps.item_id
         WHERE ind.status <> 'cancelled' AND ind.indent_date <= $1::date AND i.report_product_id IS NOT NULL
         GROUP BY 1
       ) t GROUP BY pid`, p1),
    withAvg
      ? q(
          `SELECT pid, SUM(rem * rate) / NULLIF(SUM(rem),0) AS avg_rate FROM (
             SELECT COALESCE(i.report_product_id,0) AS pid, ps.rate,
                    ps.qty - COALESCE((SELECT SUM(l.qty) FROM purchase_lifts l WHERE l.purchase_sauda_id = ps.id AND l.lift_date <= $1::date),0) AS rem
             FROM purchase_sauda ps JOIN items i ON i.id = ps.item_id JOIN companies c ON c.id = ps.company_id
             WHERE ${SIKOF} AND ps.status <> 'cancelled' AND ps.booking_date <= $1::date) t
           WHERE rem > 0 GROUP BY pid`, p1)
      : Promise.resolve([]),
    withAvg
      ? q(
          `SELECT pid, SUM(rem * rate) / NULLIF(SUM(rem),0) AS avg_rate FROM (
             SELECT COALESCE(i.report_product_id,0) AS pid, ss.rate,
                    ss.qty - COALESCE((SELECT SUM(l.qty) FROM sales_lifts l WHERE l.sales_sauda_id = ss.id AND l.lift_date <= $1::date),0)
                           - CASE WHEN ss.cancelled_on <= $1::date THEN ss.cancelled_qty ELSE 0 END AS rem
             FROM sales_sauda ss JOIN items i ON i.id = ss.item_id JOIN companies c ON c.id = i.company_id
             WHERE ${SIKOF} AND ss.approval_status = 'approved' AND ss.booking_date <= $1::date ${SALES_FILTER}) t
           WHERE rem > 0 GROUP BY pid`, p3)
      : Promise.resolve([]),
  ]);

  return {
    pBookedTo: toMap(pb, "booked_to"), pSaudeOn: toMap(pb, "saude_on"),
    pLiftedTo: toMap(pl, "lifted_to"), pLiftedOn: toMap(pl, "lifted_on"),
    avgBuy: withAvg ? toMap(ab, "avg_rate") : undefined,
    sBookedTo: toMap(sb, "booked_to"), sSaudeOn: toMap(sb, "saude_on"),
    sCancelTo: toMap(sb, "cancel_to"), sCancelOn: toMap(sb, "cancel_on"),
    sLiftedTo: toMap(sl, "lifted_to"), sLiftedOn: toMap(sl, "lifted_on"),
    avgSell: withAvg ? toMap(as_, "avg_rate") : undefined,
    stock: toMap(st, "stock"), transit: toMap(st, "transit"),
    stockDate: (st.find((r: any) => r.stock_date) as any)?.stock_date ?? null,
  };
}

const g = (m: Num | undefined, id: number) => (m && m[id]) || 0;
const sikofClo = (p: Pos, id: number) => g(p.pBookedTo, id) - g(p.pLiftedTo, id);
const rmcClo = (p: Pos, id: number) => g(p.sBookedTo, id) - g(p.sCancelTo, id) - g(p.sLiftedTo, id);

export type DashRow = {
  id: number; name: string; short_name?: string | null; category: string; unit_flag: boolean;
  sikof: { op: number; saude: number; dispatch: number; clo: number } | null;
  rmc: { op: number; saude: number; cancel: number; sales: number; clo: number };
  transit: number | null; stock: number | null; net: number | null;
  unsold: number | null; prev: number | null; diff: number | null;
  avg_buy: number | null; avg_sell: number | null;
};

export async function buildDashboard(q: Query, date: string, f: DashFilter) {
  const filtered = !!(f.location || f.salesman);
  const prevDate = new Date(date + "T00:00:00Z");
  prevDate.setUTCDate(prevDate.getUTCDate() - 1);
  const prevStr = prevDate.toISOString().slice(0, 10);

  const [products, today, prev, locs, sms] = await Promise.all([
    q<{ id: number; name: string; short_name: string | null; category: string; rate_unit_flag: boolean }>(
      `SELECT id, name, short_name, category, rate_unit_flag FROM report_products ORDER BY sort_order`),
    position(q, date, f, true),
    position(q, prevStr, f, false),
    q<{ location: string }>(
      `SELECT DISTINCT ss.location FROM sales_sauda ss JOIN items i ON i.id = ss.item_id
       JOIN companies c ON c.id = i.company_id WHERE c.name = 'SIKOF' AND ss.approval_status = 'approved' AND ss.location IS NOT NULL ORDER BY 1`),
    q<{ created_by: string }>(
      `SELECT DISTINCT ss.created_by FROM sales_sauda ss JOIN items i ON i.id = ss.item_id
       JOIN companies c ON c.id = i.company_id WHERE c.name = 'SIKOF' AND ss.approval_status = 'approved' ORDER BY 1`),
  ]);

  // Yesterday's Unsold needs a stock upload on or before yesterday; without one it is not shown.
  const prevOk = prev.stockDate !== null;
  const list = [...products.map((p) => ({ ...p })), { id: 0, name: "Items not linked to a product line", short_name: null as string | null, category: "CHECK", rate_unit_flag: false }];
  const rows: DashRow[] = list.map((p) => {
    const sClo = sikofClo(today, p.id);
    const rClo = rmcClo(today, p.id);
    const stock = g(today.stock, p.id), transit = g(today.transit, p.id);
    const net = rClo - (transit + stock);
    const unsold = sClo - net;
    const pSik = sikofClo(prev, p.id), pRmc = rmcClo(prev, p.id);
    const prevUnsold = pSik - (pRmc - (g(prev.transit, p.id) + g(prev.stock, p.id)));
    const sales = g(today.sLiftedOn, p.id), cancel = g(today.sCancelOn, p.id), saudaR = g(today.sSaudeOn, p.id);
    return {
      id: p.id, name: p.name.trim(), short_name: p.short_name, category: p.category, unit_flag: p.rate_unit_flag,
      sikof: filtered ? null : {
        op: sClo - g(today.pSaudeOn, p.id) + g(today.pLiftedOn, p.id),
        saude: g(today.pSaudeOn, p.id), dispatch: g(today.pLiftedOn, p.id), clo: sClo,
      },
      rmc: { op: rClo - saudaR + cancel + sales, saude: saudaR, cancel, sales, clo: rClo },
      transit: filtered ? null : transit, stock: filtered ? null : stock,
      net: filtered ? null : net, unsold: filtered ? null : unsold,
      prev: filtered || !prevOk ? null : prevUnsold, diff: filtered || !prevOk ? null : prevUnsold - unsold,
      avg_buy: today.avgBuy && today.avgBuy[p.id] ? today.avgBuy[p.id] : null,
      avg_sell: today.avgSell && today.avgSell[p.id] ? today.avgSell[p.id] : null,
    };
  });

  const isZero = (r: DashRow) =>
    !r.sikof?.op && !r.sikof?.clo && !r.sikof?.saude && !r.sikof?.dispatch &&
    !r.rmc.op && !r.rmc.clo && !r.rmc.saude && !r.rmc.cancel && !r.rmc.sales &&
    !r.stock && !r.transit && !r.unsold && !r.prev;
  const shown = rows.filter((r) => r.id !== 0 || !isZero(r));

  const sum = (fn: (r: DashRow) => number | null | undefined) => shown.reduce((a, r) => a + (fn(r) || 0), 0);
  const totals = {
    sikof: filtered ? null : { op: sum((r) => r.sikof?.op), saude: sum((r) => r.sikof?.saude), dispatch: sum((r) => r.sikof?.dispatch), clo: sum((r) => r.sikof?.clo) },
    rmc: { op: sum((r) => r.rmc.op), saude: sum((r) => r.rmc.saude), cancel: sum((r) => r.rmc.cancel), sales: sum((r) => r.rmc.sales), clo: sum((r) => r.rmc.clo) },
    transit: filtered ? null : sum((r) => r.transit), stock: filtered ? null : sum((r) => r.stock),
    net: filtered ? null : sum((r) => r.net), unsold: filtered ? null : sum((r) => r.unsold),
    prev: filtered || !prevOk ? null : sum((r) => r.prev), diff: filtered || !prevOk ? null : sum((r) => r.diff),
  };

  return {
    date, prev_date: prevStr, filtered, rows: shown, totals,
    stock_date: today.stockDate,
    locations: locs.map((l) => l.location), salesmen: sms.map((s) => s.created_by),
  };
}

export async function buildDetail(q: Query, pid: number, date: string, f: DashFilter) {
  const loc = f.location || null, sm = f.salesman || null;
  const purchase = await q(
    `SELECT ps.id, ps.booking_date::text AS booking_date, ps.rate, ps.qty, ps.expiry_date::text AS expiry_date,
            ps.qty - COALESCE((SELECT SUM(l.qty) FROM purchase_lifts l WHERE l.purchase_sauda_id = ps.id AND l.lift_date <= $2::date),0) AS remaining
     FROM purchase_sauda ps JOIN items i ON i.id = ps.item_id JOIN companies c ON c.id = ps.company_id
     WHERE c.name = 'SIKOF' AND ps.status <> 'cancelled' AND ps.booking_date <= $2::date AND COALESCE(i.report_product_id,0) = $1
     ORDER BY ps.booking_date, ps.id`, [pid, date]);
  const sales = await q(
    `SELECT ss.id, p.name AS party, ss.location, ss.created_by AS salesman, ss.booking_date::text AS booking_date,
            ss.expiry_date::text AS expiry_date, ss.rate, ss.qty,
            ss.qty - COALESCE((SELECT SUM(l.qty) FROM sales_lifts l WHERE l.sales_sauda_id = ss.id AND l.lift_date <= $2::date),0)
                   - CASE WHEN ss.cancelled_on <= $2::date THEN ss.cancelled_qty ELSE 0 END AS remaining
     FROM sales_sauda ss JOIN parties p ON p.id = ss.party_id JOIN items i ON i.id = ss.item_id JOIN companies c ON c.id = i.company_id
     WHERE c.name = 'SIKOF' AND ss.approval_status = 'approved' AND ss.booking_date <= $2::date AND COALESCE(i.report_product_id,0) = $1
       AND ($3::text IS NULL OR lower(ss.location) = lower($3)) AND ($4::text IS NULL OR ss.created_by = $4)
     ORDER BY ss.booking_date, ss.id`, [pid, date, loc, sm]);
  return {
    purchase: purchase.filter((r: any) => Number(r.remaining) > 0),
    sales: sales.filter((r: any) => Number(r.remaining) > 0),
  };
}

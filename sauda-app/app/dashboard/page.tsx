"use client";

import { useEffect, useMemo, useState } from "react";
import AppHeader from "@/app/components/AppHeader";
import SearchSelect from "@/app/components/SearchSelect";

type Block4 = { op: number; saude: number; dispatch: number; clo: number };
type Block5 = { op: number; saude: number; cancel: number; sales: number; clo: number };
type Row = {
  id: number; name: string; short_name?: string | null; category: string; unit_flag: boolean;
  sikof: Block4 | null; rmc: Block5;
  transit: number | null; stock: number | null; net: number | null;
  unsold: number | null; prev: number | null; diff: number | null;
  avg_buy: number | null; avg_sell: number | null;
};
type Data = {
  date: string; prev_date: string; filtered: boolean; rows: Row[];
  totals: {
    sikof: Block4 | null; rmc: Block5; transit: number | null; stock: number | null;
    net: number | null; unsold: number | null; prev: number | null; diff: number | null;
  };
  stock_date: string | null; locations: string[]; salesmen: string[];
};
type Detail = {
  purchase: { id: number; booking_date: string; rate: string; qty: string; expiry_date: string; remaining: string }[];
  sales: { id: number; party: string; location: string; salesman: string; booking_date: string; expiry_date: string; rate: string; remaining: string }[];
};

const nf = new Intl.NumberFormat("en-IN");
const dmy = (d: string) => d.split("-").reverse().join("-");
const todayIST = () => new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);

function Num({ v, bold }: { v: number | null | undefined; bold?: boolean }) {
  if (v === null || v === undefined) return <td className="px-2 py-1 text-end text-slate-500">–</td>;
  const cls = v < 0 ? "text-red-600 font-semibold" : v === 0 ? "text-slate-500" : bold ? "font-semibold" : "";
  return <td className={`px-2 py-1 text-end tabular-nums ${cls}`}>{nf.format(v)}</td>;
}

function Rate({ v, flag }: { v: number | null; flag?: boolean }) {
  if (v === null) return <td className="px-2 py-1 text-center text-slate-500">–</td>;
  return (
    <td className={`px-2 py-1 text-end tabular-nums whitespace-nowrap ${flag ? "bg-amber-50 text-amber-800 font-semibold" : ""}`}>
      ₹{v.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
      {flag ? " !" : ""}
    </td>
  );
}

const isZero = (r: Row) =>
  !r.sikof?.op && !r.sikof?.clo && !r.sikof?.saude && !r.sikof?.dispatch &&
  !r.rmc.op && !r.rmc.clo && !r.rmc.saude && !r.rmc.cancel && !r.rmc.sales &&
  !r.stock && !r.transit && !r.unsold && !r.prev;

export default function DashboardPage() {
  const [date, setDate] = useState(todayIST());
  const [location, setLocation] = useState("");
  const [salesman, setSalesman] = useState("");
  const [showZero, setShowZero] = useState(false);
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [sel, setSel] = useState<Row | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [nPending, setNPending] = useState(0);
  useEffect(() => { fetch("/api/approvals").then((r) => r.json()).then((j) => setNPending(Array.isArray(j) ? j.length : 0)).catch(() => {}); }, []);

  const qs = useMemo(() => {
    const p = new URLSearchParams({ date });
    if (location) p.set("location", location);
    if (salesman) p.set("salesman", salesman);
    return p.toString();
  }, [date, location, salesman]);

  useEffect(() => {
    let live = true;
    setLoading(true);
    setError("");
    fetch(`/api/dashboard?${qs}`)
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error ?? "Could not load the dashboard");
        return j as Data;
      })
      .then((j) => { if (live) setData(j); })
      .catch((e) => { if (live) setError(e.message); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [qs]);

  useEffect(() => {
    if (!sel) { setDetail(null); return; }
    let live = true;
    setDetail(null);
    fetch(`/api/dashboard/detail?product_id=${sel.id}&${qs}`)
      .then((r) => r.json())
      .then((j) => { if (live && !j.error) setDetail(j); });
    return () => { live = false; };
  }, [sel, qs]);

  const rows = (data?.rows ?? []).filter((r) => showZero || !isZero(r));
  const flagged = (data?.rows ?? []).some((r) => r.unit_flag && r.avg_sell !== null);

  return (
    <div className="min-h-screen bg-slate-100">
      <AppHeader subtitle="Admin dashboard" />
      <main className="max-w-[1500px] mx-auto p-4 space-y-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-wrap items-end gap-3">
          <label className="text-xs text-slate-500">
            As on
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)}
              className="block mt-1 border border-slate-300 rounded-md px-2 py-1.5 text-sm bg-white text-slate-900" />
          </label>
          <div className="text-xs text-slate-500 w-44">
            Location
            <SearchSelect className="mt-1" value={location} onChange={setLocation} allLabel="All" placeholder="All" options={(data?.locations ?? []).map((l) => ({ value: l, label: l }))} />
          </div>
          <div className="text-xs text-slate-500 w-56">
            RSM
            <SearchSelect className="mt-1" value={salesman} onChange={setSalesman} allLabel="All" placeholder="All" options={(data?.salesmen ?? []).map((l) => ({ value: l, label: l }))} />
          </div>
          <label className="text-sm text-slate-700 flex items-center gap-2 pb-1.5">
            <input type="checkbox" checked={showZero} onChange={(e) => setShowZero(e.target.checked)} /> Show zero rows
          </label>
          <div className="flex-1" />
          <a href="/approvals" className="bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">Approvals{nPending ? ` (${nPending})` : ""}</a>
          <a href="/dispatch-requests" className="bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">Dispatch requests</a>
          <a href="/warehouse-stock" className="bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">Warehouse stock</a>
          <a href="/pricelist" className="bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">Price list</a>
          <a href="/stock-upload" className="bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">Upload stock</a>
          <a href="/users" className="bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">Users</a>
          <a href="/customers" className="bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">Customers</a>
          <a href="/old-data" className="bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">Old data</a>
          <a href="/purchase" className="bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">Purchase</a>
          <a href="/indent" className="bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">Indent</a>
          <a href="/pending" className="bg-white border border-slate-300 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">Pending list</a>
          <a href={`/api/dashboard/export?${qs}`} className="bg-brand text-white rounded-lg px-3 py-2 text-sm font-medium hover:bg-brand-hover">Export Excel</a>
        </div>

        {error && <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg p-3">{error}</div>}

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 pt-3 pb-1 flex flex-wrap items-baseline justify-between gap-2">
            <div className="text-sm font-semibold text-slate-900">
              RMC INDIA PVT LTD · MAHARASHTRA · AS ON {dmy(date)} {loading && <span className="text-slate-500 font-normal">· loading…</span>}
            </div>
            <div className="text-xs text-slate-500">
              {data?.stock_date ? `Stock as on ${dmy(data.stock_date)}` : "No stock uploaded yet, so Stock shows 0"}
            </div>
          </div>
          {data?.filtered && (
            <div className="mx-4 mb-2 text-xs bg-amber-50 border border-amber-200 text-amber-800 rounded-md px-3 py-2">
              Filtered view: only the RMC (sales) side is shown. SIKOF, Stock, Net and Unsold are company-wide, so they are hidden while a location or RSM is selected.
            </div>
          )}
          <div className="md:hidden px-2 pb-3">
            <table className="w-full text-[13px] border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-700">
                  <th className="border border-slate-300 px-2 py-1 text-start">Product</th>
                  <th className="border border-slate-300 px-2 py-1">Unsold Qty</th>
                  <th className="border border-slate-300 px-2 py-1 bg-emerald-50">Avg Purchase Rate</th>
                  <th className="border border-slate-300 px-2 py-1 bg-emerald-50">Avg Sale Rate</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} onClick={() => setSel(r)} className={`border-b border-slate-200 ${sel?.id === r.id ? "bg-blue-50" : r.id === 0 ? "bg-red-50" : ""}`}>
                    <td className="px-2 py-1.5 font-medium">{r.short_name || r.name}</td>
                    <Num v={r.unsold} bold />
                    <Rate v={r.avg_buy} />
                    <Rate v={r.avg_sell} flag={r.unit_flag} />
                  </tr>
                ))}
                {data && (
                  <tr className="bg-slate-100 font-semibold">
                    <td className="px-2 py-1.5">Total</td>
                    <Num v={data.totals.unsold} />
                    <td /><td />
                  </tr>
                )}
              </tbody>
            </table>
            {rows.length === 0 && !loading && <p className="text-sm text-slate-500 py-6 text-center">Nothing to show for this date.</p>}
            <p className="text-xs text-slate-500 mt-2">Tap a product to see its open saudas below. Use a computer for the full table.</p>
          </div>
          <div className="hidden md:block overflow-x-auto px-4 pb-4">
            <table className="min-w-[1400px] w-full text-[13px] border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-700">
                  <th rowSpan={2} className="border border-slate-300 px-2 py-1 text-start sticky left-0 bg-slate-100">Product</th>
                  <th colSpan={4} className="border border-slate-300 px-2 py-1">SIKOF</th>
                  <th colSpan={5} className="border border-slate-300 px-2 py-1">RMC</th>
                  <th rowSpan={2} className="border border-slate-300 px-2 py-1">Transit</th>
                  <th rowSpan={2} className="border border-slate-300 px-2 py-1">Stock</th>
                  <th rowSpan={2} className="border border-slate-300 px-2 py-1">Net RMC</th>
                  <th rowSpan={2} className="border border-slate-300 px-2 py-1">Unsold<br />{dmy(date)}</th>
                  <th rowSpan={2} className="border border-slate-300 px-2 py-1">Unsold<br />{data ? dmy(data.prev_date) : ""}</th>
                  <th rowSpan={2} className="border border-slate-300 px-2 py-1">Difference</th>
                  <th rowSpan={2} className="border border-slate-300 px-2 py-1 bg-emerald-50">Avg purchase<br />rate</th>
                  <th rowSpan={2} className="border border-slate-300 px-2 py-1 bg-emerald-50">Avg sale<br />rate</th>
                </tr>
                <tr className="bg-slate-100 text-slate-700">
                  {["OP", "Saude", "Dispatch", "Clo", "OP", "Saude", "Cancel", "Sales", "Clo"].map((h, i) => (
                    <th key={i} className="border border-slate-300 px-2 py-1 font-medium">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => {
                  const newCat = i === 0 || rows[i - 1].category !== r.category;
                  const warn = r.id === 0;
                  return (
                    <FragmentRows key={r.id} newCat={newCat} cat={r.category}>
                      <tr onClick={() => setSel(r)}
                        className={`cursor-pointer hover:bg-slate-50 ${sel?.id === r.id ? "bg-blue-50" : ""} ${warn ? "bg-red-50" : ""}`}>
                        <td className={`border border-slate-200 px-2 py-1 font-medium whitespace-nowrap sticky left-0 ${sel?.id === r.id ? "bg-blue-50" : warn ? "bg-red-50" : "bg-white"}`}>{r.name}</td>
                        <Num v={r.sikof?.op} /><Num v={r.sikof?.saude} /><Num v={r.sikof?.dispatch} /><Num v={r.sikof?.clo} bold />
                        <Num v={r.rmc.op} /><Num v={r.rmc.saude} /><Num v={r.rmc.cancel} /><Num v={r.rmc.sales} /><Num v={r.rmc.clo} bold />
                        <Num v={r.transit} /><Num v={r.stock} /><Num v={r.net} /><Num v={r.unsold} bold /><Num v={r.prev} /><Num v={r.diff} />
                        <Rate v={r.avg_buy} /><Rate v={r.avg_sell} flag={r.unit_flag} />
                      </tr>
                    </FragmentRows>
                  );
                })}
                {data && (
                  <tr className="bg-slate-100 font-semibold">
                    <td className="border border-slate-300 px-2 py-1 sticky left-0 bg-slate-100">Grand Total</td>
                    <Num v={data.totals.sikof?.op} /><Num v={data.totals.sikof?.saude} /><Num v={data.totals.sikof?.dispatch} /><Num v={data.totals.sikof?.clo} />
                    <Num v={data.totals.rmc.op} /><Num v={data.totals.rmc.saude} /><Num v={data.totals.rmc.cancel} /><Num v={data.totals.rmc.sales} /><Num v={data.totals.rmc.clo} />
                    <Num v={data.totals.transit} /><Num v={data.totals.stock} /><Num v={data.totals.net} /><Num v={data.totals.unsold} /><Num v={data.totals.prev} /><Num v={data.totals.diff} />
                    <td className="border border-slate-300" /><td className="border border-slate-300" />
                  </tr>
                )}
              </tbody>
            </table>
            {rows.length === 0 && !loading && <p className="text-sm text-slate-500 py-6 text-center">Nothing to show for this date.</p>}
          </div>
          <div className="px-4 pb-3 text-xs text-slate-500 space-y-1">
            <p>Click a row to see its open saudas. Red numbers are negative. Net RMC = RMC Clo − (Transit + Stock). Unsold = SIKOF Clo − Net RMC.</p>
            {flagged && <p className="text-amber-800">! means the sale rate is in a different unit from the purchase rate for that product (per kg or per pouch against per box), so the two averages are not comparable yet.</p>}
            {data?.rows.some((r) => r.id === 0) && <p className="text-red-700">The red line is stock booked under items that are not linked to a product line. Link them in the item master so the totals stay complete.</p>}
          </div>
        </div>

        {sel && (
          <div className="grid gap-3 md:grid-cols-2">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <h2 className="text-sm font-semibold text-slate-900 mb-2">{sel.name}: open SIKOF saudas</h2>
              {!detail ? <p className="text-sm text-slate-500">Loading…</p> : detail.purchase.length === 0 ? <p className="text-sm text-slate-500">None open.</p> : (
                <table className="w-full text-sm">
                  <thead className="text-slate-500 text-start"><tr><th className="py-1">Booked</th><th>Rate</th><th className="text-end">Pending</th><th className="text-end">Expiry</th></tr></thead>
                  <tbody>
                    {detail.purchase.map((p) => (
                      <tr key={p.id} className="border-t border-slate-100">
                        <td className="py-1">{dmy(p.booking_date)}</td>
                        <td>₹{Number(p.rate).toLocaleString("en-IN")}</td>
                        <td className="text-end tabular-nums">{nf.format(Number(p.remaining))}</td>
                        <td className={`text-end ${p.expiry_date && p.expiry_date < date ? "text-red-600 font-semibold" : ""}`}>{p.expiry_date ? dmy(p.expiry_date) : "–"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <h2 className="text-sm font-semibold text-slate-900 mb-2">{sel.name}: pending sales</h2>
              {!detail ? <p className="text-sm text-slate-500">Loading…</p> : detail.sales.length === 0 ? <p className="text-sm text-slate-500">None pending.</p> : (
                <div className="max-h-96 overflow-y-auto">
                  <table className="w-full text-sm">
                    <thead className="text-slate-500 text-start sticky top-0 bg-white"><tr><th className="py-1">Party</th><th>Loc</th><th>Rate</th><th className="text-end">Pending</th><th className="text-end">Expiry</th></tr></thead>
                    <tbody>
                      {detail.sales.map((s) => (
                        <tr key={s.id} className="border-t border-slate-100">
                          <td className="py-1 pr-2">{s.party}<div className="text-xs text-slate-500">{s.salesman}</div></td>
                          <td>{s.location}</td>
                          <td>₹{Number(s.rate).toLocaleString("en-IN")}</td>
                          <td className="text-end tabular-nums">{nf.format(Number(s.remaining))}</td>
                          <td className={`text-end ${s.expiry_date && s.expiry_date < date ? "text-red-600 font-semibold" : ""}`}>{s.expiry_date ? dmy(s.expiry_date) : "–"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

// Renders an optional category row before a product row.
function FragmentRows({ newCat, cat, children }: { newCat: boolean; cat: string; children: React.ReactNode }) {
  return (
    <>
      {newCat && (
        <tr className="bg-slate-50">
          <td colSpan={19} className="border border-slate-200 px-2 py-1 font-semibold text-slate-700 tracking-wide">{cat}</td>
        </tr>
      )}
      {children}
    </>
  );
}

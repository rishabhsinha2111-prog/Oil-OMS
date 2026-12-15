// Parses the daily stock sheet: a "Product" header, then one column per location,
// ending at a "Total" column. Only those columns are read; anything to the right is ignored.

export type StockEntry = { name: string; location: string; qty: number };

export const normName = (s: unknown) =>
  String(s ?? "").replace(/ /g, " ").replace(/\s+/g, " ").trim().toLowerCase();

export function parseStockSheet(grid: any[][]): { locations: string[]; entries: StockEntry[]; error?: string } {
  let hdr = -1, pcol = -1;
  for (let r = 0; r < Math.min(grid.length, 40) && hdr < 0; r++) {
    const c = (grid[r] || []).findIndex((v) => normName(v) === "product");
    if (c >= 0) { hdr = r; pcol = c; }
  }
  if (hdr < 0) return { locations: [], entries: [], error: 'Could not find a "Product" header row in the file.' };

  const locCols: { col: number; name: string }[] = [];
  for (let c = pcol + 1; c < (grid[hdr] || []).length; c++) {
    const h = String(grid[hdr][c] ?? "").trim();
    if (!h) continue;
    if (normName(h) === "total") break;
    locCols.push({ col: c, name: normName(h) === "transit" ? "Transit" : h });
  }
  if (locCols.length === 0) return { locations: [], entries: [], error: "No location columns found between Product and Total." };

  const entries: StockEntry[] = [];
  for (let r = hdr + 1; r < grid.length; r++) {
    const row = grid[r] || [];
    const name = row[pcol];
    if (name == null || String(name).trim() === "") continue;
    if (normName(name) === "grand total") break;
    for (const lc of locCols) {
      const v = Number(row[lc.col]);
      if (Number.isFinite(v) && v !== 0) entries.push({ name: String(name), location: lc.name, qty: v });
    }
  }
  return { locations: locCols.map((l) => l.name), entries };
}

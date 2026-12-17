// Kilograms in one box (the unit we sell in), worked out from the SKU name. Returns null when the name has no weight.
const OIL_KG_PER_LITRE = 0.91;

export function boxKg(name: string): number | null {
  const s = name.toUpperCase().replace(/,/g, " ");
  const re = /(\d+(?:\.\d+)?)\s*(KG|LTR|ML|GM|GR|G|L)\b/g;
  const found: { v: number; u: string; end: number }[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) found.push({ v: Number(m[1]), u: m[2], end: m.index + m[0].length });
  if (found.length === 0) return null;
  // "500ML(446.5G)": a stated weight beats a volume
  const pick = found.find((f) => ["KG", "G", "GM", "GR"].includes(f.u)) ?? found[0];
  const unitKg = (f: { v: number; u: string }) =>
    f.u === "KG" ? f.v : ["G", "GM", "GR"].includes(f.u) ? f.v / 1000 : f.u === "ML" ? (f.v / 1000) * OIL_KG_PER_LITRE : f.v * OIL_KG_PER_LITRE;
  const one = unitKg(pick);
  // pack count: "POUCH X 10", "X 50 NOS", or "(1X16)"
  let count = 1;
  const a = /X\s*(\d+)\s*(?:NOS|PCS|PC)?\)?/.exec(s.slice(found[found.length - 1].end - 0)) || /X\s*(\d+)/.exec(s.slice(pick.end));
  const b = /\((\d+)\s*X\s*(\d+)\)/.exec(s);
  if (b) count = Number(b[1]) * Number(b[2]);
  else if (a && /POUCH|NOS|PCS|BOX/.test(s)) count = Number(a[1]);
  const kg = one * count;
  return Math.round(kg * 1000) / 1000;
}

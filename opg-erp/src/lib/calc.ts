/** Pure business calculations shared by browser and server (and covered by unit tests). */

/** MB quantity = product of the dimensions that are entered (> 0). Blank dimensions are not part of the formula. */
export function mbQuantity(l?: number | null, w?: number | null, d?: number | null, n?: number | null): number {
  const v = [l, w, d, n].map((x) => Number(x ?? 0)).filter((x) => x > 0);
  if (!v.length) return 0;
  return Math.round(v.reduce((a, b) => a * b, 1) * 1000) / 1000;
}

/** Which of Length / Width / Depth / Nos a unit actually needs. Anything unknown shows all four. */
export function dimsForUnit(unit?: string | null): { l: boolean; w: boolean; d: boolean; n: boolean } {
  const u = (unit ?? "").trim().toUpperCase().replace(/[.\s]/g, "");
  const all = { l: true, w: true, d: true, n: true };
  if (["NOS", "NO", "EACH", "SET", "JOB", "LS", "LUMPSUM"].includes(u)) return { l: false, w: false, d: false, n: true };
  if (["RMT", "RM", "M", "MTR", "METER", "METRE", "KM"].includes(u)) return { l: true, w: false, d: false, n: true };
  if (["SQM", "SQMT", "M2", "SQFT", "SFT"].includes(u)) return { l: true, w: true, d: false, n: true };
  if (["CUM", "CUMT", "M3", "CFT"].includes(u)) return { l: true, w: true, d: true, n: true };
  if (["MT", "KG", "QTL", "TON", "TONNE", "LTR", "L"].includes(u)) return { l: false, w: false, d: false, n: true };
  return all;
}

export type InvLine = { qty: number; rate: number; discountPct?: number; taxRate: number };
export type InvInput = { lines: InvLine[]; interState: boolean; charges?: number; discount?: number; tdsPct?: number; tcsPct?: number; roundOff?: boolean };
export type InvTotals = { taxable: number; cgst: number; sgst: number; igst: number; tax: number; charges: number; discount: number; base: number; tds: number; tcs: number; roundOff: number; total: number; lines: { taxable: number; tax: number; amount: number }[] };

const r2 = (n: number) => Math.round(n * 100) / 100;

/** GST invoice totals: line taxable after discount, CGST+SGST intra-state or IGST inter-state, charges, discount on total, TDS/TCS, round off. */
export function invoiceTotals(i: InvInput): InvTotals {
  const lines = i.lines.map((l) => {
    const taxable = r2(l.qty * l.rate * (1 - (l.discountPct ?? 0) / 100));
    const tax = r2((taxable * l.taxRate) / 100);
    return { taxable, tax, amount: r2(taxable + tax) };
  });
  const taxable = r2(lines.reduce((a, l) => a + l.taxable, 0));
  const tax = r2(lines.reduce((a, l) => a + l.tax, 0));
  const igst = i.interState ? tax : 0;
  const cgst = i.interState ? 0 : r2(tax / 2);
  const sgst = i.interState ? 0 : r2(tax - cgst);
  const charges = r2(i.charges ?? 0), discount = r2(i.discount ?? 0);
  const base = r2(taxable + charges - discount);
  const tds = r2((taxable * (i.tdsPct ?? 0)) / 100);
  const tcs = r2((taxable * (i.tcsPct ?? 0)) / 100);
  const raw = r2(base + tax + tcs);
  const total = i.roundOff === false ? raw : Math.round(raw);
  return { taxable, cgst, sgst, igst, tax, charges, discount, base, tds, tcs, roundOff: r2(total - raw), total, lines };
}

export type Slab = { from: number; to: number | null; rate: number };
export type TariffInput = { confirmed: boolean; slabs: Slab[]; fixedCharge: number; minCharge: number; placeholderRate: number; placeholderFixed: number };

/** Water bill for consumed units. Until the tariff is confirmed by the client, placeholder rates are used and labelled. */
export function waterBill(units: number, t: TariffInput): { rows: { label: string; amount: number }[]; charges: number; placeholder: boolean } {
  if (units < 0) throw new Error("Consumption cannot be negative");
  if (!t.confirmed) {
    const e = r2(units * t.placeholderRate);
    return { rows: [{ label: `${units} units × ₹${t.placeholderRate} (placeholder)`, amount: e }, { label: "Fixed charge (placeholder)", amount: t.placeholderFixed }], charges: r2(e + t.placeholderFixed), placeholder: true };
  }
  const rows: { label: string; amount: number }[] = [];
  let energy = 0;
  for (const s of [...t.slabs].sort((a, b) => a.from - b.from)) {
    const upper = s.to ?? Infinity;
    const q = Math.max(0, Math.min(units, upper) - Math.max(s.from - 1, 0));
    if (q > 0 && s.rate > 0) {
      energy += q * s.rate;
      rows.push({ label: `${s.from}–${s.to ?? "above"} units: ${q} × ₹${s.rate}`, amount: r2(q * s.rate) });
    }
  }
  rows.push({ label: "Fixed charge", amount: t.fixedCharge });
  const charges = Math.max(r2(energy + t.fixedCharge), t.minCharge);
  return { rows, charges, placeholder: false };
}

/** Consumption from readings; negative consumption is an exception (meter change / rollover), never billed. */
export function consumption(prev: number, curr: number): { units: number; exception: string | null } {
  const u = r2(curr - prev);
  return u < 0 ? { units: u, exception: "Reading lower than previous (meter change / rollover)" } : { units: u, exception: null };
}

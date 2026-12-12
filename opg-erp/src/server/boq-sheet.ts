import * as XLSX from "xlsx";

/**
 * Reads a tender BOQ the way the department actually hands it over.
 *
 * An e-procurement "Item Rate BoQ" does not start at row 1: ten rows of tender metadata sit above
 * the real header, the sheet is often legacy .xls, and the rows come in two levels — "1" is a
 * heading with no quantity, "1.01" is the measurable item beneath it. Reading it as a plain table
 * yields nothing usable, which is why the BOQ had to be retyped before.
 */
export type BoqRow = {
  srNo: string;
  parentSrNo: string | null;
  itemCode: string | null;
  category: string;        // the heading this item sits under, in the department's own wording
  description: string;
  unit: string;
  quantity: number;
  rate: number;
  heading: boolean;        // a group row: kept for context, never measured against
};

const clean = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim();

/** A heading in a tender BOQ is a whole paragraph of specification. As a section label only the
 *  opening clause is wanted — the full wording still lives on each item's own description. */
const sectionLabel = (text: string) => {
  const upto = text.search(/[,;(]| including | i\/c | conforming | as per /i);
  const cut = upto > 18 ? text.slice(0, upto) : text;
  return (cut.length > 68 ? cut.slice(0, 66).replace(/\s\S*$/, "") + "…" : cut).trim();
};
const key = (v: unknown) => clean(v).toLowerCase().replace(/[^a-z0-9]/g, "");

/** Column names seen on real tender sheets, each mapped to the field we want. */
const WANTED: Record<string, string[]> = {
  srNo:        ["slno", "sno", "srno", "serialno", "itemno"],
  description: ["itemdescription", "description", "particulars", "nameofwork", "item"],
  itemCode:    ["itemcodemake", "itemcode", "code", "make"],
  category:    ["category", "section", "group", "subhead", "head"],
  quantity:    ["quantity", "qty", "boqqty"],
  unit:        ["units", "unit", "uom"],
  rate:        ["estimatedrate", "rate", "basicrate", "ratein"],
};

/**
 * Tender sheets spell the same unit half a dozen ways — No. / Nos. / no / nos, RM / R.M / Rm,
 * cum / Cum / m3. Left alone they fill the unit master with duplicates that no longer match
 * across schemes. Only spellings of the SAME unit are folded together; anything unrecognised is
 * kept exactly as the department wrote it.
 */
const UNIT_ALIASES: Record<string, string> = {};
for (const [canon, spellings] of Object.entries({
  "No.": ["no", "no.", "nos", "nos.", "number", "each"],
  "RM":  ["rm", "r.m", "r.m.", "rmt", "runningmetre", "runningmeter"],
  "m":   ["m", "mtr", "mtrs", "metre", "meter"],
  "m²":  ["m2", "m²", "sqm", "sq.m", "sq.m.", "sqmt", "squaremetre"],
  "m³":  ["m3", "m³", "cum", "cu.m", "cu.m.", "cubicmetre"],
  "Qtl": ["qtl", "qtl.", "quintal", "quintals"],
  "MT":  ["mt", "m.t.", "tonne", "tonnes", "ton"],
  "Kg":  ["kg", "kgs", "kg.", "kilogram"],
  "Ltr": ["ltr", "ltrs", "litre", "litres", "liter", "l"],
  "Job": ["job", "jobs"],
  "Set": ["set", "sets"],
  "LS":  ["ls", "l.s.", "lumpsum", "lump sum"],
  "Hrs": ["hrs", "hr", "hour", "hours"],
  "Km":  ["km", "kms", "kilometre"],
  "Pair": ["pair", "pairs"],
})) for (const sp of spellings) UNIT_ALIASES[sp.replace(/[^a-z0-9²³]/gi, "").toLowerCase()] = canon;

const unitOf = (raw: string) => UNIT_ALIASES[raw.replace(/[^a-z0-9²³]/gi, "").toLowerCase()] ?? raw;

const numOf = (v: unknown) => {
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  const n = Number(clean(v).replace(/,/g, ""));
  return Number.isFinite(n) ? n : 0;
};

/** A row number like "1.01" hangs off "1"; a bare "7" or "94.0" is a top-level row. */
function parentOf(sr: string): string | null {
  const m = /^(\d+)\.(\d+)$/.exec(sr);
  if (!m) return null;
  return Number(m[2]) === 0 ? null : m[1];   // "94.0" is itself a top-level row, not a child
}

export function readBoqSheet(buf: Buffer): { rows: BoqRow[]; headerRow: number; sheet: string } {
  const wb = XLSX.read(buf, { type: "buffer" });           // handles .xls, .xlsx and .csv alike
  const sheet = wb.SheetNames.find((n) => !/macro/i.test(n)) ?? wb.SheetNames[0];
  const grid = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[sheet], { header: 1, blankrows: false, defval: "" });

  // Find the header wherever it sits — ten rows of tender preamble above it is normal.
  let headerRow = -1, col: Record<string, number> = {};
  for (let i = 0; i < Math.min(grid.length, 40); i++) {
    const cells = grid[i] ?? [];
    const found: Record<string, number> = {};
    cells.forEach((c, j) => {
      const k = key(c);
      for (const [field, names] of Object.entries(WANTED)) if (found[field] == null && names.includes(k)) found[field] = j;
    });
    if (found.srNo != null && found.description != null && found.quantity != null) { headerRow = i; col = found; break; }
  }
  if (headerRow < 0) throw new Error('Could not find the BOQ header. The sheet needs a row with "Sl. No.", "Item Description" and "Quantity".');

  const rows: BoqRow[] = [];
  let heading = "";                       // the most recent group row, carried down onto its items
  for (let i = headerRow + 1; i < grid.length; i++) {
    const r = grid[i] ?? [];
    const srNo = clean(r[col.srNo]);
    const description = clean(r[col.description]);
    if (!srNo || !description) continue;
    if (!/^\d+(\.\d+)?$/.test(srNo)) continue;              // "Total in Figures", "Quoted Rate" etc.
    if (/^\d+$/.test(description)) continue;                 // the 1-2-3-4 column-number row under the header

    const quantity = col.quantity == null ? 0 : numOf(r[col.quantity]);
    const unit = col.unit == null ? "" : unitOf(clean(r[col.unit]));
    const isHeading = !unit || quantity <= 0;      // a group row carries neither

    if (isHeading) { heading = description; }
    rows.push({
      srNo,
      parentSrNo: parentOf(srNo),
      itemCode: col.itemCode == null ? null : clean(r[col.itemCode]) || null,
      // The plain template names the section in its own column; a tender sheet has no
      // such column and marks sections with heading rows, carried down onto their items.
      category: sectionLabel(
        (col.category != null && clean(r[col.category])) || (isHeading ? description : heading),
      ),
      description,
      unit,
      quantity,
      rate: col.rate == null ? 0 : numOf(r[col.rate]),
      heading: isHeading,
    });
  }
  return { rows, headerRow, sheet };
}

import "server-only";
import ExcelJS from "exceljs";
import * as XLSX from "xlsx";
import Papa from "papaparse";
import { db } from "@/lib/db";
import { mbQuantity } from "@/lib/calc";
import { nextNumber } from "@/lib/numbering";

export type ImportKind = "MB" | "BOQ" | "DESIGN" | "SURVEY" | "CONSUMERS" | "PARTIES" | "ITEMS";
export const IMPORT_COLUMNS: Record<ImportKind, string[]> = {
  MB: ["MB Date", "Category", "Item", "Pipe ID", "Start Node", "Stop Node", "Zone", "Length", "Width", "Depth", "Nos", "Contractor"],
  BOQ: ["Sr No", "Category", "Item", "Unit", "BOQ Qty", "Rate"],
  DESIGN: ["Pipe ID", "Start", "Stop", "Length", "Material", "Zone"],
  SURVEY: ["Meter No", "Consumer Name", "Contact No", "Address", "Last Reading"],
  CONSUMERS: ["Consumer Code", "Name", "Father/Husband", "Phone", "Meter No", "Address", "Zone", "Route", "Category", "Opening Reading", "Arrears"],
  PARTIES: ["Party Name", "Type", "Category", "Mobile", "Email", "GSTIN", "State", "Billing Address", "Opening Balance", "Credit Days"],
  ITEMS: ["Item Code", "Item Name", "Type", "Category", "Unit", "HSN", "GST %", "Sales Price", "Purchase Price", "Low Stock Alert"],
};
type Row = Record<string, string>;
export type Preview = { batchId: string; total: number; valid: number; invalid: { row: number; error: string }[]; duplicates: { row: number; error: string }[]; sample: Row[] };

export async function parseFile(file: File): Promise<Row[]> {
  const buf = Buffer.from(await file.arrayBuffer());
  if (file.name.toLowerCase().endsWith(".csv")) {
    const r = Papa.parse<Row>(buf.toString("utf8").replace(/^﻿/, ""), { header: true, skipEmptyLines: true, transformHeader: (h) => h.trim() });
    return r.data;
  }
  // Government tender sheets are still issued as legacy .xls (BIFF). ExcelJS reads
  // only .xlsx and leaves the workbook empty on those, so SheetJS handles them —
  // the same reader the BOQ tender import already uses.
  if (/\.xlsx?$/i.test(file.name) && !/\.xlsx$/i.test(file.name)) {
    const wb = XLSX.read(buf, { type: "buffer" });
    const sheet = wb.Sheets[wb.SheetNames[0]];
    if (!sheet) throw new Error("That file has no readable sheet");
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "", raw: false });
    return rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k.trim(), v == null ? "" : String(v).trim()])));
  }
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(buf as unknown as ArrayBuffer);
  const ws = wb.worksheets[0];
  if (!ws) throw new Error("That file has no readable sheet — save it as .xlsx and try again");
  const out: Row[] = []; let headers: string[] = [];
  ws.eachRow((row, i) => {
    const vals = (row.values as unknown[]).slice(1).map((v) => (v instanceof Date ? v.toISOString().slice(0, 10) : v && typeof v === "object" && "text" in (v as object) ? String((v as { text: string }).text) : v == null ? "" : String(v).trim()));
    if (i === 1) headers = vals; else out.push(Object.fromEntries(headers.map((h, k) => [h, vals[k] ?? ""])));
  });
  return out;
}

const num = (v: string | undefined) => (v == null || v === "" ? null : Number(v));
const bad = (v: number | null) => v != null && (Number.isNaN(v) || v < 0);

/** Validates rows and stores a PREVIEW batch. Nothing is imported until commitImport. */
export async function previewImport(kind: ImportKind, schemeId: string | null, fileName: string, rows: Row[], userId: string, extra: { campaignId?: string } = {}): Promise<Preview> {
  if (rows.length > 10000) throw new Error("Maximum 10,000 rows per file");
  const invalid: Preview["invalid"] = [], duplicates: Preview["duplicates"] = [], ok: Row[] = [];
  const boq = schemeId ? await db.boqItem.findMany({ where: { schemeId, deletedAt: null } }) : [];
  const seen = new Set<string>();
  for (const [i, r] of rows.entries()) {
    const n = i + 2; // spreadsheet row number
    try {
      if (kind === "MB") {
        if (!schemeId) throw new Error("Scheme required");
        const item = boq.find((b) => b.srNo === String(r["Item"]).split(" ")[0] || b.description.toLowerCase() === String(r["Item"]).toLowerCase());
        if (!item) throw new Error(`Item "${r["Item"]}" not found in BOQ master`);
        if (!r["Pipe ID"]) throw new Error("Pipe ID missing");
        if (!/^\d{4}-\d{2}-\d{2}$/.test(r["MB Date"] ?? "")) throw new Error("MB Date must be YYYY-MM-DD");
        const dims = ["Length", "Width", "Depth", "Nos"].map((k) => num(r[k]));
        if (dims.some(bad)) throw new Error("Dimensions must be zero or positive numbers");
        if (!mbQuantity(...(dims as [number, number, number, number]))) throw new Error("Quantity is zero — enter dimensions");
        const key = [r["Pipe ID"], r["Start Node"], r["Stop Node"], item.id, r["MB Date"]].join("|");
        const dup = seen.has(key) || (await db.measurementEntry.findFirst({ where: { schemeId, pipeId: r["Pipe ID"], startNode: r["Start Node"] || null, stopNode: r["Stop Node"] || null, boqItemId: item.id, mbDate: new Date(r["MB Date"]), deletedAt: null } }));
        if (dup) { duplicates.push({ row: n, error: `Duplicate: ${r["Pipe ID"]} ${r["Start Node"]}→${r["Stop Node"]} item ${item.srNo} on ${r["MB Date"]}` }); continue; }
        seen.add(key); ok.push({ ...r, _boqItemId: item.id });
      } else if (kind === "BOQ") {
        if (!schemeId) throw new Error("Scheme required");
        if (!r["Sr No"] || !r["Item"] || !r["Unit"]) throw new Error("Sr No, Item and Unit are required");
        if (bad(num(r["BOQ Qty"])) || num(r["BOQ Qty"]) == null) throw new Error("BOQ Qty must be a number");
        if (seen.has(r["Sr No"]) || boq.some((b) => b.srNo === r["Sr No"])) { duplicates.push({ row: n, error: `Sr No ${r["Sr No"]} already exists` }); continue; }
        seen.add(r["Sr No"]); ok.push(r);
      } else if (kind === "DESIGN") {
        if (!schemeId) throw new Error("Scheme required");
        if (!r["Pipe ID"] || !r["Start"] || !r["Stop"]) throw new Error("Pipe ID, Start and Stop are required");
        if (bad(num(r["Length"])) || num(r["Length"]) == null) throw new Error("Length must be a number");
        if (seen.has(r["Pipe ID"]) || (await db.designPipe.findUnique({ where: { schemeId_pipeId: { schemeId, pipeId: r["Pipe ID"] } } }))) { duplicates.push({ row: n, error: `Pipe ${r["Pipe ID"]} already exists` }); continue; }
        seen.add(r["Pipe ID"]); ok.push(r);
      } else if (kind === "SURVEY") {
        if (!extra.campaignId) throw new Error("Campaign required");
        if (!r["Meter No"]) throw new Error("Meter No missing");
        if (seen.has(r["Meter No"]) || (await db.surveyRecord.findFirst({ where: { campaignId: extra.campaignId, meterNo: r["Meter No"] } }))) { duplicates.push({ row: n, error: `Meter ${r["Meter No"]} already in this campaign` }); continue; }
        seen.add(r["Meter No"]); ok.push(r);
      } else if (kind === "CONSUMERS") {
        if (!schemeId) throw new Error("Scheme required");
        if (!r["Consumer Code"] || !r["Name"]) throw new Error("Consumer Code and Name are required");
        if (r["Phone"] && !/^\d{10}$/.test(r["Phone"])) throw new Error("Phone must be 10 digits");
        if (seen.has(r["Consumer Code"]) || (await db.consumer.findUnique({ where: { code: r["Consumer Code"] } })) || (r["Meter No"] && (await db.consumer.findUnique({ where: { meterNo: r["Meter No"] } })))) { duplicates.push({ row: n, error: `Consumer ${r["Consumer Code"]} / meter already exists` }); continue; }
        seen.add(r["Consumer Code"]); ok.push(r);
      } else if (kind === "PARTIES") {
        if (!r["Party Name"] || !/^(customer|supplier)$/i.test(r["Type"] ?? "")) throw new Error("Party Name and Type (Customer/Supplier) are required");
        if (r["GSTIN"] && r["GSTIN"].length !== 15) throw new Error("GSTIN must be 15 characters");
        if (seen.has(r["Party Name"].toLowerCase()) || (await db.party.findFirst({ where: { name: { equals: r["Party Name"], mode: "insensitive" }, deletedAt: null } }))) { duplicates.push({ row: n, error: `Party ${r["Party Name"]} already exists` }); continue; }
        seen.add(r["Party Name"].toLowerCase()); ok.push(r);
      } else if (kind === "ITEMS") {
        if (!r["Item Code"] || !r["Item Name"]) throw new Error("Item Code and Item Name are required");
        if (seen.has(r["Item Code"]) || (await db.item.findUnique({ where: { code: r["Item Code"] } }))) { duplicates.push({ row: n, error: `Item code ${r["Item Code"]} already exists` }); continue; }
        seen.add(r["Item Code"]); ok.push(r);
      }
    } catch (e) { invalid.push({ row: n, error: (e as Error).message }); }
  }
  const batchNo = await db.$transaction((tx) => nextNumber(tx, "IMPORT", "IMP", 4));
  const b = await db.importBatch.create({ data: { batchNo, kind, schemeId, fileName, totalRows: rows.length, importedRows: 0, skippedRows: invalid.length + duplicates.length, errors: { rows: ok, invalid, duplicates, extra }, status: "PREVIEW", createdById: userId } });
  return { batchId: b.id, total: rows.length, valid: ok.length, invalid, duplicates, sample: ok.slice(0, 5) };
}

export async function commitImport(batchId: string, userId: string): Promise<number> {
  const b = await db.importBatch.findUniqueOrThrow({ where: { id: batchId } });
  if (b.status !== "PREVIEW") throw new Error("This batch was already processed");
  const payload = b.errors as { rows: Row[]; extra: { campaignId?: string } };
  const rows = payload.rows; const s = b.schemeId!;
  await db.$transaction(async (tx) => {
    for (const r of rows) {
      if (b.kind === "MB") {
        const boq = await tx.boqItem.findUniqueOrThrow({ where: { id: r._boqItemId } });
        const [l, w, d, n] = ["Length", "Width", "Depth", "Nos"].map((k) => num(r[k]));
        await tx.measurementEntry.create({ data: { schemeId: s, boqItemId: boq.id, pipeId: r["Pipe ID"], startNode: r["Start Node"] || null, stopNode: r["Stop Node"] || null, zone: r["Zone"] || null, mbDate: new Date(r["MB Date"]), length: l, width: w, depth: d, nos: n, quantity: mbQuantity(l, w, d, n), unit: boq.unit, contractor: r["Contractor"] || null, status: "DRAFT", importBatchId: b.id, createdById: userId } });
      } else if (b.kind === "BOQ") await tx.boqItem.create({ data: { schemeId: s, srNo: r["Sr No"], category: r["Category"] || "Other", description: r["Item"], unit: r["Unit"], quantity: Number(r["BOQ Qty"]), rate: Number(r["Rate"] || 0) } });
      else if (b.kind === "DESIGN") await tx.designPipe.create({ data: { schemeId: s, pipeId: r["Pipe ID"], startNode: r["Start"], stopNode: r["Stop"], length: Number(r["Length"]), material: r["Material"] || null, zone: r["Zone"] || null } });
      else if (b.kind === "SURVEY") { const c = await tx.surveyCampaign.findUniqueOrThrow({ where: { id: payload.extra.campaignId! } }); await tx.surveyRecord.create({ data: { campaignId: c.id, schemeId: c.schemeId, type: c.type, meterNo: r["Meter No"], consumerName: r["Consumer Name"] || null, phone: r["Contact No"] || null, address: r["Address"] || null, reading: num(r["Last Reading"]), status: "Pending", extra: { importBatch: b.batchNo } } }); }
      else if (b.kind === "CONSUMERS") await tx.consumer.create({ data: { schemeId: s, code: r["Consumer Code"], name: r["Name"], fatherName: r["Father/Husband"] || null, phone: r["Phone"] || null, meterNo: r["Meter No"] || null, address: r["Address"] || null, zone: r["Zone"] || null, route: r["Route"] || null, category: r["Category"] || "Domestic", lastReading: Number(r["Opening Reading"] || 0), openingArrears: Number(r["Arrears"] || 0), statusSource: "Import" } });
      else if (b.kind === "PARTIES") await tx.party.create({ data: { name: r["Party Name"], type: /customer/i.test(r["Type"]) ? "CUSTOMER" : "SUPPLIER", category: r["Category"] || null, phone: r["Mobile"] || null, email: r["Email"] || null, gstin: r["GSTIN"] || null, state: r["State"] || null, billingAddress: r["Billing Address"] || null, openingBalance: Number(r["Opening Balance"] || 0), creditDays: Number(r["Credit Days"] || 30) } });
      else if (b.kind === "ITEMS") await tx.item.create({ data: { code: r["Item Code"], name: r["Item Name"], kind: /service/i.test(r["Type"] ?? "") ? "SERVICE" : "PRODUCT", category: r["Category"] || null, unit: r["Unit"] || "PCS", hsn: r["HSN"] || null, gstRate: Number(r["GST %"] || 18), salePrice: Number(r["Sales Price"] || 0), purchasePrice: Number(r["Purchase Price"] || 0), lowStockAlert: Number(r["Low Stock Alert"] || 0) } });
    }
    await tx.importBatch.update({ where: { id: b.id }, data: { status: "COMPLETED", importedRows: rows.length } });
  }, { timeout: 120000 });
  return rows.length;
}

/** Rolls back an MB import batch (only if none of its rows were approved or billed). */
export async function rollbackImport(batchId: string) {
  const b = await db.importBatch.findUniqueOrThrow({ where: { id: batchId } });
  if (b.kind !== "MB") throw new Error("Rollback is available for MB uploads");
  const approved = await db.measurementEntry.count({ where: { importBatchId: b.id, status: "APPROVED" } });
  if (approved) throw new Error(`${approved} rows from this batch are approved — return them first`);
  await db.$transaction([db.measurementEntry.deleteMany({ where: { importBatchId: b.id } }), db.importBatch.update({ where: { id: b.id }, data: { status: "ROLLED_BACK" } })]);
}

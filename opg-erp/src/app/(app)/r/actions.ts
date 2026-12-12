"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { type CurrentUser, requirePerm } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { assertScheme } from "@/lib/scope";
import { errMsg, type ActionState } from "@/lib/forms";
import { RESOURCES, coerce } from "@/server/resources";
import { parseFile } from "@/server/imports";
import { readBoqSheet } from "@/server/boq-sheet";
import { db } from "@/lib/db";

export async function saveResource(key: string, id: string | null, _s: ActionState, fd: FormData): Promise<ActionState> {
  const r = RESOURCES[key]; if (!r) return { message: "Unknown resource" };
  const u = await requirePerm(r.module, id ? "edit" : "create");
  const raw: Record<string, string> = {}; const checks = new Set<string>();
  fd.forEach((v, k) => { if (typeof v === "string") { raw[k] = v.trim(); if (v === "on") checks.add(k); } });
  const { data, errors } = coerce(r.fields.filter((f) => !f.computed), raw, checks);
  if (Object.keys(errors).length) return { message: "Please fix the highlighted fields", errors };
  if (typeof data.schemeId === "string") assertScheme(u, data.schemeId);
  try {
    const dl = r.delegate();
    if (id) {
      const before = await dl.findUnique({ where: { id } });
      await dl.update({ where: { id }, data });
      await audit(u, { action: "UPDATE", entityType: r.singular, entityId: id, before, after: data });
    } else {
      const rec = await dl.create({ data });
      await audit(u, { action: "CREATE", entityType: r.singular, entityId: rec.id, after: data });
    }
  } catch (e) { return { message: errMsg(e) }; }
  revalidatePath(`/r/${key}`);
  redirect(`/r/${key}?msg=${encodeURIComponent(`${r.singular} saved`)}`);
}

export async function deleteResource(key: string, id: string) {
  const r = RESOURCES[key]; if (!r) return;
  const u = await requirePerm(r.module, "delete");
  const dl = r.delegate();
  try {
    if (r.softDelete) await dl.update({ where: { id }, data: { deletedAt: new Date() } });
    else await dl.delete({ where: { id } });
    await audit(u, { action: "DELETE", entityType: r.singular, entityId: id, summary: r.softDelete ? "soft delete" : "deleted" });
  } catch (e) { redirect(`/r/${key}?err=${encodeURIComponent("Cannot delete: " + errMsg(e).slice(0, 120))}`); }
  revalidatePath(`/r/${key}`);
  redirect(`/r/${key}?msg=${encodeURIComponent(`${r.singular} deleted`)}`);
}

/** Bulk upload rows into any master from the CSV / Excel file the sample template describes. */
export async function uploadResourceRows(key: string, _s: ActionState, fd: FormData): Promise<ActionState> {
  const r = RESOURCES[key]; if (!r) return { message: "Unknown resource" };
  const u = await requirePerm(r.module, "create");
  const file = fd.get("file");
  if (!(file instanceof File) || !file.size) return { message: "Choose a .csv or .xlsx file first" };

  const schemeId = String(fd.get("schemeId") ?? "").trim();
  if (r.scheme) { if (!schemeId) return { message: "Pick the scheme these rows belong to" }; assertScheme(u, schemeId); }

  // A tender BOQ is not a plain table — ten rows of preamble above the header, legacy .xls, and
  // rows in two levels. It gets its own reader so the department's own file can be uploaded as
  // it came, with nothing retyped.
  if (key === "boq") return importTenderBoq(file, schemeId, u);

  let rows: Record<string, string>[];
  try { rows = await parseFile(file); } catch (e) { return { message: "Could not read the file: " + errMsg(e) }; }
  if (!rows.length) return { message: "The file has no data rows" };

  // Header labels (as the sample writes them) back to field names; the field name itself is accepted too.
  const norm = (x: string) => x.trim().replace(/\*+$/, "").trim().toLowerCase();
  const byLabel = new Map<string, string>();
  for (const f of r.fields) { if (f.computed) continue; byLabel.set(norm(f.label), f.name); byLabel.set(norm(f.name), f.name); }

  const dl = r.delegate();
  const fields = r.fields.filter((f) => !f.computed);
  let made = 0; const failed: string[] = [];
  for (const [i, row] of rows.entries()) {
    const raw: Record<string, string> = {}; const checks = new Set<string>();
    for (const [h, v] of Object.entries(row)) {
      const name = byLabel.get(norm(h)); if (!name) continue;
      const val = String(v ?? "").trim(); if (!val) continue;
      if (/^(yes|true|1)$/i.test(val)) checks.add(name);
      raw[name] = val;
    }
    if (r.scheme) raw.schemeId = schemeId;
    if (!Object.keys(raw).length) continue;
    const gen = r.generate ? await r.generate(db) : {};
    const { data, errors } = coerce(fields, raw, checks);
    const merged = { ...gen, ...data };
    if (Object.keys(errors).length) { failed.push(`Row ${i + 2}: ${Object.values(errors)[0]}`); continue; }
    try { const rec = await dl.create({ data: merged }); made++; await audit(u, { action: "CREATE", entityType: r.singular, entityId: rec.id, summary: `bulk upload ${file.name}` }); }
    catch (e) { failed.push(`Row ${i + 2}: ${errMsg(e).slice(0, 90)}`); }
  }
  revalidatePath(`/r/${key}`);
  if (!made) return { message: `Nothing imported. ${failed.slice(0, 3).join(" · ")}` };
  return { ok: true, message: `${made} row(s) added${failed.length ? ` · ${failed.length} skipped: ${failed.slice(0, 3).join(" · ")}` : ""}` };
}

/** Delete every row whose id is ticked on the list. */
export async function bulkDeleteResource(key: string, fd: FormData) {
  const r = RESOURCES[key]; if (!r) return;
  const u = await requirePerm(r.module, "delete");
  const ids = fd.getAll("ids").map(String).filter(Boolean);
  if (!ids.length) redirect(`/r/${key}?err=${encodeURIComponent("Tick the rows to delete first")}`);
  const dl = r.delegate();
  let done = 0; let stuck = 0;
  for (const id of ids) {
    try {
      if (r.softDelete) await dl.update({ where: { id }, data: { deletedAt: new Date() } });
      else await dl.delete({ where: { id } });
      done++;
    } catch { stuck++; }
  }
  await audit(u, { action: "DELETE", entityType: r.singular, entityId: ids[0], summary: `bulk delete ${done} row(s)` });
  revalidatePath(`/r/${key}`);
  redirect(`/r/${key}?msg=${encodeURIComponent(`${done} deleted${stuck ? `, ${stuck} in use and kept` : ""}`)}`);
}


/**
 * Loads a BOQ straight from the department's own sheet. Heading rows ("1", "5") carry no quantity
 * and are not measurable, so they are not stored as items; their wording is carried down onto the
 * items beneath them instead, and parentSrNo keeps the numbering intact. A row number already in
 * the scheme is skipped rather than overwritten — re-uploading a corrected sheet must never
 * silently change a rate that measurements have already been billed at.
 */
async function importTenderBoq(file: File, schemeId: string, u: CurrentUser): Promise<ActionState> {
  let parsed;
  try { parsed = readBoqSheet(Buffer.from(await file.arrayBuffer())); }
  catch (e) { return { message: "Could not read the BOQ: " + errMsg(e) }; }

  const items = parsed.rows.filter((r) => !r.heading);
  if (!items.length) return { message: "No measurable rows found — every row needs a quantity and a unit." };

  const existing = new Set((await db.boqItem.findMany({ where: { schemeId }, select: { srNo: true } })).map((x) => x.srNo));
  const fresh = items.filter((r) => !existing.has(r.srNo));
  const skipped = items.length - fresh.length;

  if (fresh.length) {
    await db.boqItem.createMany({
      data: fresh.map((r) => ({
        schemeId, srNo: r.srNo, parentSrNo: r.parentSrNo, itemCode: r.itemCode,
        category: r.category, description: r.description, unit: r.unit,
        quantity: r.quantity, rate: r.rate,
      })),
      skipDuplicates: true,
    });
    // Units the sheet used that the master does not know yet, so the dropdowns match the BOQ.
    const known = new Set((await db.lookup.findMany({ where: { list: "UNIT" }, select: { value: true } })).map((x) => x.value.toLowerCase()));
    const add = [...new Set(fresh.map((r) => r.unit).filter((x) => x && !known.has(x.toLowerCase())))];
    if (add.length) await db.lookup.createMany({ data: add.map((value) => ({ list: "UNIT", value })), skipDuplicates: true });
  }

  await audit(u, { action: "IMPORT", entityType: "BoqItem", entityId: schemeId, summary: `BOQ import: ${fresh.length} items from ${file.name}` });
  revalidatePath("/r/boq");
  const head = parsed.rows.length - items.length;
  return {
    message: `${fresh.length} BOQ items loaded from sheet "${parsed.sheet}" (header on row ${parsed.headerRow + 1}).`
      + ` ${head} heading row${head === 1 ? "" : "s"} used as the section name.`
      + (skipped ? ` ${skipped} row${skipped === 1 ? "" : "s"} already in this scheme, left untouched.` : ""),
    ok: true,
  };
}

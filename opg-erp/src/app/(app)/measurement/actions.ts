"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requirePerm } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { assertScheme } from "@/lib/scope";
import { saveUpload } from "@/lib/files";
import { errMsg, fdObject, optNum, reqStr, dateStr, zodErrors, type ActionState } from "@/lib/forms";
import { mbQuantity } from "@/lib/calc";
import { createMb, findDuplicate, validateMb, type MbInput } from "@/server/mb";

const MbSchema = z.object({
  schemeId: reqStr("Select a scheme"), boqItemId: reqStr("Select a BOQ item"), pipeId: reqStr("Pipe ID is required"), startNode: z.string().optional(), stopNode: z.string().optional(),
  zone: z.string().optional(), mbDate: dateStr, length: optNum, width: optNum, depth: optNum, nos: optNum, manualQty: optNum, manualReason: z.string().optional(),
  contractor: z.string().optional(), remarks: z.string().optional(), gps: z.string().optional(),
  poId: z.string().optional(), poRate: optNum,
});

export async function saveMbSingle(_s: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requirePerm("measurement", "create");
  const parsed = MbSchema.safeParse(fdObject(fd));
  if (!parsed.success) return { message: "Please fix the highlighted fields", errors: zodErrors(parsed.error) };
  const i = parsed.data as MbInput;
  const status = fd.get("intent") === "draft" ? "DRAFT" : "SUBMITTED";
  try {
    assertScheme(u, i.schemeId);
    const dup = await findDuplicate(db, i);
    // A duplicate is never saved — no override.
    if (dup) return { message: `Duplicate: MB #${dup.mbNo} already has this scheme, pipe, nodes, item and MB date. Change one of them, or edit MB #${dup.mbNo}.`, errors: { pipeId: "Already entered in MB #" + dup.mbNo } };
    i.photoId = await saveUpload(fd.get("photo"), "MeasurementEntry", u.id, fd.get("photo__geo"));
    const mb = await db.$transaction(async (tx) => {
      const m = await createMb(tx, u.id, i, status);
      await audit(u, { action: status === "DRAFT" ? "CREATE" : "SUBMIT", entityType: "MeasurementEntry", entityId: m.id, summary: `MB #${m.mbNo}`, after: { ...i, quantity: m.quantity } }, tx);
      return m;
    });
    revalidatePath("/measurement/mb");
    redirect(`/measurement/add?scheme=${i.schemeId}&msg=${encodeURIComponent(`MB #${mb.mbNo} ${status === "DRAFT" ? "saved as draft" : "submitted for approval"}`)}`);
  } catch (e) { if ((e as { digest?: string }).digest?.startsWith("NEXT_REDIRECT")) throw e; return { message: errMsg(e) }; }
}

export type BulkRow = { mbDate: string; boqItemId: string; pipeId: string; startNode?: string; stopNode?: string; zone?: string; length?: number | null; width?: number | null; depth?: number | null; nos?: number | null };
export type BulkResult = { ok: boolean; message: string; rows: { index: number; status: "saved" | "invalid" | "duplicate"; message: string }[] };

/** Bulk save from the Excel-view grid. Invalid and duplicate rows are reported and never silently created. */
export async function saveMbBulk(schemeId: string, contractor: string, rows: BulkRow[], submit: boolean): Promise<BulkResult> {
  const u = await requirePerm("measurement", "create");
  assertScheme(u, schemeId);
  const results: BulkResult["rows"] = []; let saved = 0;
  for (const [index, r] of rows.entries()) {
    const i: MbInput = { ...r, schemeId, contractor };
    try {
      if (!r.boqItemId || !r.pipeId || !r.mbDate) throw new Error("Missing item, pipe or MB date");
      await validateMb(db, i);
      const dup = await findDuplicate(db, i);
      if (dup) { results.push({ index, status: "duplicate", message: `Duplicate of MB #${dup.mbNo}` }); continue; }
      const m = await createMb(db, u.id, i, submit ? "SUBMITTED" : "DRAFT");
      saved++; results.push({ index, status: "saved", message: `MB #${m.mbNo}` });
    } catch (e) { results.push({ index, status: "invalid", message: errMsg(e) }); }
  }
  await audit(u, { action: "BULK_CREATE", entityType: "MeasurementEntry", summary: `${saved} of ${rows.length} rows saved (${submit ? "submitted" : "draft"})` });
  revalidatePath("/measurement/mb");
  return { ok: saved > 0, message: `${saved} of ${rows.length} rows saved${saved < rows.length ? " — fix or remove the highlighted rows" : ""}`, rows: results };
}

export async function approveMb(id: string) {
  const u = await requirePerm("measurement", "approve");
  const m = await db.measurementEntry.findUniqueOrThrow({ where: { id } });
  assertScheme(u, m.schemeId);
  if (m.status !== "SUBMITTED") redirect(`/measurement/mb?err=${encodeURIComponent("Only submitted entries can be approved")}`);
  if (m.createdById === u.id && u.role !== "Super Admin") redirect(`/measurement/mb?err=${encodeURIComponent("You cannot approve your own entry")}`);
  await db.measurementEntry.update({ where: { id }, data: { status: "APPROVED", approvedById: u.id, approvedAt: new Date(), rejectReason: null } });
  await audit(u, { action: "APPROVE", entityType: "MeasurementEntry", entityId: id, summary: `MB #${m.mbNo}` });
  revalidatePath("/measurement/mb");
  redirect(`/measurement/mb?msg=${encodeURIComponent(`MB #${m.mbNo} approved`)}`);
}

export async function rejectMb(id: string, reason?: string) {
  const u = await requirePerm("measurement", "approve");
  if (!reason) redirect(`/measurement/mb?err=${encodeURIComponent("A reason is required")}`);
  const m = await db.measurementEntry.findUniqueOrThrow({ where: { id } });
  assertScheme(u, m.schemeId);
  await db.measurementEntry.update({ where: { id }, data: { status: "RETURNED", rejectReason: reason } });
  await audit(u, { action: "RETURN", entityType: "MeasurementEntry", entityId: id, summary: `MB #${m.mbNo}`, reason });
  revalidatePath("/measurement/mb");
  redirect(`/measurement/mb?msg=${encodeURIComponent(`MB #${m.mbNo} returned to creator`)}`);
}

export async function submitMb(id: string) {
  const u = await requirePerm("measurement", "edit");
  const m = await db.measurementEntry.findUniqueOrThrow({ where: { id } });
  if (!["DRAFT", "RETURNED"].includes(m.status)) redirect(`/measurement/mb?err=${encodeURIComponent("Only draft or returned entries can be submitted")}`);
  await db.measurementEntry.update({ where: { id }, data: { status: "SUBMITTED" } });
  await audit(u, { action: "SUBMIT", entityType: "MeasurementEntry", entityId: id, summary: `MB #${m.mbNo}` });
  redirect(`/measurement/mb?msg=${encodeURIComponent(`MB #${m.mbNo} submitted`)}`);
}

export async function deleteMb(id: string, reason?: string) {
  const u = await requirePerm("measurement", "delete");
  const m = await db.measurementEntry.findUniqueOrThrow({ where: { id }, include: { raBillLine: true } });
  if (m.raBillLine) redirect(`/measurement/mb?err=${encodeURIComponent("Billed MB entries cannot be deleted")}`);
  await db.measurementEntry.update({ where: { id }, data: { deletedAt: new Date(), deleteReason: reason ?? "" } });
  await audit(u, { action: "DELETE", entityType: "MeasurementEntry", entityId: id, summary: `MB #${m.mbNo} (soft delete)`, reason });
  redirect(`/measurement/mb?msg=${encodeURIComponent(`MB #${m.mbNo} deleted (restorable by admin)`)}`);
}

const EditSchema = MbSchema.extend({ reason: reqStr("A reason for the edit is required") });
export async function editMb(id: string, _s: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requirePerm("measurement", "edit");
  const parsed = EditSchema.safeParse(fdObject(fd));
  if (!parsed.success) return { message: "Please fix the highlighted fields", errors: zodErrors(parsed.error) };
  const before = await db.measurementEntry.findUniqueOrThrow({ where: { id }, include: { raBillLine: true } });
  if (before.raBillLine) return { message: "This entry is already billed in an RA bill and is locked. Use a supplementary MB." };
  const i = parsed.data as MbInput & { reason: string };
  try {
    const { qty, boq } = await validateMb(db, i);
    const after = await db.measurementEntry.update({ where: { id }, data: {
      boqItemId: i.boqItemId, pipeId: i.pipeId, startNode: i.startNode || null, stopNode: i.stopNode || null, zone: i.zone || null, mbDate: new Date(i.mbDate),
      length: i.length ?? null, width: i.width ?? null, depth: i.depth ?? null, nos: i.nos ?? null, quantity: qty, unit: boq.unit, contractor: i.contractor, remarks: i.remarks,
      revision: { increment: 1 }, status: before.status === "APPROVED" ? "SUBMITTED" : before.status,
    } });
    await audit(u, { action: "EDIT", entityType: "MeasurementEntry", entityId: id, summary: `MB #${before.mbNo} → revision ${after.revision}`, before, after, reason: i.reason });
  } catch (e) { return { message: errMsg(e) }; }
  redirect(`/measurement/mb/${id}?msg=${encodeURIComponent("Changes saved · revision logged")}`);
}

export async function quantityPreview(l?: number, w?: number, d?: number, n?: number) { return mbQuantity(l, w, d, n); }

/** Add a comment to one MB record. Anyone who can view measurement may comment. */
export async function addComment(entityId: string, _prev: unknown, fd: FormData): Promise<ActionState> {
  const u = await requirePerm("measurement", "view");
  const body = String(fd.get("body") ?? "").trim();
  if (!body) return { ok: false, message: "Write something first." };
  await db.comment.create({ data: { entityType: "MeasurementEntry", entityId, body: body.slice(0, 2000), authorId: u.id, authorEmail: u.email } });
  revalidatePath(`/measurement/mb/${entityId}`);
  return { ok: true, message: "Comment added." };
}

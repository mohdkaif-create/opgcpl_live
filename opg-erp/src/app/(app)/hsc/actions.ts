"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requirePerm } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { assertScheme } from "@/lib/scope";
import { saveUpload } from "@/lib/files";
import { nextNumber } from "@/lib/numbering";
import { moveStock } from "@/lib/stock";
import { errMsg, fdObject, phone, reqStr, zodErrors, type ActionState } from "@/lib/forms";

const int0 = z.preprocess((v) => (v === "" || v == null ? 0 : Number(v)), z.number().int().min(0, "Cannot be negative"));
const ApplySchema = z.object({
  schemeId: reqStr("Select a scheme"), applicantName: reqStr(), fatherName: reqStr(), phone, email: z.string().optional(), gender: z.string().optional(), address: reqStr(), zone: z.string().optional(), landmark: z.string().optional(), gps: reqStr("Capture GPS location"),
  maleCount: int0, femaleCount: int0, religion: z.string().optional(), caste: z.string().optional(), occupation: z.string().optional(), rationCard: z.string().optional(), houseCategory: z.string().optional(), disability: z.string().optional(),
  connectionType: z.string().optional(), category: z.string().optional(), connectionSize: z.string().optional(), idProofType: reqStr("Pick at least one ID proof"), idProofNo: reqStr(), signature: z.string().optional(),
});

export async function applyHsc(_s: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requirePerm("hsc", "create");
  const p = ApplySchema.safeParse(fdObject(fd));
  if (!p.success) return { message: "Please fix the highlighted fields", errors: zodErrors(p.error) };
  if (fd.get("consent") !== "on") return { message: "Applicant consent is required", errors: { consent: "Required" } };
  let appNo = "";
  try {
    assertScheme(u, p.data.schemeId);
    const docs = [await saveUpload(fd.get("idDoc"), "HscApplication", u.id), await saveUpload(fd.get("addressDoc"), "HscApplication", u.id), await saveUpload(fd.get("photo"), "HscApplication", u.id)].filter(Boolean);
    await db.$transaction(async (tx) => {
      appNo = await nextNumber(tx, "HSCAPP", "HSC-APP");
      // The connection block was dropped from the public form; the installer still records New / Existing at install time.
      const a = await tx.hscApplication.create({ data: { ...p.data, connectionType: p.data.connectionType || "New HSC", category: p.data.category || "Domestic", appNo, documentIds: docs, createdById: u.id } });
      await audit(u, { action: "CREATE", entityType: "HscApplication", entityId: a.id, summary: appNo }, tx);
    });
  } catch (e) { return { message: errMsg(e) }; }
  revalidatePath("/hsc/applications");
  redirect(`/hsc/applications?msg=${encodeURIComponent(`Application ${appNo} submitted for document check`)}`);
}

const FLOW = ["SUBMITTED", "DOC_CHECK", "SITE_VERIFICATION", "APPROVED"];
export async function advanceApplication(id: string) {
  const u = await requirePerm("hsc", "approve");
  const a = await db.hscApplication.findUniqueOrThrow({ where: { id } });
  const i = FLOW.indexOf(a.status); if (i < 0 || i >= 3) redirect(`/hsc/applications?err=${encodeURIComponent("Cannot advance this application")}`);
  await db.hscApplication.update({ where: { id }, data: { status: FLOW[i + 1] } });
  await audit(u, { action: "STAGE", entityType: "HscApplication", entityId: id, summary: `${a.appNo}: ${a.status} → ${FLOW[i + 1]}` });
  redirect(`/hsc/applications?msg=${encodeURIComponent(`${a.appNo} → ${FLOW[i + 1].replace(/_/g, " ").toLowerCase()}`)}`);
}
export async function rejectApplication(id: string, reason?: string) {
  const u = await requirePerm("hsc", "approve");
  const a = await db.hscApplication.update({ where: { id }, data: { status: "REJECTED", rejectReason: reason } });
  await audit(u, { action: "REJECT", entityType: "HscApplication", entityId: id, summary: a.appNo, reason });
  redirect(`/hsc/applications?msg=${encodeURIComponent(`${a.appNo} rejected`)}`);
}

const InstallSchema = z.object({
  applicationId: z.string().optional(), schemeId: reqStr("Select a scheme"), installedOn: reqStr(), contractor: reqStr(), meterNo: reqStr("Meter number is required"), initialReading: z.coerce.number().min(0),
  consumerName: reqStr(), fatherName: reqStr(), phone, address: reqStr(), zone: z.string().optional(), gps: reqStr("Capture GPS location"), pipeId: reqStr(), startNode: reqStr(), endNode: reqStr(),
  gender: z.string().optional(), idProofType: reqStr(), idProofNo: reqStr(), caste: z.string().optional(), maleCount: int0, femaleCount: int0, godownId: reqStr("Select the issuing store"),
  consumerSign: z.string().optional(),
});

export async function installHsc(_s: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requirePerm("hsc", "create");
  const p = InstallSchema.safeParse(fdObject(fd));
  if (!p.success) return { message: "Please fix the highlighted fields", errors: zodErrors(p.error) };
  const d = p.data;
  const fittings: { itemId: string; item: string; qty: number }[] = [];
  fd.forEach((v, k) => { if (k.startsWith("fit_") && Number(v) > 0) fittings.push({ itemId: k.slice(4), item: "", qty: Number(v) }); });
  let code = "";
  try {
    assertScheme(u, d.schemeId);
    if (await db.hscInstallation.findUnique({ where: { meterNo: d.meterNo } })) return { message: `Meter ${d.meterNo} is already installed — duplicate blocked`, errors: { meterNo: "Duplicate meter" } };
    const photos = [await saveUpload(fd.get("meter1"), "HscInstallation", u.id, fd.get("meter1__geo")), await saveUpload(fd.get("meter2"), "HscInstallation", u.id, fd.get("meter2__geo")), await saveUpload(fd.get("householdDoc"), "HscInstallation", u.id)];
    await db.$transaction(async (tx) => {
      const items = await tx.item.findMany({ where: { id: { in: fittings.map((f) => f.itemId) } } });
      fittings.forEach((f) => (f.item = items.find((i) => i.id === f.itemId)?.name ?? ""));
      code = await nextNumber(tx, "HSCID", "HSC-", 5, false);
      const { godownId, ...rest } = d;
      const inst = await tx.hscInstallation.create({ data: { ...rest, applicationId: d.applicationId || null, hscCode: code, fittings, photoIds: photos, createdById: u.id, createdByEmail: u.email } });
      await moveStock(tx, fittings.map((f) => ({ itemId: f.itemId, godownId, qty: -f.qty, type: "ISSUE", sourceType: "HscInstallation", sourceId: inst.id, schemeId: d.schemeId, note: `HSC ${code}`, userId: u.id })));
      if (d.applicationId) await tx.hscApplication.update({ where: { id: d.applicationId }, data: { status: "INSTALLED" } });
      await audit(u, { action: "CREATE", entityType: "HscInstallation", entityId: inst.id, summary: `${code} meter ${d.meterNo}` }, tx);
    });
  } catch (e) { return { message: errMsg(e) }; }
  revalidatePath("/hsc/installed");
  redirect(`/hsc/installed?msg=${encodeURIComponent(`Installation ${code} saved · fittings issued from store · pending verification`)}`);
}

/** Approval activates a consumer (and meter) for billing. */
export async function setInstallationStatus(id: string, status: "APPROVED" | "REJECTED" | "DUPLICATE", reason?: string) {
  const u = await requirePerm("hsc", "approve");
  const h = await db.hscInstallation.findUniqueOrThrow({ where: { id } });
  await db.$transaction(async (tx) => {
    let consumerId = h.consumerId;
    if (status === "APPROVED" && !consumerId) {
      const sch = await tx.scheme.findUniqueOrThrow({ where: { id: h.schemeId } });
      const existing = await tx.consumer.findUnique({ where: { meterNo: h.meterNo } });
      if (existing) consumerId = existing.id;
      else {
        const code = await nextNumber(tx, "CONS:" + sch.code, sch.code.split("-")[0] + "-C", 4, false);
        consumerId = (await tx.consumer.create({ data: { code, schemeId: h.schemeId, name: h.consumerName, fatherName: h.fatherName, phone: h.phone, meterNo: h.meterNo, address: h.address, zone: h.zone, lastReading: h.initialReading, lastReadingDate: h.createdAt, statusSource: "HSC Installation" } })).id;
      }
    }
    await tx.hscInstallation.update({ where: { id }, data: { status, consumerId } });
    await audit(u, { action: status, entityType: "HscInstallation", entityId: id, summary: h.hscCode, reason }, tx);
  });
  revalidatePath("/hsc/installed");
  redirect(`/hsc/installed/${id}?msg=${encodeURIComponent(status === "APPROVED" ? "Approved · consumer & meter activated for billing" : `Marked ${status.toLowerCase()}`)}`);
}

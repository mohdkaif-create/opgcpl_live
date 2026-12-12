"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requirePerm } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { checkRepeatSurvey } from "@/server/survey-rules";
import { assertScheme } from "@/lib/scope";
import { saveUpload } from "@/lib/files";
import { nextNumber } from "@/lib/numbering";
import { errMsg, fdObject, optNum, optStr, phone, reqStr, zodErrors, type ActionState } from "@/lib/forms";

/** Throws unless the campaign is RUNNING and now is inside its window (server time). */
async function openCampaign(id: string) {
  const c = await db.surveyCampaign.findUnique({ where: { id } });
  if (!c) throw new Error("Campaign not found");
  const now = new Date();
  if (c.status !== "RUNNING" || now < c.startAt || now > c.endAt) throw new Error(`Campaign ${c.code} is not open (window ${c.startAt.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} → ${c.endAt.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}, status ${c.status}) — entry rejected`);
  return c;
}

export async function lookupMeter(meterNo: string) {
  const u = await requirePerm("survey", "view");
  const c = await db.consumer.findUnique({ where: { meterNo: meterNo.trim() } });
  if (!c || (!u.allSchemes && !u.schemeIds.includes(c.schemeId))) return null;
  return { code: c.code, name: c.name, phone: u.viewPersonal ? c.phone : null, address: c.address, lastReading: Number(c.lastReading), lastReadingDate: c.lastReadingDate?.toISOString().slice(0, 10) ?? null };
}

const MeterSchema = z.object({ campaignId: reqStr("Select a campaign"), meterNo: reqStr("Meter number is required"), consumerName: optStr, phone: phone.optional().or(z.literal("")), status: reqStr(), condition: reqStr(), reading: optNum, gps: reqStr("Capture GPS location"), remarks: optStr });

export async function saveMeterSurvey(_s: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requirePerm("survey", "create");
  const p = MeterSchema.safeParse(fdObject(fd));
  if (!p.success) return { message: "Please fix the highlighted fields", errors: zodErrors(p.error) };
  const d = p.data; let msg = "";
  try {
    const c = await openCampaign(d.campaignId); assertScheme(u, c.schemeId);
    const photoId = await saveUpload(fd.get("photo"), "SurveyRecord", u.id, fd.get("photo__geo"));
    const consumer = await db.consumer.findUnique({ where: { meterNo: d.meterNo } });
    // Only a record that has not itself been superseded counts as "already surveyed".
    const dup = await db.surveyRecord.findFirst({ where: { campaignId: c.id, meterNo: d.meterNo, isDuplicate: false, supersededById: null, surveyorEmail: { not: null } }, orderBy: { srn: "asc" } });
    const override = String(fd.get("override") ?? "") === "1";
    const reason = String(fd.get("overrideReason") ?? "").trim();
    const stop = checkRepeatSurvey({ dup, override, reason, subject: `Meter ${d.meterNo}`, field: "meterNo" });
    if (stop) return stop;
    const exception = consumer && d.reading != null && d.reading < Number(consumer.lastReading);
    const r = await db.surveyRecord.create({ data: { campaignId: c.id, schemeId: c.schemeId, type: "METER", surveyorEmail: u.email, consumerId: consumer?.id, meterNo: d.meterNo, consumerName: d.consumerName ?? consumer?.name, phone: d.phone || consumer?.phone, status: d.status, condition: d.condition, reading: d.reading, newOld: consumer ? "Existing" : "New entity", address: consumer?.address, photoId, gps: d.gps, isDuplicate: !!dup, duplicateOfId: dup?.id, extra: { remarks: d.remarks, readingException: !!exception } } });
    await audit(u, { action: "CREATE", entityType: "SurveyRecord", entityId: r.id, summary: `SRN ${r.srn} meter ${d.meterNo}${dup ? ` (duplicate of SRN ${dup.srn})` : ""}` });
    if (dup) {
      // The earlier record is kept and marked superseded, so the old reading is still readable
      // but only the new one counts anywhere that asks what the meter's survey says.
      await db.surveyRecord.update({ where: { id: dup.id }, data: { supersededById: r.id, overriddenBy: u.email, overrideReason: reason } });
      await audit(u, { action: "UPDATE", entityType: "SurveyRecord", entityId: dup.id, summary: `SRN ${dup.srn} superseded by SRN ${r.srn} — ${reason}` });
    }
    msg = dup ? `SRN ${r.srn} saved — SRN ${dup.srn} overridden` : exception ? `Saved SRN ${r.srn} — reading lower than last reading, marked as exception` : `Survey SRN ${r.srn} stored · photo, GPS and time saved`;
  } catch (e) { return { message: errMsg(e) }; }
  revalidatePath("/survey/records");
  redirect(`/survey/meter?msg=${encodeURIComponent(msg)}`);
}

const AreaSchema = z.object({ campaignId: reqStr("Select a campaign"), surveyDate: reqStr(), area: reqStr("Select area / ward"), street: optStr, newOld: reqStr(), consumerCode: optStr, consumerName: reqStr(), fatherName: optStr, phone, address: reqStr(), propertyType: optStr, floors: optNum, members: optNum, connection: optStr, meterNo: optStr, willing: optStr, gps: reqStr("Capture GPS location"), remarks: optStr });

export async function saveAreaSurvey(_s: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requirePerm("survey", "create");
  const p = AreaSchema.safeParse(fdObject(fd));
  if (!p.success) return { message: "Please fix the highlighted fields", errors: zodErrors(p.error) };
  const d = p.data; let msg = "";
  try {
    const c = await openCampaign(d.campaignId); assertScheme(u, c.schemeId);
    if (c.type !== "AREA") throw new Error("Select an Area Survey campaign");
    let consumerId: string | undefined;
    if (d.newOld === "Old consumer") { if (!d.consumerCode) return { message: "Consumer code is required for an old consumer", errors: { consumerCode: "Required" } }; const k = await db.consumer.findUnique({ where: { code: d.consumerCode } }); if (!k) return { message: "Consumer code not found", errors: { consumerCode: "Not found" } }; consumerId = k.id; }
    const sources = fd.getAll("waterSource").map(String);
    const photoId = await saveUpload(fd.get("photo"), "SurveyRecord", u.id, fd.get("photo__geo"));
    const dup = await db.surveyRecord.findFirst({ where: { campaignId: c.id, phone: d.phone, address: { equals: d.address, mode: "insensitive" }, supersededById: null } });
    const override = String(fd.get("override") ?? "") === "1";
    const reason = String(fd.get("overrideReason") ?? "").trim();
    const stopA = checkRepeatSurvey({ dup, override, reason, subject: "This phone and address", field: "address" });
    if (stopA) return stopA;
    const r = await db.surveyRecord.create({ data: { campaignId: c.id, schemeId: c.schemeId, type: "AREA", surveyorEmail: u.email, consumerId, meterNo: d.meterNo, consumerName: d.consumerName, phone: d.phone, status: "Active", newOld: d.newOld, area: d.area, address: d.address, photoId, gps: d.gps, isDuplicate: !!dup, duplicateOfId: dup?.id, extra: { surveyDate: d.surveyDate, street: d.street, fatherName: d.fatherName, propertyType: d.propertyType, floors: d.floors, members: d.members, connection: d.connection, waterSources: sources, willing: d.willing, remarks: d.remarks } } });
    await audit(u, { action: "CREATE", entityType: "SurveyRecord", entityId: r.id, summary: `Area survey SRN ${r.srn}` });
    if (dup) {
      await db.surveyRecord.update({ where: { id: dup.id }, data: { supersededById: r.id, overriddenBy: u.email, overrideReason: reason } });
      await audit(u, { action: "UPDATE", entityType: "SurveyRecord", entityId: dup.id, summary: `SRN ${dup.srn} superseded by SRN ${r.srn} — ${reason}` });
    }
    msg = dup ? `SRN ${r.srn} saved — SRN ${dup.srn} overridden` : `Area survey SRN ${r.srn} saved · duplicate check on phone + address passed`;
  } catch (e) { return { message: errMsg(e) }; }
  revalidatePath("/survey/records");
  redirect(`/survey/area?msg=${encodeURIComponent(msg)}`);
}

const STATUSES = ["ACTIVE", "INACTIVE", "DISCONNECTED", "METER_FAULTY", "HOUSE_CLOSED"];
export async function changeEntityStatus(_s: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requirePerm("survey", "edit");
  const id = String(fd.get("id")); const status = String(fd.get("status")); const reason = String(fd.get("reason") ?? "").trim(); const since = String(fd.get("since") ?? "");
  if (!STATUSES.includes(status)) return { message: "Select a status", errors: { status: "Required" } };
  if (!reason) return { message: "Reason is required", errors: { reason: "Required" } };
  try {
    const before = await db.consumer.findUniqueOrThrow({ where: { id } }); assertScheme(u, before.schemeId);
    if (before.status === status) return { message: "Status is unchanged" };
    await db.$transaction(async (tx) => {
      await tx.consumer.update({ where: { id }, data: { status, statusSince: since ? new Date(since) : new Date(), statusSource: "Admin" } });
      await audit(u, { action: "STATUS", entityType: "Consumer", entityId: id, summary: `${before.code}: ${before.status} → ${status}`, before: { status: before.status }, after: { status }, reason }, tx);
    });
  } catch (e) { return { message: errMsg(e) }; }
  revalidatePath("/survey/entity-status");
  redirect(`/survey/entity-status?msg=${encodeURIComponent("Status updated and logged")}`);
}

const CampSchema = z.object({ name: reqStr(), schemeId: reqStr("Select a scheme"), type: z.enum(["METER", "AREA"]), startAt: reqStr(), endAt: reqStr(), target: z.coerce.number().int().min(1, "Target must be at least 1") });
export async function createCampaign(_s: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requirePerm("survey", "create");
  const p = CampSchema.safeParse(fdObject(fd));
  if (!p.success) return { message: "Please fix the highlighted fields", errors: zodErrors(p.error) };
  const d = p.data; const startAt = new Date(d.startAt + "+05:30"), endAt = new Date(d.endAt + "+05:30");
  if (!(endAt > startAt)) return { message: "Last date must be after start date", errors: { endAt: "Must be after start" } };
  let code = "";
  try {
    assertScheme(u, d.schemeId);
    await db.$transaction(async (tx) => {
      code = await nextNumber(tx, "CAMPAIGN", "CMP", 3);
      const c = await tx.surveyCampaign.create({ data: { code, name: d.name, schemeId: d.schemeId, type: d.type, startAt, endAt, target: d.target, status: "SCHEDULED", surveyors: fd.getAll("surveyors").map(String) } });
      await audit(u, { action: "CREATE", entityType: "SurveyCampaign", entityId: c.id, summary: `${code} ${d.name}` }, tx);
    });
  } catch (e) { return { message: errMsg(e) }; }
  revalidatePath("/survey/campaigns");
  redirect(`/survey/campaigns?msg=${encodeURIComponent(`Campaign ${code} created — start it when the window opens`)}`);
}

export async function setCampaignStatus(id: string, status: "RUNNING" | "COMPLETED") {
  const u = await requirePerm("survey", "approve");
  const c = await db.surveyCampaign.findUniqueOrThrow({ where: { id } }); assertScheme(u, c.schemeId);
  if (status === "RUNNING" && new Date() > c.endAt) redirect(`/survey/campaigns?err=${encodeURIComponent("End time has passed — extend the campaign first")}`);
  await db.surveyCampaign.update({ where: { id }, data: { status } });
  await audit(u, { action: "STATUS", entityType: "SurveyCampaign", entityId: id, summary: `${c.code}: ${c.status} → ${status}` });
  revalidatePath("/survey/campaigns");
  redirect(`/survey/campaigns?msg=${encodeURIComponent(`${c.code} ${status === "RUNNING" ? "started" : "stopped"}`)}`);
}

export async function extendCampaign(id: string, reason?: string) {
  const u = await requirePerm("survey", "approve");
  const days = Number(reason?.match(/\d+/)?.[0] ?? 0);
  if (!days || days > 90) redirect(`/survey/campaigns?err=${encodeURIComponent("Enter the number of days to extend (1–90)")}`);
  const c = await db.surveyCampaign.findUniqueOrThrow({ where: { id } }); assertScheme(u, c.schemeId);
  const base = c.endAt > new Date() ? c.endAt : new Date();
  const endAt = new Date(base.getTime() + days * 86400000);
  await db.surveyCampaign.update({ where: { id }, data: { endAt, status: c.status === "COMPLETED" ? "RUNNING" : c.status } });
  await audit(u, { action: "EXTEND", entityType: "SurveyCampaign", entityId: id, summary: `${c.code} extended ${days} day(s)`, before: { endAt: c.endAt }, after: { endAt } });
  revalidatePath("/survey/campaigns");
  redirect(`/survey/campaigns?msg=${encodeURIComponent(`${c.code} extended by ${days} day(s)`)}`);
}

/** Duplicate review: keep (not a duplicate) or verify a record. */
export async function reviewRecord(id: string, action: "verify" | "notDuplicate") {
  const u = await requirePerm("survey", "approve");
  const r = await db.surveyRecord.findUniqueOrThrow({ where: { id } }); assertScheme(u, r.schemeId);
  await db.surveyRecord.update({ where: { id }, data: action === "verify" ? { verified: true } : { isDuplicate: false, duplicateOfId: null } });
  await audit(u, { action: action === "verify" ? "VERIFY" : "DUPLICATE_CLEARED", entityType: "SurveyRecord", entityId: id, summary: `SRN ${r.srn}` });
  revalidatePath(`/survey/records/${id}`);
  redirect(`/survey/records/${id}?msg=${encodeURIComponent(action === "verify" ? "Record verified" : "Duplicate flag cleared")}`);
}

"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { can, requirePerm } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { assertScheme } from "@/lib/scope";
import { saveUpload } from "@/lib/files";
import { consumerCodeFromMeter, queueSms } from "@/lib/sms";
import { nextNumber } from "@/lib/numbering";
import { errMsg, fdObject, optStr, phone, reqStr, zodErrors, type ActionState } from "@/lib/forms";
import { billReading, cancelBill, collectBill, currentTariff, runBilling, takeReading } from "@/server/billing";

const go = (path: string, msg: string, key: "msg" | "err" = "msg") => redirect(`${path}${path.includes("?") ? "&" : "?"}${key}=${encodeURIComponent(msg)}`);

// ───────── Complaints ─────────
export async function consumerByCode(code: string) {
  const u = await requirePerm("dhandera", "view");
  const c = await db.consumer.findUnique({ where: { code: code.trim() } });
  if (!c || (!u.allSchemes && !u.schemeIds.includes(c.schemeId))) return null;
  const bill = await db.consumerBill.findFirst({ where: { consumerId: c.id, status: { not: "CANCELLED" } }, orderBy: { billDate: "desc" } });
  return { id: c.id, schemeId: c.schemeId, name: c.name, phone: u.viewPersonal ? c.phone ?? "" : "", meterNo: c.meterNo ?? "", address: c.address ?? "", demandNo: bill?.demandNo ?? "" };
}

const CompSchema = z.object({ schemeId: reqStr("Select a scheme"), source: reqStr(), consumerCode: optStr, name: reqStr(), phone, meterNo: optStr, demandNo: optStr, address: reqStr(), type: reqStr(), priority: reqStr(), assignedTo: optStr, description: reqStr() });
export async function registerComplaint(_s: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requirePerm("dhandera", "create");
  const p = CompSchema.safeParse(fdObject(fd));
  if (!p.success) return { message: "Please fix the highlighted fields", errors: zodErrors(p.error) };
  const d = p.data; let no = "";
  try {
    assertScheme(u, d.schemeId);
    // No consumer code typed? The department's code is the last 7 digits of the meter number.
    if (!d.consumerCode && d.meterNo) d.consumerCode = consumerCodeFromMeter(d.meterNo);
    const consumer = d.consumerCode ? await db.consumer.findUnique({ where: { code: d.consumerCode } }) : null;
    const attachmentId = await saveUpload(fd.get("attachment"), "Complaint", u.id);
    const sch = await db.scheme.findUniqueOrThrow({ where: { id: d.schemeId } });
    await db.$transaction(async (tx) => {
      no = await nextNumber(tx, "CMP:" + sch.code, `CMP/${sch.code.split("-")[0]}`);
      const now = new Date().toISOString();
      const hist = [{ at: now, by: u.email, status: "OPEN", note: `Registered (${d.source})` }, ...(d.assignedTo ? [{ at: now, by: u.email, status: "ASSIGNED", note: `Assigned to ${d.assignedTo}` }] : [])];
      const c = await tx.complaint.create({ data: { ...d, complaintNo: no, consumerId: consumer?.id, status: d.assignedTo ? "ASSIGNED" : "OPEN", attachmentId, history: hist, createdById: u.id } });
      await audit(u, { action: "CREATE", entityType: "Complaint", entityId: c.id, summary: `${no} ${d.type}` }, tx);
      await queueSms({ phone: d.phone, body: `Your complaint ${no} (${d.type}) is registered with ${sch.name}. We will update you on this number. - O.P. Gupta Constructions`, purpose: "COMPLAINT_REGISTERED", entityType: "Complaint", entityId: c.id }, tx as never);
    });
  } catch (e) { return { message: errMsg(e) }; }
  revalidatePath("/dhandera/complaints");
  go("/dhandera/complaints", `Complaint ${no} registered · SMS queued to the complainant`);
}

const NEXT: Record<string, string> = { OPEN: "ASSIGNED", ASSIGNED: "IN_PROGRESS", IN_PROGRESS: "RESOLVED", ESCALATED: "IN_PROGRESS", RESOLVED: "CLOSED" };
export async function complaintStep(_s: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requirePerm("dhandera", "edit");
  const id = String(fd.get("id")); const op = String(fd.get("op")); const note = String(fd.get("note") ?? "").trim(); const assignee = String(fd.get("assignedTo") ?? "").trim();
  const c = await db.complaint.findUniqueOrThrow({ where: { id } }); assertScheme(u, c.schemeId);
  const to = op === "ESCALATE" ? "ESCALATED" : op === "REOPEN" ? "OPEN" : NEXT[c.status];
  if (!to) return { message: "No further step for this complaint" };
  if (to === "ASSIGNED" && !assignee) return { message: "Select whom to assign", errors: { assignedTo: "Required" } };
  if (to !== "ASSIGNED" && !note) return { message: "Remarks are required", errors: { note: "Required" } };
  if (to === "CLOSED" && !can(u, "dhandera", "approve")) return { message: "Only an approver can close a complaint" };
  const hist = [...((c.history as Record<string, string>[] | null) ?? []), { at: new Date().toISOString(), by: u.email, status: to, note: to === "ASSIGNED" ? `Assigned to ${assignee}${note ? " — " + note : ""}` : note }];
  await db.$transaction(async (tx) => {
    await tx.complaint.update({ where: { id }, data: { status: to, history: hist, ...(to === "ASSIGNED" ? { assignedTo: assignee } : {}), ...(to === "RESOLVED" ? { resolvedAt: new Date() } : {}) } });
    await audit(u, { action: "STATUS", entityType: "Complaint", entityId: id, summary: `${c.complaintNo}: ${c.status} → ${to}`, reason: note || undefined }, tx);
  });
  revalidatePath(`/dhandera/complaints/${id}`);
  go(`/dhandera/complaints/${id}`, `${c.complaintNo} → ${to.replace("_", " ").toLowerCase()}`);
}

// ───────── Live reading & instant bill ─────────
const ReadSchema = z.object({ consumerId: reqStr(), value: z.preprocess((v) => (v === "" || v == null ? null : Number(v)), z.number().min(0, "Cannot be negative").nullable()), exceptionCode: optStr, gps: optStr, idem: reqStr() });
export async function liveReading(_s: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requirePerm("billing", "create");
  const p = ReadSchema.safeParse(fdObject(fd));
  if (!p.success) return { message: "Please fix the highlighted fields", errors: zodErrors(p.error) };
  const d = p.data; let dest = "";
  try {
    const c = await db.consumer.findUniqueOrThrow({ where: { id: d.consumerId } }); assertScheme(u, c.schemeId);
    const t = await currentTariff(db);
    const isException = (d.exceptionCode && d.exceptionCode !== "None") || d.value == null;
    const already = await db.meterReading.findUnique({ where: { idempotencyKey: d.idem } });
    const photo = fd.get("photo");
    const hasPhoto = photo && typeof photo !== "string" && photo.size > 0;
    if (!already && t.photoRequired && !isException && !hasPhoto) return { message: "Meter photo is required before generating the bill", errors: { photo: "Take meter photo" } };
    const photoId = already ? already.photoId : await saveUpload(photo, "MeterReading", u.id, fd.get("photo__geo"));
    const res = await db.$transaction(async (tx) => {
      const r = await takeReading(tx, { consumerId: c.id, value: d.value, exceptionCode: d.exceptionCode, photoId, gps: d.gps, by: u.email, idempotencyKey: d.idem });
      if (r.status === "EXCEPTION") { await audit(u, { action: "READING_EXCEPTION", entityType: "MeterReading", entityId: r.id, summary: `${c.code}: ${r.exceptionCode}` }, tx); return { r, bill: null }; }
      if (!t.instantBilling) return { r, bill: null };
      const bill = await billReading(tx, r.id, "INSTANT", u.email);
      await audit(u, { action: "BILL", entityType: "ConsumerBill", entityId: bill.id, summary: `${bill.billNo} ${c.code} ${bill.units} units` }, tx);
      return { r, bill };
    });
    dest = res.bill ? `/dhandera/bills/${res.bill.id}?new=1` : res.r.status === "EXCEPTION" ? `/dhandera/reading?msg=${encodeURIComponent(`Exception saved for supervisor review (${res.r.exceptionCode}) — no bill generated`)}` : `/dhandera/reading?msg=${encodeURIComponent("Reading saved — it will be billed in the scheduled run")}`;
  } catch (e) { return { message: errMsg(e) }; }
  revalidatePath("/dhandera/bills");
  redirect(dest);
}

// ───────── Bills & collections ─────────
export async function handOver(id: string) {
  const u = await requirePerm("billing", "edit");
  const b = await db.consumerBill.findUniqueOrThrow({ where: { id } }); assertScheme(u, b.schemeId);
  if (b.status !== "GENERATED") go("/dhandera/bills", "Only generated bills can be handed over", "err");
  await db.consumerBill.update({ where: { id }, data: { status: "HANDED_OVER", handedOverAt: new Date() } });
  await audit(u, { action: "HANDED_OVER", entityType: "ConsumerBill", entityId: id, summary: b.billNo });
  revalidatePath("/dhandera/bills");
  go("/dhandera/bills", `${b.billNo} handed over`);
}

export async function cancelBillAction(id: string, reason?: string) {
  const u = await requirePerm("billing", "delete");
  if (!reason) go("/dhandera/bills", "Reason is required", "err");
  const b = await db.consumerBill.findUniqueOrThrow({ where: { id } }); assertScheme(u, b.schemeId);
  try { await db.$transaction(async (tx) => { await cancelBill(tx, id, reason!, u.id); await audit(u, { action: "CANCEL", entityType: "ConsumerBill", entityId: id, summary: b.billNo, reason }, tx); }); }
  catch (e) { go("/dhandera/bills", errMsg(e), "err"); }
  revalidatePath("/dhandera/bills");
  go("/dhandera/bills", `${b.billNo} cancelled · reversal posted · reading reopened for a corrected bill`);
}

const CollSchema = z.object({ billId: reqStr(), amount: z.coerce.number().positive("Enter amount"), mode: reqStr(), bankAccountId: reqStr("Select account"), head: reqStr(), reference: optStr });
export async function collectAction(_s: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requirePerm("billing", "create");
  const p = CollSchema.safeParse(fdObject(fd));
  if (!p.success) return { message: "Please fix the highlighted fields", errors: zodErrors(p.error) };
  const d = p.data; let pid = "";
  try {
    const b = await db.consumerBill.findUniqueOrThrow({ where: { id: d.billId } }); assertScheme(u, b.schemeId);
    if (d.mode !== "Cash" && !d.reference) return { message: "Reference / UTR / cheque no. is required for non-cash payments", errors: { reference: "Required" } };
    await db.$transaction(async (tx) => { const pay = await collectBill(tx, u.id, d); pid = pay.id; await audit(u, { action: "COLLECT", entityType: "ConsumerBill", entityId: b.id, summary: `${b.billNo} ₹${d.amount} ${d.mode}` }, tx); });
  } catch (e) { return { message: errMsg(e) }; }
  revalidatePath("/dhandera/collect");
  redirect(`/dhandera/receipt/${pid}?new=1`);
}

// ───────── Timeline & tariff ─────────
export async function manualRun() {
  const u = await requirePerm("billing", "approve");
  let msg = "";
  try { const r = await db.$transaction((tx) => runBilling(tx, "MANUAL", u.email), { timeout: 120000 }); await audit(u, { action: "BILL_RUN", entityType: "BillingRun", entityId: r.id, summary: `${r.runNo}: ${r.bills} bills` }); msg = `${r.runNo}: ${r.bills} bill(s) generated from ${r.readings} valid reading(s)`; }
  catch (e) { go("/dhandera/timeline", errMsg(e), "err"); }
  revalidatePath("/dhandera/timeline");
  go("/dhandera/timeline", msg);
}

const time = z.string().regex(/^\d{2}:\d{2}$/, "HH:MM");
const money = z.coerce.number().min(0, "Cannot be negative");
const TariffSchema = z.object({ effectiveFrom: reqStr(), fixedCharge: money, minCharge: money, meterRent: money, latePct: money, dueDays: z.coerce.number().int().min(1).max(90), readingStart: time, readingEnd: time, generateAt: time, placeholderRate: money, placeholderFixed: money });
export async function saveTariff(_s: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requirePerm("billing", "approve");
  const p = TariffSchema.safeParse(fdObject(fd));
  if (!p.success) return { message: "Please fix the highlighted fields", errors: zodErrors(p.error) };
  const d = p.data;
  const from = fd.getAll("slabFrom").map(String), to = fd.getAll("slabTo").map(String), rate = fd.getAll("slabRate").map(String);
  const slabs = from.map((f, i) => ({ from: Number(f), to: to[i] === "" ? null : Number(to[i]), rate: Number(rate[i] || 0) })).filter((s, i) => from[i] !== "");
  for (const [i, s] of slabs.entries()) {
    if (Number.isNaN(s.from) || s.from < 0 || (s.to != null && (Number.isNaN(s.to) || s.to < s.from)) || Number.isNaN(s.rate) || s.rate < 0) return { message: `Slab ${i + 1} is invalid (from ≤ to, rates ≥ 0)` };
    if (i > 0 && slabs[i - 1].to != null && s.from <= slabs[i - 1].to!) return { message: `Slab ${i + 1} overlaps slab ${i}` };
  }
  const confirmed = fd.get("confirmed") === "on";
  if (confirmed && !slabs.some((s) => s.rate > 0)) return { message: "Enter at least one slab rate before marking the tariff as confirmed" };
  if (d.readingEnd <= d.readingStart) return { message: "Reading window end must be after start", errors: { readingEnd: "After start" } };
  const prev = await db.tariff.findFirst({ orderBy: { version: "desc" } });
  const t = await db.tariff.create({ data: { ...d, effectiveFrom: new Date(d.effectiveFrom), version: (prev?.version ?? 0) + 1, slabs, confirmed, instantBilling: fd.get("instantBilling") === "on", photoRequired: fd.get("photoRequired") === "on" } });
  await audit(u, { action: "TARIFF", entityType: "Tariff", entityId: t.id, summary: `Tariff v${t.version}${confirmed ? " (confirmed)" : " (pending confirmation)"}`, before: prev ?? undefined, after: t });
  revalidatePath("/dhandera/tariff");
  go("/dhandera/tariff", `Saved as tariff v${t.version} · change logged`);
}

/** A consumer by meter number as typed: exact, then ignoring case/spaces, then by consumer code. */
async function consumerByMeter(raw: string) {
  const m = String(raw ?? "").trim();
  if (!m) return null;
  const sel = { id: true, name: true, code: true, phone: true, schemeId: true, meterNo: true } as const;
  return (await db.consumer.findUnique({ where: { meterNo: m }, select: sel }))
    ?? (await db.consumer.findFirst({ where: { meterNo: { equals: m.replace(/\s+/g, ""), mode: "insensitive" } }, select: sel }))
    ?? (await db.consumer.findFirst({ where: { code: { equals: m, mode: "insensitive" } }, select: sel }));
}

const maskPhone = (p: string) => (p.length >= 4 ? `${"•".repeat(Math.max(0, p.length - 4))}${p.slice(-4)}` : p);

/** Who a meter belongs to, for the "text the complaint link" box: name and the registered mobile (masked). */
export async function lookupMeterForSms(meter: string): Promise<{ ok: boolean; message: string; name?: string; code?: string; mobile?: string }> {
  const u = await requirePerm("dhandera", "create");
  const m = String(meter ?? "").trim();
  if (!m) return { ok: false, message: "Enter the meter number." };
  const c = await consumerByMeter(m);
  if (!c) return { ok: false, message: `No consumer with meter number ${m} in Consumer Master.` };
  try { assertScheme(u, c.schemeId); } catch { return { ok: false, message: "This meter belongs to a scheme you do not have access to." }; }
  const num = String(c.phone ?? "").replace(/\D/g, "").slice(-10);
  if (num.length !== 10) return { ok: false, name: c.name, code: c.code, message: `${c.name} has no valid mobile number in Consumer Master — add it there first.` };
  return { ok: true, name: c.name, code: c.code, mobile: maskPhone(num), message: "" };
}

/** Queue an SMS with the self-service complaint link to the mobile registered against a meter.
 *  The number is read from Consumer Master here, never taken from the browser. */
export async function sendComplaintLink(meter: string): Promise<{ ok: boolean; message: string }> {
  const u = await requirePerm("dhandera", "create");
  const m = String(meter ?? "").trim();
  const c = await consumerByMeter(m);
  if (!c) return { ok: false, message: `No consumer with meter number ${m || "—"} in Consumer Master.` };
  try { assertScheme(u, c.schemeId); } catch { return { ok: false, message: "This meter belongs to a scheme you do not have access to." }; }
  const num = String(c.phone ?? "").replace(/\D/g, "").slice(-10);
  if (num.length !== 10) return { ok: false, message: `${c.name} has no valid mobile number in Consumer Master — add it there first.` };
  const base = (await headers()).get("origin") ?? process.env.APP_URL ?? "";
  // ?m= pre-fills the meter number on the public form, so the consumer only describes the problem.
  const meterNo = c.meterNo ?? m;
  await queueSms({ phone: num, body: `Register your water complaint here: ${base}/complaint?m=${encodeURIComponent(meterNo)} - O.P. Gupta Constructions`, purpose: "COMPLAINT_LINK", entityType: "Consumer", entityId: c.id });
  await audit(u, { action: "CREATE", entityType: "SmsMessage", entityId: c.id, summary: `complaint link sent to ${c.name} (meter ${meterNo})` });
  revalidatePath("/utilities/sms");
  return { ok: true, message: `Link queued to ${c.name} on ${maskPhone(num)}. It goes out as soon as the SMS gateway is connected — see Utilities → SMS Outbox.` };
}

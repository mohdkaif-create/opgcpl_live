"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requirePerm } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { saveUpload } from "@/lib/files";
import { postJournal } from "@/lib/posting";
import { moveStock } from "@/lib/stock";
import { D } from "@/lib/money";
import { errMsg, fdObject, optStr, reqStr, zodErrors, type ActionState } from "@/lib/forms";
import { cancelDocument, createDocument, createExpense, createPayment, DOC_META, slugOf, type DocInput } from "@/server/documents";
import { addInvites } from "@/server/rfp";
import { createWorkOrder } from "@/server/work-orders";
import type { DocType } from "@/generated/prisma/client";

const go = (path: string, msg: string, key: "msg" | "err" = "msg"): never => redirect(`${path}${path.includes("?") ? "&" : "?"}${key}=${encodeURIComponent(msg)}`);
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

// ───────── Documents (invoice editor) ─────────
const LineZ = z.object({ itemId: z.string().min(1), qty: z.number().positive("Qty must be more than 0"), rate: z.number().min(0), discountPct: z.number().min(0).max(100).optional(), taxRate: z.number().min(0).max(40), details: z.string().max(1000).nullable().optional() });
const DocZ = z.object({
  type: z.string(), partyId: z.string().min(1, "Select a party"), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), dueDate: z.string().optional(), schemeId: z.string().optional().nullable(), godownId: z.string().min(1, "Select godown"),
  number: z.string().optional(), reference: z.string().optional(), ewayBillNo: z.string().optional(), vehicleNo: z.string().optional(), notes: z.string().optional(), terms: z.string().optional(),
  charges: z.number().min(0).optional(), chargesLabel: z.string().optional(), discount: z.number().min(0).optional(), tds: z.boolean().optional(), tcs: z.boolean().optional(), roundOff: z.boolean().optional(),
  lines: z.array(LineZ).min(1, "Add at least one item"), paid: z.object({ amount: z.number().min(0), mode: z.string(), bankAccountId: z.string() }).nullable().optional(), convertedFromId: z.string().optional(),
});

export async function saveDocument(payload: unknown, opts?: { stay?: boolean }): Promise<{ error: string } | { ok: true; id: string; number: string } | void> {
  const u = await requirePerm("accounts", "create");
  const p = DocZ.safeParse(payload);
  if (!p.success) return { error: p.error.issues[0]?.message ?? "Invalid invoice" };
  const d = p.data as DocInput;
  if (!DOC_META[d.type as DocType]) return { error: "Unknown document type" };
  if (d.paid && d.paid.amount > 0 && !d.paid.bankAccountId) return { error: "Select the account for the amount received / paid" };
  if (d.number && (await db.document.findFirst({ where: { type: d.type, number: d.number } }))) return { error: `Number ${d.number} already exists` };
  let id = "", number = "";
  try {
    const doc = await db.$transaction(async (tx) => { const x = await createDocument(tx, u.id, d); await audit(u, { action: "CREATE", entityType: "Document", entityId: x.id, summary: `${DOC_META[d.type].title} ${x.number} ₹${x.total}` }, tx); return x; }, { timeout: 60000 });
    id = doc.id; number = doc.number;
  } catch (e) { return { error: errMsg(e) }; }
  revalidatePath("/accounts");
  if (opts?.stay) return { ok: true, id, number }; // "Save & New" stays on the blank form
  redirect(`/accounts/docs/view/${id}?msg=${encodeURIComponent("Saved")}`);
}

export async function cancelDocAction(id: string, reason?: string) {
  const u = await requirePerm("accounts", "delete");
  if (!reason) go(`/accounts/docs/view/${id}`, "Reason is required", "err");
  const doc = await db.document.findUniqueOrThrow({ where: { id } });
  if (doc.status === "CANCELLED") go(`/accounts/docs/view/${id}`, "Already cancelled", "err");
  if (D(doc.paidAmount).greaterThan(0)) go(`/accounts/docs/view/${id}`, "This document has payments allocated — reverse the payment first", "err");
  try { await db.$transaction(async (tx) => { await cancelDocument(tx, u.id, id, reason!); await audit(u, { action: "CANCEL", entityType: "Document", entityId: id, summary: doc.number, reason }, tx); }); }
  catch (e) { go(`/accounts/docs/view/${id}`, errMsg(e), "err"); }
  revalidatePath(`/accounts/docs/view/${id}`);
  go(`/accounts/docs/view/${id}`, `${doc.number} cancelled · stock and ledger reversed`);
}

// ───────── Payments & expenses ─────────
const PayZ = z.object({ partyId: reqStr("Select a party"), amount: z.coerce.number().positive("Enter amount"), mode: reqStr(), bankAccountId: reqStr("Select account"), date: reqStr(), reference: optStr, notes: optStr });
export async function savePayment(dir: "IN" | "OUT", _s: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requirePerm("accounts", "create");
  const p = PayZ.safeParse(fdObject(fd));
  if (!p.success) return { message: "Please fix the highlighted fields", errors: zodErrors(p.error) };
  const allocs: { documentId: string; amount: number }[] = [];
  fd.forEach((v, k) => { if (k.startsWith("alloc_") && Number(v) > 0) allocs.push({ documentId: k.slice(6), amount: Number(v) }); });
  if (allocs.reduce((t, a) => t + a.amount, 0) > p.data.amount + 0.005) return { message: "Allocated amount is more than the payment amount" };
  let num = "";
  try {
    await db.$transaction(async (tx) => {
      for (const a of allocs) { const d = await tx.document.findUniqueOrThrow({ where: { id: a.documentId } }); if (d.partyId !== p.data.partyId) throw new Error("Allocation belongs to another party"); if (a.amount > D(d.total).minus(d.tds).minus(d.paidAmount).toNumber() + 0.005) throw new Error(`Allocation on ${d.number} exceeds its balance`); }
      const pay = await createPayment(tx, u.id, { direction: dir, ...p.data, allocations: allocs.length ? allocs : undefined });
      num = pay.number;
      await audit(u, { action: "CREATE", entityType: "Payment", entityId: pay.id, summary: `${pay.number} ₹${p.data.amount}` }, tx);
    });
  } catch (e) { return { message: errMsg(e) }; }
  revalidatePath(`/accounts/payments/${dir.toLowerCase()}`);
  go(`/accounts/payments/${dir.toLowerCase()}`, `${num} saved · ledger updated`);
}

const ExpZ = z.object({ date: reqStr(), category: reqStr(), partyName: optStr, schemeId: optStr, amount: z.coerce.number().positive("Enter amount"), gstAmount: z.coerce.number().min(0).default(0), mode: reqStr(), bankAccountId: reqStr("Select account"), notes: optStr });
export async function saveExpense(_s: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requirePerm("accounts", "create");
  const p = ExpZ.safeParse(fdObject(fd));
  if (!p.success) return { message: "Please fix the highlighted fields", errors: zodErrors(p.error) };
  if (p.data.gstAmount >= p.data.amount) return { message: "GST must be less than the total amount", errors: { gstAmount: "Too high" } };
  let num = "";
  try {
    const attachmentId = await saveUpload(fd.get("attachment"), "Expense", u.id);
    await db.$transaction(async (tx) => { const e = await createExpense(tx, u.id, { ...p.data, attachmentId }); num = e.number; await audit(u, { action: "CREATE", entityType: "Expense", entityId: e.id, summary: `${e.number} ${e.category} ₹${p.data.amount}` }, tx); });
  } catch (e) { return { message: errMsg(e) }; }
  revalidatePath("/accounts/expenses");
  go("/accounts/expenses", `Expense ${num} saved`);
}

// ───────── Cash & bank ─────────
export async function cashAdjust(_s: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requirePerm("accounts", "create");
  const kind = String(fd.get("kind")); const bankId = String(fd.get("bankAccountId") ?? ""); const amount = Number(fd.get("amount")); const date = String(fd.get("date") || today()); const notes = String(fd.get("notes") ?? "").trim();
  const toId = String(fd.get("toAccountId") ?? "");
  if (!bankId) return { message: "Select account", errors: { bankAccountId: "Required" } };
  if (!(amount > 0)) return { message: "Enter amount", errors: { amount: "Required" } };
  if (!notes) return { message: "Remarks are required", errors: { notes: "Required" } };
  try {
    const from = await db.bankAccount.findUniqueOrThrow({ where: { id: bankId } });
    if (kind === "TRANSFER") {
      if (!toId || toId === bankId) return { message: "Select a different destination account", errors: { toAccountId: "Required" } };
      const to = await db.bankAccount.findUniqueOrThrow({ where: { id: toId } });
      await db.$transaction(async (tx) => { const j = await postJournal(tx, { voucherType: "Contra", date: new Date(date), narration: `Transfer ${from.name} → ${to.name}: ${notes}`, userId: u.id, lines: [{ account: to.ledgerAccountId, debit: amount }, { account: from.ledgerAccountId, credit: amount }] }); await audit(u, { action: "TRANSFER", entityType: "JournalEntry", entityId: j, summary: `₹${amount} ${from.name} → ${to.name}` }, tx); });
    } else {
      const add = kind === "ADD";
      await db.$transaction(async (tx) => { const j = await postJournal(tx, { voucherType: add ? "Add Money" : "Reduce Money", date: new Date(date), narration: `${from.name}: ${notes}`, userId: u.id, lines: add ? [{ account: from.ledgerAccountId, debit: amount }, { account: "3000", credit: amount }] : [{ account: "3000", debit: amount }, { account: from.ledgerAccountId, credit: amount }] }); await audit(u, { action: kind, entityType: "JournalEntry", entityId: j, summary: `₹${amount} ${from.name}`, reason: notes }, tx); });
    }
  } catch (e) { return { message: errMsg(e) }; }
  revalidatePath("/accounts/cash-bank");
  go("/accounts/cash-bank", "Saved · cash & bank book updated");
}

const BankZ = z.object({ name: reqStr(), type: z.enum(["BANK", "CASH", "UPI"]), accountNo: optStr, ifsc: optStr, opening: z.coerce.number().min(0).default(0), date: reqStr() });
export async function addBankAccount(_s: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requirePerm("accounts", "approve");
  const p = BankZ.safeParse(fdObject(fd));
  if (!p.success) return { message: "Please fix the highlighted fields", errors: zodErrors(p.error) };
  const d = p.data;
  try {
    if (await db.bankAccount.findUnique({ where: { name: d.name } })) return { message: "An account with this name exists", errors: { name: "Duplicate" } };
    await db.$transaction(async (tx) => {
      const codes = (await tx.ledgerAccount.findMany({ where: { code: { startsWith: "10" } }, select: { code: true } })).map((c) => Number(c.code));
      const code = String(Math.max(1000, ...codes) + 1);
      const la = await tx.ledgerAccount.create({ data: { code, name: d.name, group: "ASSET", subGroup: d.type === "CASH" ? "Cash-in-hand" : "Bank accounts" } });
      const b = await tx.bankAccount.create({ data: { name: d.name, type: d.type, accountNo: d.accountNo, ifsc: d.ifsc, ledgerAccountId: la.id } });
      if (d.opening > 0) await postJournal(tx, { voucherType: "Opening Balance", date: new Date(d.date), narration: `Opening balance ${d.name}`, userId: u.id, lines: [{ account: la.id, debit: d.opening }, { account: "3000", credit: d.opening }] });
      await audit(u, { action: "CREATE", entityType: "BankAccount", entityId: b.id, summary: `${d.name} (${code})` }, tx);
    });
  } catch (e) { return { message: errMsg(e) }; }
  revalidatePath("/accounts/cash-bank");
  go("/accounts/cash-bank", `${d.name} added`);
}

const ChequeZ = z.object({ number: reqStr(), date: reqStr(), partyName: reqStr(), amount: z.coerce.number().positive(), type: z.enum(["RECEIVED", "ISSUED"]), bank: optStr });
export async function saveCheque(_s: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requirePerm("accounts", "create");
  const p = ChequeZ.safeParse(fdObject(fd));
  if (!p.success) return { message: "Please fix the highlighted fields", errors: zodErrors(p.error) };
  const c = await db.cheque.create({ data: { ...p.data, date: new Date(p.data.date) } });
  await audit(u, { action: "CREATE", entityType: "Cheque", entityId: c.id, summary: `${c.type} ${c.number} ₹${p.data.amount}` });
  revalidatePath("/accounts/cash-bank");
  go("/accounts/cash-bank?tab=cheques", "Cheque recorded");
}
export async function chequeStatus(id: string, status: "DEPOSITED" | "CLEARED" | "BOUNCED" | "CANCELLED") {
  const u = await requirePerm("accounts", "edit");
  const c = await db.cheque.update({ where: { id }, data: { status } });
  await audit(u, { action: "STATUS", entityType: "Cheque", entityId: id, summary: `${c.number} → ${status}` });
  revalidatePath("/accounts/cash-bank");
  go("/accounts/cash-bank?tab=cheques", `Cheque ${c.number} → ${status.toLowerCase()}. Record the matching Payment In/Out when it clears.`);
}

// ───────── Inventory ─────────
export async function stockAdjust(_s: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requirePerm("inventory", "edit");
  const itemId = String(fd.get("itemId")); const godownId = String(fd.get("godownId") ?? ""); const kind = String(fd.get("kind")); const qty = Number(fd.get("qty")); const note = String(fd.get("note") ?? "").trim();
  if (!godownId) return { message: "Select godown", errors: { godownId: "Required" } };
  if (!(qty > 0)) return { message: "Enter quantity", errors: { qty: "Required" } };
  if (!note) return { message: "Reason is required", errors: { note: "Required" } };
  try {
    const it = await db.item.findUniqueOrThrow({ where: { id: itemId } });
    await db.$transaction(async (tx) => { await moveStock(tx, [{ itemId, godownId, qty: kind === "ADD" ? qty : -qty, rate: it.purchasePrice, type: "ADJUSTMENT", note, userId: u.id }]); await audit(u, { action: "STOCK_ADJUST", entityType: "Item", entityId: itemId, summary: `${it.name}: ${kind === "ADD" ? "+" : "−"}${qty}`, reason: note }, tx); });
  } catch (e) { return { message: errMsg(e) }; }
  revalidatePath(`/accounts/items/${itemId}`);
  go(`/accounts/items/${itemId}`, "Stock adjusted");
}

export async function godownTransfer(_s: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requirePerm("inventory", "edit");
  const itemId = String(fd.get("itemId") ?? ""), from = String(fd.get("fromId") ?? ""), to = String(fd.get("toId") ?? ""), qty = Number(fd.get("qty")), note = String(fd.get("note") ?? "");
  if (!itemId || !from || !to) return { message: "Select item, from and to godown" };
  if (from === to) return { message: "From and to godown must differ", errors: { toId: "Different godown" } };
  if (!(qty > 0)) return { message: "Enter quantity", errors: { qty: "Required" } };
  try {
    await db.$transaction(async (tx) => { await moveStock(tx, [{ itemId, godownId: from, qty: -qty, type: "TRANSFER_OUT", note, userId: u.id }, { itemId, godownId: to, qty, type: "TRANSFER_IN", note, userId: u.id }]); await audit(u, { action: "TRANSFER", entityType: "Item", entityId: itemId, summary: `${qty} moved between godowns` }, tx); });
  } catch (e) { return { message: errMsg(e) }; }
  revalidatePath("/accounts/godowns");
  go("/accounts/godowns", "Stock transferred");
}

// ───────── Staff & payroll ─────────
export async function saveAttendance(_s: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requirePerm("staff", "edit");
  const date = String(fd.get("date")); const back = String(fd.get("back") || "/accounts/staff");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { message: "Select date" };
  if (date > today()) return { message: "Attendance cannot be marked for a future date" };
  const rows: { staffId: string; status: string; ot: number }[] = [];
  fd.forEach((v, k) => { if (k.startsWith("st_") && v) rows.push({ staffId: k.slice(3), status: String(v), ot: Number(fd.get("ot_" + k.slice(3)) || 0) }); });
  if (rows.some((r) => !["P", "A", "HD", "L", "H"].includes(r.status))) return { message: "Invalid status" };
  await db.$transaction(rows.map((r) => db.attendance.upsert({ where: { staffId_date: { staffId: r.staffId, date: new Date(date) } }, create: { staffId: r.staffId, date: new Date(date), status: r.status, overtimeHours: r.ot }, update: { status: r.status, overtimeHours: r.ot } })));
  await audit(u, { action: "ATTENDANCE", entityType: "Attendance", summary: `${rows.length} marked for ${date}` });
  revalidatePath(back);
  go(`${back}?date=${date}`, `Attendance saved for ${rows.length} people`);
}

const SalZ = z.object({ staffId: reqStr(), kind: z.enum(["SALARY", "ADVANCE"]), amount: z.coerce.number().positive("Enter amount"), bankAccountId: reqStr("Select account"), mode: reqStr(), month: optStr, recoverAdvance: z.coerce.number().min(0).default(0), date: reqStr() });
export async function payStaff(_s: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requirePerm("staff", "create");
  const p = SalZ.safeParse(fdObject(fd));
  if (!p.success) return { message: "Please fix the highlighted fields", errors: zodErrors(p.error) };
  const d = p.data; const back = String(fd.get("back") || "/accounts/staff");
  try {
    const s = await db.staff.findUniqueOrThrow({ where: { id: d.staffId } });
    if (d.recoverAdvance > Number(s.advance)) return { message: `Advance outstanding is only ₹${s.advance}`, errors: { recoverAdvance: "Too high" } };
    await db.$transaction(async (tx) => {
      const pay = await createPayment(tx, u.id, { direction: "OUT", staffId: s.id, amount: d.amount, mode: d.mode, bankAccountId: d.bankAccountId, date: d.date, paymentHead: d.kind === "SALARY" ? `Salary ${d.month ?? ""}`.trim() : "Salary advance", notes: `${d.kind === "SALARY" ? "Salary" : "Advance"} — ${s.name}${d.recoverAdvance ? ` (advance recovered ₹${d.recoverAdvance})` : ""}`, expenseAccount: "5200" });
      const adv = D(s.advance).plus(d.kind === "ADVANCE" ? d.amount : 0).minus(d.recoverAdvance);
      await tx.staff.update({ where: { id: s.id }, data: { advance: adv } });
      await audit(u, { action: d.kind, entityType: "Staff", entityId: s.id, summary: `${pay.number} ${s.name} ₹${d.amount}` }, tx);
    });
  } catch (e) { return { message: errMsg(e) }; }
  revalidatePath(back);
  go(back, d.kind === "SALARY" ? "Salary paid · posted to Salaries & Wages" : "Advance paid");
}

// ───────── Settings ─────────
export async function saveBusiness(_s: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requirePerm("accounts", "approve");
  const o = fdObject(fd) as Record<string, string>;
  if (!o.name?.trim()) return { message: "Business name is required", errors: { name: "Required" } };
  if (o.gstin && !/^[0-9A-Z]{15}$/.test(o.gstin) && !/to confirm/i.test(o.gstin)) return { message: "GSTIN must be 15 characters", errors: { gstin: "15 characters" } };
  const before = await db.setting.findUnique({ where: { key: "business" } });
  const value = { ...((before?.value as object) ?? {}), ...Object.fromEntries(["name", "address", "gstin", "pan", "state", "phone", "email", "bank", "upi", "terms", "theme"].map((k) => [k, (o[k] ?? "").trim()])) };
  await db.setting.upsert({ where: { key: "business" }, create: { key: "business", value }, update: { value } });
  await audit(u, { action: "SETTINGS", entityType: "Setting", entityId: "business", summary: "Business profile updated", before: before?.value ?? undefined, after: value });
  revalidatePath("/accounts/settings");
  go("/accounts/settings", "Business profile saved");
}


// ───────── RFP: invite parties, withdraw a link, accept a quote ─────────

/** Adds invited parties to an RFP. Each one gets its own token, so a single party's link can be
 *  withdrawn later without disturbing the rest. */
export async function addRfpInvitesAction(fd: FormData) {
  const u = await requirePerm("accounts", "create");
  const documentId = String(fd.get("documentId") ?? "");
  const back = `/accounts/docs/view/${documentId}`;
  const doc = await db.document.findUnique({ where: { id: documentId }, select: { type: true, number: true } });
  if (!doc || doc.type !== "RFP") return go(back, "Only a rate demand can invite parties", "err");

  const names = fd.getAll("name").map(String);
  const mobiles = fd.getAll("mobile").map(String);
  const partyIds = fd.getAll("partyId").map(String);
  const all = names.map((name, i) => ({ name: name.trim(), mobile: (mobiles[i] ?? "").trim(), partyId: partyIds[i] || null }));
  // Several vendors are picked at once: leave out a vendor already invited on this demand, and say
  // which rows were skipped for want of a mobile number instead of dropping them silently.
  const already = new Set((await db.rfpInvite.findMany({ where: { documentId, status: { not: "CANCELLED" }, partyId: { not: null } }, select: { partyId: true } })).map((x) => x.partyId));
  const dup = all.filter((x) => x.partyId && already.has(x.partyId));
  const noMobile = all.filter((x) => x.name && !(x.partyId && already.has(x.partyId)) && x.mobile.replace(/\D/g, "").length < 10);
  const people = all.filter((x) => x.name && !(x.partyId && already.has(x.partyId)) && x.mobile.replace(/\D/g, "").length >= 10);

  const added = people.length ? await addInvites(documentId, people, u.id) : 0;
  const notes = [noMobile.length ? `skipped without a 10-digit mobile: ${noMobile.map((x) => x.name).join(", ")}` : "", dup.length ? `already invited: ${dup.map((x) => x.name).join(", ")}` : ""].filter(Boolean).join(" · ");
  if (!added) return go(back, notes ? `Nobody invited — ${notes}` : "Pick at least one vendor with a mobile number", "err");
  await audit(u, { action: "CREATE", entityType: "RfpInvite", entityId: documentId, summary: `${added} vendor(s) invited on ${doc.number}` });
  revalidatePath(back);
  return go(back, `${added} vendor${added > 1 ? "s" : ""} invited — send each one their WhatsApp link${notes ? ` (${notes})` : ""}`);
}

export async function markRfpSentAction(fd: FormData) {
  const u = await requirePerm("accounts", "create");
  const id = String(fd.get("inviteId") ?? "");
  const inv = await db.rfpInvite.findUnique({ where: { id }, select: { documentId: true, name: true, status: true } });
  if (!inv) return go("/accounts/docs/rfp", "Invite not found", "err");
  if (inv.status === "DRAFT") await db.rfpInvite.update({ where: { id }, data: { status: "SENT", sentAt: new Date() } });
  revalidatePath(`/accounts/docs/view/${inv.documentId}`);
  return go(`/accounts/docs/view/${inv.documentId}`, `Marked sent to ${inv.name}`);
}

/** Withdrawing a link is the only way to shut a party out: the token stops working at once. */
export async function cancelRfpInviteAction(fd: FormData) {
  const u = await requirePerm("accounts", "create");
  const id = String(fd.get("inviteId") ?? "");
  const inv = await db.rfpInvite.findUnique({ where: { id }, select: { documentId: true, name: true } });
  if (!inv) return go("/accounts/docs/rfp", "Invite not found", "err");
  await db.rfpInvite.update({ where: { id }, data: { status: "CANCELLED" } });
  await audit(u, { action: "UPDATE", entityType: "RfpInvite", entityId: id, summary: `Link withdrawn for ${inv.name}` });
  revalidatePath(`/accounts/docs/view/${inv.documentId}`);
  return go(`/accounts/docs/view/${inv.documentId}`, `Link withdrawn for ${inv.name}`);
}

/** Closes an RFP on one party's quote and cuts the purchase order from it. The PO carries that
 *  party's own rates, so what was negotiated is exactly what is ordered. No ledger entry: a
 *  purchase order is a commitment, and money moves only when the purchase bill is booked. */
export async function acceptRfpQuoteAction(fd: FormData) {
  const u = await requirePerm("accounts", "create");
  const documentId = String(fd.get("documentId") ?? "");
  const inviteId = String(fd.get("inviteId") ?? "");
  const back = `/accounts/rfp/${documentId}/compare`;

  const inv = await db.rfpInvite.findUnique({
    where: { id: inviteId },
    include: { responses: { orderBy: { revision: "desc" }, take: 1, include: { lines: true } } },
  });
  if (!inv || inv.documentId !== documentId) return go(back, "Invite not found", "err");
  const latest = inv.responses[0];
  if (!latest) return go(back, "This party has not sent rates yet", "err");

  const rfp = await db.document.findUnique({ where: { id: documentId }, include: { lines: { orderBy: { position: "asc" } } } });
  if (!rfp || rfp.type !== "RFP") return go(back, "Rate demand not found", "err");
  if (rfp.status === "CONVERTED") return go(back, "A purchase order has already been raised for this rate demand", "err");

  // A party typed by hand on the invite has no master record yet; make one rather than stopping,
  // so the PO can be raised in the same breath. It is a supplier either way.
  let partyId = inv.partyId;
  if (!partyId) {
    const made = await db.party.create({ data: { name: inv.name, type: "SUPPLIER", phone: inv.mobile, category: "Material supplier" } });
    partyId = made.id;
  }

  const rate = new Map(latest.lines.map((l) => [l.lineId, Number(l.rate)]));
  const lines = rfp.lines
    .filter((l) => rate.has(l.id))
    .map((l) => ({ itemId: l.itemId, qty: Number(l.qty), rate: rate.get(l.id)!, discountPct: 0, taxRate: Number(l.taxRate), details: l.details }));
  if (!lines.length) return go(back, "Their rates do not match any item on this demand", "err");

  const godown = await db.godown.findFirst({ orderBy: { name: "asc" }, select: { id: true } });
  if (!godown) return go(back, "Create a godown first", "err");

  const po = await db.$transaction(async (tx) => {
    const made = await createDocument(tx, u.id, {
      type: "PURCHASE_ORDER", partyId: partyId!, date: today(), schemeId: rfp.schemeId, godownId: godown.id,
      reference: `${rfp.number} · ${inv.name}`, notes: latest.note ?? undefined, terms: rfp.terms ?? undefined,
      charges: 0, discount: 0, tds: false, tcs: false, roundOff: true, lines, convertedFromId: rfp.id,
    });
    await tx.rfpInvite.update({ where: { id: inviteId }, data: { status: "ACCEPTED" } });
    await tx.rfpInvite.updateMany({ where: { documentId, id: { not: inviteId }, status: { not: "CANCELLED" } }, data: { status: "DECLINED" } });
    await tx.document.update({ where: { id: documentId }, data: { status: "CONVERTED" } });
    return made;
  });
  await audit(u, { action: "APPROVE", entityType: "Document", entityId: documentId, summary: `${rfp.number} accepted from ${inv.name}, PO raised` });
  revalidatePath(back);
  return go(`/accounts/docs/view/${po.id}`, `Purchase order raised at ${inv.name} rates`);
}

/** Issues a work order, normally straight off an accepted purchase order. */
export async function createWorkOrderAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requirePerm("accounts", "create");
  const documentId = String(fd.get("documentId") ?? "") || null;
  let partyId = String(fd.get("partyId") ?? "");
  let schemeId = String(fd.get("schemeId") ?? "") || null;

  if (documentId) {
    const po = await db.document.findUnique({ where: { id: documentId }, select: { type: true, partyId: true, schemeId: true } });
    if (!po || po.type !== "PURCHASE_ORDER") return { message: "Select a purchase order" };
    partyId = po.partyId;
    schemeId = schemeId ?? po.schemeId;
  }
  if (!partyId) return { message: "Select a party or a purchase order" };

  try {
    const wo = await db.$transaction(async (tx) => {
      const made = await createWorkOrder(tx, u.id, {
        documentId, partyId, schemeId,
        date: String(fd.get("date") ?? today()),
        startDate: String(fd.get("startDate") ?? "") || null,
        endDate: String(fd.get("endDate") ?? "") || null,
        scope: String(fd.get("scope") ?? ""), terms: String(fd.get("terms") ?? ""),
      });
      await audit(u, { action: "CREATE", entityType: "WorkOrder", entityId: made.id, summary: `${made.woNo} issued` }, tx);
      return made;
    });
    revalidatePath("/accounts/work-orders");
    redirect(`/accounts/work-orders/${wo.id}?msg=${encodeURIComponent(`Work order ${wo.woNo} issued`)}`);
  } catch (e) {
    if (String((e as { digest?: string })?.digest).startsWith("NEXT_REDIRECT")) throw e;
    return { message: errMsg(e) };
  }
}

export async function setWorkOrderStatusAction(fd: FormData) {
  const u = await requirePerm("accounts", "create");
  const id = String(fd.get("id") ?? "");
  const status = String(fd.get("status") ?? "");
  if (!["ISSUED", "IN_PROGRESS", "COMPLETED", "CANCELLED"].includes(status)) return go(`/accounts/work-orders/${id}`, "Unknown status", "err");
  const wo = await db.workOrder.update({ where: { id }, data: { status } });
  await audit(u, { action: "UPDATE", entityType: "WorkOrder", entityId: id, summary: `${wo.woNo} → ${status}` });
  revalidatePath(`/accounts/work-orders/${id}`);
  return go(`/accounts/work-orders/${id}`, `${wo.woNo} marked ${status.toLowerCase().replace("_", " ")}`);
}

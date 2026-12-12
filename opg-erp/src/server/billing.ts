import type { Tx } from "@/lib/db";
import { D, toNum } from "@/lib/money";
import { consumption, waterBill, type Slab } from "@/lib/calc";
import { nextNumber } from "@/lib/numbering";
import { consumerOutstanding, postJournal, reverseJournal } from "@/lib/posting";
import { createPayment } from "./documents";

export const tariffOrNull = (tx: Tx) => tx.tariff.findFirst({ orderBy: { version: "desc" } });

export async function currentTariff(tx: Tx) {
  const t = await tariffOrNull(tx);
  if (!t) throw new Error("No tariff configured. Set it in Dhandera → Tariff & Billing Settings.");
  return t;
}

export function tariffInput(t: Awaited<ReturnType<typeof currentTariff>>) {
  return { confirmed: t.confirmed, slabs: (t.slabs as Slab[]) ?? [], fixedCharge: toNum(t.fixedCharge), minCharge: toNum(t.minCharge), placeholderRate: toNum(t.placeholderRate), placeholderFixed: toNum(t.placeholderFixed) };
}

/** Records a reading. Idempotent on `idempotencyKey` (double-tap / retry safe). Exceptions are stored but never billed. */
export async function takeReading(tx: Tx, p: { consumerId: string; value: number | null; exceptionCode?: string | null; photoId?: string | null; gps?: string; by: string; idempotencyKey: string }) {
  const existing = await tx.meterReading.findUnique({ where: { idempotencyKey: p.idempotencyKey } });
  if (existing) return existing;
  const c = await tx.consumer.findUniqueOrThrow({ where: { id: p.consumerId } });
  const prev = toNum(c.lastReading);
  let exception = p.exceptionCode && p.exceptionCode !== "None" ? p.exceptionCode : null;
  // House closed / no access: record the visit, but never estimate a reading and never bill it.
  const houseShut = /house\s*clos|no\s*access/i.test(exception ?? "");
  if (houseShut && p.value != null) throw new Error("House closed / no access: leave the reading blank — a tentative reading cannot be recorded.");
  let units: number | null = null;
  if (p.value == null) exception = exception ?? "No reading";
  else { const r = consumption(prev, p.value); units = r.units; exception = exception ?? r.exception; }
  return tx.meterReading.create({
    data: { consumerId: c.id, value: p.value, previousValue: prev, consumption: units, exceptionCode: exception, photoId: p.photoId ?? null, gps: p.gps, takenByEmail: p.by, status: exception ? "EXCEPTION" : "VALID", idempotencyKey: p.idempotencyKey },
  });
}

/** Generates the bill for a valid reading. Returns the existing active bill if one already exists (no duplicates). */
export async function billReading(tx: Tx, readingId: string, mode: "INSTANT" | "SCHEDULED" | "MANUAL", by: string, runId?: string) {
  const existing = await tx.consumerBill.findFirst({ where: { readingId, status: { not: "CANCELLED" } } });
  if (existing) return existing;
  const r = await tx.meterReading.findUniqueOrThrow({ where: { id: readingId } });
  if (r.status !== "VALID" || r.value == null) throw new Error("Only valid readings can be billed");
  if (/house\s*clos|no\s*access/i.test(r.exceptionCode ?? "")) throw new Error("House closed / no access — no bill is raised for this visit");
  const c = await tx.consumer.findUniqueOrThrow({ where: { id: r.consumerId } });
  if (c.status !== "ACTIVE") throw new Error(`Consumer is ${c.status.toLowerCase()} — cannot bill`);
  const t = await currentTariff(tx);
  const units = toNum(r.consumption);
  const wb = waterBill(units, tariffInput(t));
  const arrears = await consumerOutstanding(tx, c.id);
  const sch = await tx.scheme.findUniqueOrThrow({ where: { id: c.schemeId }, select: { code: true } });
  const billNo = await nextNumber(tx, "WBILL:" + sch.code, sch.code.split("-")[0] + "B", 5);
  const demandNo = await nextNumber(tx, "DEMAND", "DMD");
  const due = new Date(Date.now() + t.dueDays * 864e5);
  const bill = await tx.consumerBill.create({
    data: {
      billNo, demandNo, consumerId: c.id, readingId: r.id, schemeId: c.schemeId, prevReading: r.previousValue, currReading: r.value, units, charges: wb.charges,
      arrears: arrears.greaterThan(0) ? arrears : 0, total: D(wb.charges).plus(arrears.greaterThan(0) ? arrears : 0), dueDate: due,
      tariffSnapshot: { version: t.version, ...tariffInput(t), rows: wb.rows }, mode, runId, createdByEmail: by,
    },
  });
  const jid = await postJournal(tx, {
    voucherType: "Water Bill", date: new Date(), narration: `${billNo} — ${c.code} ${c.name} (${units} units)`, sourceType: "ConsumerBill", sourceId: bill.id,
    lines: [{ account: "1150", consumerId: c.id, schemeId: c.schemeId, debit: wb.charges }, { account: "4100", schemeId: c.schemeId, credit: wb.charges }],
  });
  await tx.consumerBill.update({ where: { id: bill.id }, data: { journalEntryId: jid } });
  await tx.meterReading.update({ where: { id: r.id }, data: { status: "BILLED" } });
  await tx.consumer.update({ where: { id: c.id }, data: { lastReading: r.value, lastReadingDate: r.readingAt } });
  return bill;
}

/** Scheduled / manual run: bills every valid, unbilled reading. Safe to run twice. */
export async function runBilling(tx: Tx, type: "SCHEDULED" | "MANUAL", by: string) {
  const runNo = await nextNumber(tx, "BILLRUN", "BR");
  const run = await tx.billingRun.create({ data: { runNo, type, byEmail: by } });
  const valid = await tx.meterReading.findMany({ where: { status: "VALID" } });
  const exceptions = await tx.meterReading.count({ where: { status: "EXCEPTION", createdAt: { gte: new Date(Date.now() - 864e5) } } });
  let bills = 0;
  for (const r of valid) { try { await billReading(tx, r.id, type, by, run.id); bills++; } catch { /* skipped, e.g. inactive consumer */ } }
  return tx.billingRun.update({ where: { id: run.id }, data: { readings: valid.length, bills, exceptions } });
}

export async function cancelBill(tx: Tx, billId: string, reason: string, userId: string) {
  const b = await tx.consumerBill.findUniqueOrThrow({ where: { id: billId } });
  if (b.status === "CANCELLED") throw new Error("Already cancelled");
  if (D(b.paidAmount).greaterThan(0)) throw new Error("Bill has collections; reverse the receipt first");
  if (b.journalEntryId) await reverseJournal(tx, b.journalEntryId, reason, userId);
  await tx.consumerBill.update({ where: { id: b.id }, data: { status: "CANCELLED", cancelReason: reason } });
  if (b.readingId) await tx.meterReading.update({ where: { id: b.readingId }, data: { status: "VALID" } });
}

export async function collectBill(tx: Tx, userId: string, p: { billId: string; amount: number; mode: string; bankAccountId: string; head?: string; reference?: string }) {
  const b = await tx.consumerBill.findUniqueOrThrow({ where: { id: p.billId } });
  if (b.status === "CANCELLED") throw new Error("Bill is cancelled");
  return createPayment(tx, userId, { direction: "IN", consumerId: b.consumerId, amount: p.amount, mode: p.mode, bankAccountId: p.bankAccountId, date: new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }), paymentHead: p.head ?? "Water bill", reference: p.reference, notes: `Against ${b.billNo}`, allocations: [{ consumerBillId: b.id, amount: Math.min(p.amount, D(b.total).minus(b.paidAmount).toNumber()) }] });
}

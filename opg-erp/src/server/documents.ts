import type { Tx, db as Db } from "@/lib/db";
import { D } from "@/lib/money";
import { invoiceTotals } from "@/lib/calc";
import { nextNumber } from "@/lib/numbering";
import { postJournal, purchaseLines, reverseJournal, salesLines } from "@/lib/posting";
import { moveStock } from "@/lib/stock";
import { DocType } from "@/generated/prisma/client";

export const DOC_META: Record<DocType, { title: string; plural: string; prefix: string; partyType: "CUSTOMER" | "SUPPLIER"; stock: -1 | 0 | 1; post: "sale" | "sret" | "pur" | "pret" | null; pays: boolean; convertTo?: DocType }> = {
  SALE: { title: "Sales Invoice", plural: "Sales Invoices", prefix: "INV", partyType: "CUSTOMER", stock: -1, post: "sale", pays: true },
  // An RFP goes OUT with the rate column empty: the invited party fills it in on a public
  // page and submits. It moves no stock and touches no ledger — a request is not a purchase.
  RFP: { title: "RFP / Rate Demand", plural: "RFPs / Rate Demands", prefix: "RFP", partyType: "SUPPLIER", stock: 0, post: null, pays: false, convertTo: "PURCHASE_ORDER" },
  QUOTE: { title: "Quotation / Estimate", plural: "Quotations / Estimates", prefix: "QTN", partyType: "CUSTOMER", stock: 0, post: null, pays: false, convertTo: "SALE" },
  SALE_RETURN: { title: "Credit Note (Sales Return)", plural: "Sales Returns / Credit Notes", prefix: "CN", partyType: "CUSTOMER", stock: 1, post: "sret", pays: true },
  DELIVERY_CHALLAN: { title: "Delivery Challan", plural: "Delivery Challans", prefix: "DC", partyType: "CUSTOMER", stock: -1, post: null, pays: false, convertTo: "SALE" },
  PROFORMA: { title: "Proforma Invoice", plural: "Proforma Invoices", prefix: "PI", partyType: "CUSTOMER", stock: 0, post: null, pays: false, convertTo: "SALE" },
  PURCHASE: { title: "Purchase Invoice", plural: "Purchase Invoices", prefix: "PB", partyType: "SUPPLIER", stock: 1, post: "pur", pays: true },
  PURCHASE_RETURN: { title: "Debit Note (Purchase Return)", plural: "Purchase Returns / Debit Notes", prefix: "DN", partyType: "SUPPLIER", stock: -1, post: "pret", pays: true },
  PURCHASE_ORDER: { title: "Purchase Order", plural: "Purchase Orders", prefix: "PO", partyType: "SUPPLIER", stock: 0, post: null, pays: false, convertTo: "PURCHASE" },
};
export const DOC_SLUG: Record<string, DocType> = { rfp: "RFP", sale: "SALE", quote: "QUOTE", sret: "SALE_RETURN", dc: "DELIVERY_CHALLAN", pf: "PROFORMA", pur: "PURCHASE", pret: "PURCHASE_RETURN", po: "PURCHASE_ORDER" };
export const slugOf = (t: DocType) => Object.entries(DOC_SLUG).find(([, v]) => v === t)![0];

export type DocInput = {
  type: DocType; partyId: string; date: string; dueDate?: string; schemeId?: string | null; godownId: string; number?: string;
  reference?: string; ewayBillNo?: string; vehicleNo?: string; notes?: string; terms?: string; attachmentId?: string | null;
  charges?: number; chargesLabel?: string; discount?: number; tds?: boolean; tcs?: boolean; roundOff?: boolean;
  lines: { itemId: string; qty: number; rate: number; discountPct?: number; taxRate: number; details?: string | null }[];
  paid?: { amount: number; mode: string; bankAccountId: string } | null; convertedFromId?: string;
};

export async function createDocument(tx: Tx, userId: string, i: DocInput) {
  const meta = DOC_META[i.type];
  const party = await tx.party.findUniqueOrThrow({ where: { id: i.partyId } });
  if (party.type !== meta.partyType) throw new Error(`${meta.title} needs a ${meta.partyType.toLowerCase()}`);
  const lines = i.lines.filter((l) => l.itemId && l.qty > 0);
  if (!lines.length) throw new Error("Add at least one item with quantity");
  const items = await tx.item.findMany({ where: { id: { in: lines.map((l) => l.itemId) } } });
  const biz = await tx.setting.findUnique({ where: { key: "business" } });
  const bizState = (biz?.value as { state?: string } | null)?.state ?? "Uttar Pradesh";
  const interState = !!party.state && party.state !== bizState;
  const t = invoiceTotals({ lines, interState, charges: i.charges, discount: i.discount, tdsPct: i.tds ? 2 : 0, tcsPct: i.tcs ? 0.1 : 0, roundOff: i.roundOff !== false });
  const number = i.number?.trim() || (await nextNumber(tx, i.type, meta.prefix));
  const paidAmt = Math.min(i.paid?.amount ?? 0, t.total - t.tds);
  const status = meta.pays ? (paidAmt >= t.total - t.tds - 0.005 ? "PAID" : paidAmt > 0 ? "PARTIALLY_PAID" : "UNPAID") : i.type === "DELIVERY_CHALLAN" ? "DELIVERED" : "OPEN";

  const doc = await tx.document.create({
    data: {
      type: i.type, number, date: new Date(i.date), dueDate: i.dueDate ? new Date(i.dueDate) : null, partyId: party.id, schemeId: i.schemeId || null,
      placeOfSupply: party.state, interState, reference: i.reference, ewayBillNo: i.ewayBillNo, vehicleNo: i.vehicleNo,
      subtotal: t.taxable, taxTotal: t.tax, cgst: t.cgst, sgst: t.sgst, igst: t.igst, charges: t.charges, chargesLabel: i.chargesLabel, discountTotal: t.discount,
      tds: t.tds, tcs: t.tcs, roundOff: t.roundOff, total: t.total, paidAmount: 0, status, notes: i.notes, terms: i.terms, attachmentId: i.attachmentId ?? null,
      godownId: i.godownId, convertedFromId: i.convertedFromId, createdById: userId,
      lines: {
        create: lines.map((l, k) => {
          const it = items.find((x) => x.id === l.itemId)!;
          return { itemId: l.itemId, description: it.name, details: l.details?.trim().slice(0, 1000) || null, position: k, hsn: it.hsn, qty: l.qty, unit: it.unit, rate: l.rate, discountPct: l.discountPct ?? 0, taxRate: l.taxRate, taxable: t.lines[k].taxable, taxAmount: t.lines[k].tax, amount: t.lines[k].amount };
        }),
      },
    },
  });

  if (meta.stock !== 0) {
    await moveStock(tx, lines.filter((l) => items.find((x) => x.id === l.itemId)?.kind === "PRODUCT").map((l) => ({
      itemId: l.itemId, godownId: i.godownId, qty: D(l.qty).times(meta.stock), rate: l.rate, type: i.type, sourceType: "Document", sourceId: doc.id, schemeId: i.schemeId, userId,
    })));
  }
  if (meta.post) {
    const totals = { partyId: party.id, schemeId: i.schemeId, base: t.base, cgst: t.cgst, sgst: t.sgst, igst: t.igst, tds: t.tds, tcs: t.tcs, roundOff: t.roundOff, total: t.total };
    const lines2 = meta.post === "sale" ? salesLines(totals, 1) : meta.post === "sret" ? salesLines(totals, -1) : meta.post === "pur" ? purchaseLines(totals, 1) : purchaseLines(totals, -1);
    const jid = await postJournal(tx, { voucherType: meta.title, date: new Date(i.date), narration: `${meta.title} ${number} — ${party.name}`, sourceType: "Document", sourceId: doc.id, userId, lines: lines2 });
    await tx.document.update({ where: { id: doc.id }, data: { journalEntryId: jid } });
  }
  if (meta.pays && i.paid && paidAmt > 0) {
    const inward = meta.post === "sale" || meta.post === "pret";
    await createPayment(tx, userId, { direction: inward ? "IN" : "OUT", partyId: party.id, amount: paidAmt, mode: i.paid.mode, bankAccountId: i.paid.bankAccountId, date: i.date, allocations: [{ documentId: doc.id, amount: paidAmt }], notes: `Against ${number}` });
  }
  if (i.convertedFromId) {
    const src = await tx.document.findUnique({ where: { id: i.convertedFromId } });
    if (src?.type === "PURCHASE_ORDER" && i.type === "PURCHASE") {
      const b = await poBilling(tx, src.id);
      for (const [itemId, q] of b.billed) {
        const o = b.ordered.get(itemId);
        if (!o) throw new Error(`${items.find((x) => x.id === itemId)?.name ?? "An item"} is not on purchase order ${src.number}`);
        if (q.greaterThan(o)) throw new Error(`${items.find((x) => x.id === itemId)?.name ?? "An item"}: billing ${q} against ${o} ordered on ${src.number} — reduce the quantity to what is left`);
      }
      await tx.document.update({ where: { id: src.id }, data: { status: b.open ? "PARTIALLY_BILLED" : "CONVERTED" } });
    } else await tx.document.update({ where: { id: i.convertedFromId }, data: { status: "CONVERTED" } });
  }
  return doc;
}

/** What a purchase order has been billed for so far. A PO is billed delivery by delivery, so it can carry
 *  several purchase invoices (RA 1, RA 2 …); it closes only when every line is billed in full. */
export async function poBilling(c: Tx | typeof Db, poId: string) {
  const po = await c.document.findUniqueOrThrow({ where: { id: poId }, include: { lines: { orderBy: { position: "asc" } } } });
  const bills = await c.document.findMany({ where: { convertedFromId: poId, type: "PURCHASE", status: { not: "CANCELLED" } }, include: { lines: true }, orderBy: { date: "asc" } });
  const billed = new Map<string, ReturnType<typeof D>>();
  for (const b of bills) for (const l of b.lines) billed.set(l.itemId, (billed.get(l.itemId) ?? D(0)).plus(l.qty));
  const ordered = new Map<string, ReturnType<typeof D>>();
  for (const l of po.lines) ordered.set(l.itemId, (ordered.get(l.itemId) ?? D(0)).plus(l.qty));
  const lines = po.lines.map((l) => ({ itemId: l.itemId, description: l.description, unit: l.unit, ordered: D(l.qty), billed: billed.get(l.itemId) ?? D(0), balance: ((x) => (x.isNegative() ? D(0) : x))((ordered.get(l.itemId) ?? D(0)).minus(billed.get(l.itemId) ?? D(0))) }));
  return { po, bills, lines, ordered, billed, open: lines.some((l) => l.balance.greaterThan(0)) };
}

export async function cancelDocument(tx: Tx, userId: string, id: string, reason: string) {
  const doc = await tx.document.findUniqueOrThrow({ where: { id }, include: { lines: { orderBy: { position: "asc" } } } });
  if (doc.status === "CANCELLED") throw new Error("Already cancelled");
  if (D(doc.paidAmount).greaterThan(0)) throw new Error("This document has payments allocated. Cancel or re-allocate the payments first.");
  if (doc.journalEntryId) await reverseJournal(tx, doc.journalEntryId, reason, userId);
  const moves = await tx.stockMovement.findMany({ where: { sourceType: "Document", sourceId: id } });
  await moveStock(tx, moves.map((m) => ({ itemId: m.itemId, godownId: m.godownId, qty: D(m.qty).neg(), rate: m.rate, type: "CANCEL_" + m.type, sourceType: "Document", sourceId: id, userId })), true);
  await tx.document.update({ where: { id }, data: { status: "CANCELLED", notes: [doc.notes, `Cancelled: ${reason}`].filter(Boolean).join("\n") } });
  if (doc.type === "PURCHASE" && doc.convertedFromId) {
    const b = await poBilling(tx, doc.convertedFromId);
    if (b.po.type === "PURCHASE_ORDER" && b.po.status !== "CANCELLED") await tx.document.update({ where: { id: b.po.id }, data: { status: b.bills.length === 0 ? "OPEN" : b.open ? "PARTIALLY_BILLED" : "CONVERTED" } });
  }
}

export type PaymentInput = {
  direction: "IN" | "OUT"; partyId?: string | null; consumerId?: string | null; staffId?: string | null; amount: number; mode: string; bankAccountId: string; date: string;
  reference?: string; paymentHead?: string; notes?: string; allocations?: { documentId?: string; consumerBillId?: string; amount: number }[]; expenseAccount?: string;
};

/** Payment In / Out. Without explicit allocations, unpaid invoices are settled oldest first; any remainder stays as advance. */
export async function createPayment(tx: Tx, userId: string, p: PaymentInput) {
  if (!(p.amount > 0)) throw new Error("Amount must be more than zero");
  const bank = await tx.bankAccount.findUniqueOrThrow({ where: { id: p.bankAccountId } });
  const number = await nextNumber(tx, p.direction === "IN" ? "PAYIN" : "PAYOUT", p.direction === "IN" ? "RCPT" : "PMT");
  let allocs = p.allocations;
  if (!allocs && p.partyId) {
    const types: DocType[] = p.direction === "IN" ? ["SALE", "PURCHASE_RETURN"] : ["PURCHASE", "SALE_RETURN"];
    const open = await tx.document.findMany({ where: { partyId: p.partyId, type: { in: types }, status: { in: ["UNPAID", "PARTIALLY_PAID"] } }, orderBy: { date: "asc" } });
    let left = p.amount; allocs = [];
    for (const d of open) { if (left <= 0) break; const due = D(d.total).minus(d.tds).minus(d.paidAmount).toNumber(); const a = Math.min(left, due); if (a > 0) { allocs.push({ documentId: d.id, amount: a }); left -= a; } }
  }
  const pay = await tx.payment.create({
    data: {
      number, direction: p.direction, date: new Date(p.date), partyId: p.partyId ?? null, consumerId: p.consumerId ?? null, staffId: p.staffId ?? null, amount: p.amount, mode: p.mode,
      bankAccountId: bank.id, reference: p.reference, paymentHead: p.paymentHead, notes: p.notes, createdById: userId,
      allocations: { create: (allocs ?? []).map((a) => ({ documentId: a.documentId ?? null, consumerBillId: a.consumerBillId ?? null, amount: a.amount })) },
    },
  });
  for (const a of allocs ?? []) {
    if (a.documentId) {
      const d = await tx.document.findUniqueOrThrow({ where: { id: a.documentId } });
      const paid = D(d.paidAmount).plus(a.amount);
      const due = D(d.total).minus(d.tds);
      await tx.document.update({ where: { id: d.id }, data: { paidAmount: paid, status: paid.greaterThanOrEqualTo(due.minus(0.005)) ? "PAID" : "PARTIALLY_PAID" } });
    }
    if (a.consumerBillId) {
      const b = await tx.consumerBill.findUniqueOrThrow({ where: { id: a.consumerBillId } });
      const paid = D(b.paidAmount).plus(a.amount);
      await tx.consumerBill.update({ where: { id: b.id }, data: { paidAmount: paid, status: paid.greaterThanOrEqualTo(D(b.total).minus(0.005)) ? "PAID" : "PARTIALLY_PAID" } });
    }
  }
  const counter = p.consumerId ? { account: "1150", consumerId: p.consumerId } : p.staffId ? { account: p.expenseAccount ?? "5200" } : { account: p.direction === "IN" ? "1100" : "2100", partyId: p.partyId };
  const partyLedger = p.partyId && p.direction === "OUT" ? { account: "2100", partyId: p.partyId } : counter;
  const jid = await postJournal(tx, {
    voucherType: p.direction === "IN" ? "Payment In" : "Payment Out", date: new Date(p.date), narration: `${number} ${p.notes ?? ""}`.trim(), sourceType: "Payment", sourceId: pay.id, userId,
    lines: p.direction === "IN"
      ? [{ account: bank.ledgerAccountId, debit: p.amount }, { ...counter, credit: p.amount }]
      : [{ ...partyLedger, debit: p.amount }, { account: bank.ledgerAccountId, credit: p.amount }],
  });
  await tx.payment.update({ where: { id: pay.id }, data: { journalEntryId: jid } });
  return pay;
}

export async function createExpense(tx: Tx, userId: string, e: { date: string; category: string; partyName?: string; schemeId?: string | null; amount: number; gstAmount?: number; mode: string; bankAccountId: string; notes?: string; attachmentId?: string | null }) {
  if (!(e.amount > 0)) throw new Error("Amount must be more than zero");
  const bank = await tx.bankAccount.findUniqueOrThrow({ where: { id: e.bankAccountId } });
  const number = await nextNumber(tx, "EXP", "EXP");
  const gst = e.gstAmount ?? 0;
  const ex = await tx.expense.create({ data: { number, date: new Date(e.date), category: e.category, partyName: e.partyName, schemeId: e.schemeId || null, amount: e.amount, gstAmount: gst, mode: e.mode, bankAccountId: bank.id, notes: e.notes, attachmentId: e.attachmentId ?? null, createdById: userId } });
  const half = Math.round((gst / 2) * 100) / 100;
  const jid = await postJournal(tx, {
    voucherType: "Expense", date: new Date(e.date), narration: `${number} ${e.category} ${e.notes ?? ""}`.trim(), sourceType: "Expense", sourceId: ex.id, userId,
    lines: [{ account: "6000", schemeId: e.schemeId, debit: e.amount - gst }, { account: "1300", debit: half }, { account: "1301", debit: gst - half }, { account: bank.ledgerAccountId, credit: e.amount }],
  });
  await tx.expense.update({ where: { id: ex.id }, data: { journalEntryId: jid } });
  return ex;
}

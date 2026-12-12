import "server-only";
import { db } from "@/lib/db";
import { D, round2 } from "@/lib/money";
import { nextNumber } from "@/lib/numbering";
import { postJournal } from "@/lib/posting";
import { ACC } from "@/lib/accounts-chart";
import type { Prisma } from "@/generated/prisma/client";

type Tx = Prisma.TransactionClient | typeof db;

/** Short code used in the invoice series, e.g. Uttar Pradesh → UP. */
export const stateCode = (s: string) =>
  ({ "Uttar Pradesh": "UP", Punjab: "PB", Uttarakhand: "UK", Delhi: "DL", Haryana: "HR", Rajasthan: "RJ", "Madhya Pradesh": "MP", Bihar: "BR" })[s]
  ?? s.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();

export type BillInput = {
  state: string; billCategory?: string; partyId: string; schemeId?: string; siteName?: string; workOrderNo?: string;
  partyInvoiceNo?: string; billDate: string; workDone: number; gstRate: number; interState: boolean;
  freightOther?: number; discount?: number; tcs?: number; remarks?: string;
};

/** Taxable value, GST split and the gross bill — the same arithmetic the client's own register uses. */
export function billTotals(i: Pick<BillInput, "workDone" | "gstRate" | "interState" | "freightOther" | "discount" | "tcs">) {
  const taxable = round2(D(i.workDone).add(i.freightOther ?? 0).sub(i.discount ?? 0));
  const tax = round2(taxable.mul(i.gstRate).div(100));
  const cgst = i.interState ? D(0) : round2(tax.div(2));
  const sgst = i.interState ? D(0) : round2(tax.sub(cgst));
  const igst = i.interState ? tax : D(0);
  const billAmount = round2(taxable.add(tax).add(i.tcs ?? 0));
  return { taxable, cgst, sgst, igst, billAmount };
}

/** Deduction amounts the department is expected to withhold, from the rules for that state. */
export async function suggestedDeductions(tx: Tx, state: string, workDone: number, billAmount: number) {
  const rules = await tx.deductionRule.findMany({ where: { active: true, OR: [{ state }, { state: null }] } });
  const byHead = new Map<string, (typeof rules)[number]>();
  for (const r of rules) if (!byHead.has(r.head) || r.state) byHead.set(r.head, r); // a state rule beats the general one
  return [...byHead.values()]
    .map((r) => ({ head: r.head, percent: Number(r.percent), base: r.base,
      amount: round2(D(r.base === "WORK" ? workDone : billAmount).mul(r.percent).div(100)) }))
    .filter((d) => !d.amount.isZero())
    .sort((a, b) => a.head.localeCompare(b.head));
}

/** Creates the bill and posts it: debtors debited, work income and GST credited. */
export async function createDeptBill(i: BillInput, deductions: { head: string; amount: number }[], userId?: string) {
  const t = billTotals(i);
  const lines = deductions.filter((d) => d.amount > 0).map((d) => ({ head: d.head, amount: round2(d.amount) }));
  const totalDeduction = lines.reduce((s, l) => s.add(l.amount), D(0));
  if (totalDeduction.gt(t.billAmount)) throw new Error("Deductions are more than the bill amount");

  return db.$transaction(async (tx) => {
    const invoiceNo = await nextNumber(tx, `DEPTBILL:${stateCode(i.state)}`, `OPG/${stateCode(i.state)}`);
    const bill = await tx.deptBill.create({
      data: {
        invoiceNo, state: i.state, billCategory: i.billCategory || null, partyId: i.partyId, schemeId: i.schemeId || null,
        siteName: i.siteName || null, workOrderNo: i.workOrderNo || null, partyInvoiceNo: i.partyInvoiceNo || null,
        billDate: new Date(i.billDate), workDone: i.workDone, gstRate: i.gstRate, interState: i.interState,
        cgst: t.cgst, sgst: t.sgst, igst: t.igst, freightOther: i.freightOther ?? 0, discount: i.discount ?? 0,
        tcs: i.tcs ?? 0, billAmount: t.billAmount, totalDeduction, remarks: i.remarks || null, createdById: userId,
        deductions: { create: lines },
      },
    });
    const je = await postJournal(tx, {
      voucherType: "DEPT_BILL", date: new Date(i.billDate), narration: `Bill ${invoiceNo}`, sourceType: "DeptBill", sourceId: bill.id, userId,
      lines: [
        { account: ACC.DEBTORS, debit: t.billAmount, partyId: i.partyId, schemeId: i.schemeId },
        { account: ACC.SALES, credit: t.taxable, schemeId: i.schemeId },
        { account: ACC.OUTPUT_CGST, credit: t.cgst }, { account: ACC.OUTPUT_SGST, credit: t.sgst }, { account: ACC.OUTPUT_IGST, credit: t.igst },
        { account: ACC.TCS_PAYABLE, credit: i.tcs ?? 0 },
      ],
    });
    await tx.deptBill.update({ where: { id: bill.id }, data: { journalEntryId: je } });
    return bill;
  });
}

/** Where each withheld head sits in the books: an asset we expect back, or a cost we have borne. */
const headAccount = (head: string) => {
  const h = head.toLowerCase();
  if (h.includes("tds")) return ACC.TDS_RECV;
  if (h.includes("security")) return ACC.SD_WITH_DEPT;
  if (h.includes("cess") || h.includes("royalty") || h.includes("penalty")) return ACC.STATUTORY_LEVIES;
  if (h.includes("advance")) return ACC.DEBTORS;
  return ACC.WITHHELD_BY_DEPT;
};

/** Records money actually credited to the bank and books every deduction against the bill. */
export async function receiveDeptBill(billId: string, amount: number, bankAccountId: string, date: string, userId?: string) {
  return db.$transaction(async (tx) => {
    const bill = await tx.deptBill.findUnique({ where: { id: billId }, include: { deductions: true } });
    if (!bill) throw new Error("Bill not found");
    if (bill.status === "CANCELLED") throw new Error("This bill is cancelled");
    const bank = await tx.bankAccount.findUnique({ where: { id: bankAccountId } });
    if (!bank) throw new Error("Pick the account the money came into");
    const bankLedger = await tx.ledgerAccount.findUnique({ where: { id: bank.ledgerAccountId } });
    if (!bankLedger) throw new Error("That account has no ledger head");
    const already = D(bill.receivedAmount);
    const recv = round2(amount);
    if (recv.add(already).gt(D(bill.billAmount))) throw new Error("Received amount is more than the bill");

    const first = already.isZero();
    const ded = first ? bill.deductions : [];
    const je = await postJournal(tx, {
      voucherType: "DEPT_RECEIPT", date: new Date(date), narration: `Received against ${bill.invoiceNo}`, sourceType: "DeptBill", sourceId: bill.id, userId,
      lines: [
        { account: bankLedger.code, debit: recv },
        ...ded.map((d) => ({ account: headAccount(d.head), debit: d.amount, partyId: bill.partyId })),
        { account: ACC.DEBTORS, credit: recv.add(ded.reduce((s, d) => s.add(d.amount), D(0))), partyId: bill.partyId },
      ],
    });
    const total = already.add(recv);
    const settled = total.add(bill.totalDeduction).gte(D(bill.billAmount));
    await tx.deptBill.update({ where: { id: billId }, data: {
      receivedAmount: total, paymentDate: new Date(date),
      status: settled ? "RECEIVED" : "PART_RECEIVED",
    } });
    return je;
  });
}

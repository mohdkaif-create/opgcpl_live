import type { Tx } from "./db";
import { D, round2 , type DecVal} from "./money";
import { ACC } from "./accounts-chart";
import { nextNumber } from "./numbering";
import type { Prisma } from "@/generated/prisma/client";

export type PostLine = { account: string; partyId?: string | null; consumerId?: string | null; schemeId?: string | null; debit?: DecVal; credit?: DecVal };
export type PostInput = { voucherType: string; date: Date; narration?: string; sourceType?: string; sourceId?: string; userId?: string; lines: PostLine[] };

export class UnbalancedError extends Error {}

/** Validates and writes a balanced journal entry. `account` is a chart code (e.g. "1100") or a LedgerAccount id. */
export async function postJournal(tx: Tx, p: PostInput): Promise<string> {
  const lines = p.lines
    .map((l) => ({ ...l, debit: round2(l.debit ?? 0), credit: round2(l.credit ?? 0) }))
    .filter((l) => !l.debit.isZero() || !l.credit.isZero());
  for (const l of lines) {
    if (l.debit.isNegative() || l.credit.isNegative()) {
      // negative amounts flip side so entries stay valid
      const d = l.debit, c = l.credit;
      l.debit = c.isNegative() ? c.abs() : d.isNegative() ? D(0) : d;
      l.credit = d.isNegative() ? d.abs() : c.isNegative() ? D(0) : c;
    }
  }
  const dr = lines.reduce((s, l) => s.plus(l.debit), D(0));
  const cr = lines.reduce((s, l) => s.plus(l.credit), D(0));
  if (!dr.equals(cr)) throw new UnbalancedError(`Unbalanced entry: debit ${dr} ≠ credit ${cr}`);
  if (dr.isZero()) throw new UnbalancedError("Entry has no amount");

  const codes = [...new Set(lines.map((l) => l.account))];
  const accounts = await tx.ledgerAccount.findMany({ where: { OR: [{ code: { in: codes } }, { id: { in: codes } }] } });
  const idOf = (k: string) => {
    const a = accounts.find((x) => x.code === k || x.id === k);
    if (!a) throw new Error(`Ledger account ${k} not found`);
    return a.id;
  };
  const voucherNo = await nextNumber(tx, "JV", "JV", 5);
  const entry = await tx.journalEntry.create({
    data: {
      voucherNo, voucherType: p.voucherType, date: p.date, narration: p.narration, sourceType: p.sourceType, sourceId: p.sourceId, createdById: p.userId,
      lines: { create: lines.map((l) => ({ accountId: idOf(l.account), partyId: l.partyId ?? null, consumerId: l.consumerId ?? null, schemeId: l.schemeId ?? null, debit: l.debit, credit: l.credit })) },
    },
  });
  return entry.id;
}

/** Corrections never edit posted lines: a mirror entry is posted and the original marked REVERSED. */
export async function reverseJournal(tx: Tx, entryId: string, reason: string, userId?: string): Promise<string | null> {
  const e = await tx.journalEntry.findUnique({ where: { id: entryId }, include: { lines: true } });
  if (!e || e.status === "REVERSED") return null;
  const voucherNo = await nextNumber(tx, "JV", "JV", 5);
  const rev = await tx.journalEntry.create({
    data: {
      voucherNo, voucherType: "Reversal", date: new Date(), narration: `Reversal of ${e.voucherNo}: ${reason}`, sourceType: e.sourceType, sourceId: e.sourceId,
      reversalOfId: e.id, createdById: userId,
      lines: { create: e.lines.map((l) => ({ accountId: l.accountId, partyId: l.partyId, consumerId: l.consumerId, schemeId: l.schemeId, debit: l.credit, credit: l.debit })) },
    },
  });
  await tx.journalEntry.update({ where: { id: e.id }, data: { status: "REVERSED" } });
  return rev.id;
}

type DocTotals = { partyId: string; schemeId?: string | null; base: DecVal; cgst: DecVal; sgst: DecVal; igst: DecVal; tds: DecVal; tcs: DecVal; roundOff: DecVal; total: DecVal };

/** Journal lines for a sales invoice (sign=1) or a credit note / sales return (sign=-1). */
export function salesLines(t: DocTotals, sign: 1 | -1): PostLine[] {
  const s = (v: DecVal) => D(v).times(sign);
  const side = (v: Prisma.Decimal, isDebit: boolean): Pick<PostLine, "debit" | "credit"> =>
    (isDebit ? v.isNegative() === false : v.isNegative()) ? { debit: v.abs() } : { credit: v.abs() };
  const ro = D(t.roundOff);
  return [
    { account: ACC.DEBTORS, partyId: t.partyId, schemeId: t.schemeId, ...side(s(D(t.total).minus(t.tds)), true) },
    { account: ACC.TDS_RECV, ...side(s(t.tds), true) },
    { account: ACC.SALES, schemeId: t.schemeId, ...side(s(t.base), false) },
    { account: ACC.OUTPUT_CGST, ...side(s(t.cgst), false) },
    { account: ACC.OUTPUT_SGST, ...side(s(t.sgst), false) },
    { account: ACC.OUTPUT_IGST, ...side(s(t.igst), false) },
    { account: ACC.TCS_PAYABLE, ...side(s(t.tcs), false) },
    { account: ACC.ROUND_OFF, ...side(s(ro), false) },
  ];
}

/** Journal lines for a purchase invoice (sign=1) or a debit note / purchase return (sign=-1). */
export function purchaseLines(t: DocTotals, sign: 1 | -1): PostLine[] {
  const s = (v: DecVal) => D(v).times(sign);
  const side = (v: Prisma.Decimal, isDebit: boolean): Pick<PostLine, "debit" | "credit"> =>
    (isDebit ? !v.isNegative() : v.isNegative()) ? { debit: v.abs() } : { credit: v.abs() };
  return [
    { account: ACC.PURCHASES, schemeId: t.schemeId, ...side(s(D(t.base).plus(t.tcs)), true) },
    { account: ACC.INPUT_CGST, ...side(s(t.cgst), true) },
    { account: ACC.INPUT_SGST, ...side(s(t.sgst), true) },
    { account: ACC.INPUT_IGST, ...side(s(t.igst), true) },
    { account: ACC.ROUND_OFF, ...side(s(t.roundOff), true) },
    { account: ACC.CREDITORS, partyId: t.partyId, schemeId: t.schemeId, ...side(s(D(t.total).minus(t.tds)), false) },
    { account: ACC.TDS_PAYABLE, ...side(s(t.tds), false) },
  ];
}

/** Party balance: opening + Σ(debit − credit) on debtor/creditor lines. Positive = to collect. */
export async function partyBalances(tx: Tx, partyIds?: string[]): Promise<Map<string, Prisma.Decimal>> {
  const rows = await tx.journalLine.groupBy({
    by: ["partyId"], where: { partyId: partyIds ? { in: partyIds } : { not: null } }, _sum: { debit: true, credit: true },
  });
  const parties = await tx.party.findMany({ where: partyIds ? { id: { in: partyIds } } : { deletedAt: null }, select: { id: true, openingBalance: true } });
  const m = new Map<string, Prisma.Decimal>();
  for (const p of parties) m.set(p.id, D(p.openingBalance));
  for (const r of rows) if (r.partyId) m.set(r.partyId, (m.get(r.partyId) ?? D(0)).plus(D(r._sum.debit)).minus(D(r._sum.credit)));
  return m;
}

export async function accountBalance(tx: Tx, accountId: string): Promise<Prisma.Decimal> {
  const r = await tx.journalLine.aggregate({ where: { accountId }, _sum: { debit: true, credit: true } });
  return D(r._sum.debit).minus(D(r._sum.credit));
}

export async function consumerOutstanding(tx: Tx, consumerId: string): Promise<Prisma.Decimal> {
  const c = await tx.consumer.findUniqueOrThrow({ where: { id: consumerId }, select: { openingArrears: true } });
  const r = await tx.journalLine.aggregate({ where: { consumerId }, _sum: { debit: true, credit: true } });
  return D(c.openingArrears).plus(D(r._sum.debit)).minus(D(r._sum.credit));
}

import "server-only";
import { db } from "@/lib/db";
import { D } from "@/lib/money";
import { partyBalances } from "@/lib/posting";
import { stockMap } from "@/lib/stock";

export async function bankBalances() {
  const banks = await db.bankAccount.findMany({ orderBy: { name: "asc" } });
  const sums = await db.journalLine.groupBy({ by: ["accountId"], where: { accountId: { in: banks.map((b) => b.ledgerAccountId) } }, _sum: { debit: true, credit: true } });
  return banks.map((b) => { const s = sums.find((x) => x.accountId === b.ledgerAccountId); return { ...b, balance: D(s?._sum.debit).minus(D(s?._sum.credit)) }; });
}

export async function receivablePayable() {
  const m = await partyBalances(db);
  let recv = D(0), pay = D(0);
  for (const v of m.values()) { if (v.greaterThan(0)) recv = recv.plus(v); else pay = pay.plus(v.neg()); }
  return { recv, pay, map: m };
}

export async function stockValue() {
  const [items, map] = await Promise.all([db.item.findMany({ where: { kind: "PRODUCT", deletedAt: null } }), stockMap(db)]);
  return items.map((i) => { const q = map.get(i.id) ?? D(0); return { ...i, stock: q, value: q.times(i.purchasePrice) }; });
}

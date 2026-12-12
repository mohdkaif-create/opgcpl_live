import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { postJournal, reverseJournal } from "@/lib/posting";
import { ACC } from "@/lib/accounts-chart";

class Rollback extends Error {}
const inRollback = async (fn: (tx: Parameters<Parameters<typeof db.$transaction>[0]>[0]) => Promise<void>) => { try { await db.$transaction(async (tx) => { await fn(tx); throw new Rollback(); }); } catch (e) { if (!(e instanceof Rollback)) throw e; } };

describe("double-entry ledger (rolled back, runs against DATABASE_URL)", () => {
  it("rejects an unbalanced journal", async () => {
    await inRollback(async (tx) => { await expect(postJournal(tx, { voucherType: "TEST", date: new Date(), lines: [{ account: ACC.EXPENSES, debit: 100 }, { account: ACC.CREDITORS, credit: 90 }] })).rejects.toThrow(); });
  });
  it("posts balanced and reversal nets to zero", async () => {
    await inRollback(async (tx) => {
      const id = await postJournal(tx, { voucherType: "TEST", date: new Date(), lines: [{ account: ACC.EXPENSES, debit: 250.5 }, { account: ACC.CREDITORS, credit: 250.5 }] });
      await reverseJournal(tx, id, "unit test");
      const l = await tx.journalLine.findMany({ where: { entry: { OR: [{ id }, { reversalOfId: id }] } } });
      const net = l.reduce((s, x) => s + Number(x.debit) - Number(x.credit), 0);
      expect(l.length).toBe(4); expect(Math.abs(net)).toBeLessThan(0.005);
    });
  });
});
describe("billing integrity", () => {
  it("allows only one active bill per reading", async () => {
    const dup = await db.$queryRaw<{ c: bigint }[]>`select count(*) c from (select "readingId" from "ConsumerBill" where "status" <> 'CANCELLED' and "readingId" is not null group by 1 having count(*)>1) x`;
    expect(Number(dup[0].c)).toBe(0);
  });
  it("bills each MB line at most once", async () => {
    const dup = await db.$queryRaw<{ c: bigint }[]>`select count(*) c from (select "measurementEntryId" from "RaBillLine" group by 1 having count(*)>1) x`;
    expect(Number(dup[0].c)).toBe(0);
  });
  it("whole ledger balances", async () => {
    const r = await db.$queryRaw<{ d: string }[]>`select coalesce(sum(debit)-sum(credit),0)::text d from "JournalLine"`;
    expect(Number(r[0].d)).toBe(0);
  });
});

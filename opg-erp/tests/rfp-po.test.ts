import { describe, it, expect } from "vitest";
import { db } from "@/lib/db";
import { addInvites, submitQuote, comparison, waNumber } from "@/server/rfp";

const pick = async () => {
  const party = await db.party.findFirstOrThrow({ where: { type: "SUPPLIER" } });
  const item = await db.item.findFirstOrThrow();
  const godown = await db.godown.findFirstOrThrow();
  return { party, item, godown };
};

async function makeRfp(qty = 10) {
  const { party, item } = await pick();
  return db.document.create({
    data: {
      type: "RFP", number: `RFP/TEST/${Date.now()}`, date: new Date(), partyId: party.id,
      subtotal: 0, taxTotal: 0, total: 0, status: "OPEN",
      lines: { create: [{ itemId: item.id, description: item.name, qty, unit: item.unit, rate: 0, taxRate: 18, taxable: 0, taxAmount: 0, amount: 0 }] },
    },
    include: { lines: true },
  });
}

describe("RFP → quotes → comparison", () => {
  it("gives every invited party its own unguessable token", async () => {
    const rfp = await makeRfp();
    await addInvites(rfp.id, [{ name: "A Traders", mobile: "9876543210" }, { name: "B Works", mobile: "09811122233" }]);
    const invites = await db.rfpInvite.findMany({ where: { documentId: rfp.id } });
    expect(invites).toHaveLength(2);
    expect(new Set(invites.map((i) => i.token)).size).toBe(2);
    for (const i of invites) expect(i.token).toMatch(/^[0-9a-f]{32}$/);
  });

  it("keeps every submission as its own revision instead of overwriting", async () => {
    const rfp = await makeRfp(10);
    await addInvites(rfp.id, [{ name: "A Traders", mobile: "9876543210" }]);
    const inv = await db.rfpInvite.findFirstOrThrow({ where: { documentId: rfp.id } });
    const line = rfp.lines[0].id;

    const first = await submitQuote(inv.token, { lines: [{ lineId: line, rate: 100 }] });
    const second = await submitQuote(inv.token, { lines: [{ lineId: line, rate: 90 }] });
    expect(first.revision).toBe(1);
    expect(second.revision).toBe(2);
    expect(Number(first.total)).toBe(1000);
    expect(Number(second.total)).toBe(900);

    const all = await db.rfpResponse.findMany({ where: { inviteId: inv.id } });
    expect(all).toHaveLength(2); // the first quote is still readable after the second
  });

  it("refuses a rate against a line that is not on this RFP", async () => {
    const rfp = await makeRfp();
    await addInvites(rfp.id, [{ name: "A Traders", mobile: "9876543210" }]);
    const inv = await db.rfpInvite.findFirstOrThrow({ where: { documentId: rfp.id } });
    await expect(submitQuote(inv.token, { lines: [{ lineId: "not-a-line", rate: 10 }] })).rejects.toThrow(/at least one item/i);
  });

  it("refuses an unknown token", async () => {
    await expect(submitQuote("deadbeef".repeat(4), { lines: [{ lineId: "x", rate: 1 }] })).rejects.toThrow(/no longer valid/i);
  });

  it("compares the latest revision of each party and marks the cheapest", async () => {
    const rfp = await makeRfp(10);
    await addInvites(rfp.id, [{ name: "A Traders", mobile: "9876543210" }, { name: "B Works", mobile: "9811122233" }]);
    const [a, b] = await db.rfpInvite.findMany({ where: { documentId: rfp.id }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
    const line = rfp.lines[0].id;
    await submitQuote(a.token, { lines: [{ lineId: line, rate: 100 }] });
    await submitQuote(a.token, { lines: [{ lineId: line, rate: 80 }] }); // revised down
    await submitQuote(b.token, { lines: [{ lineId: line, rate: 90 }] });

    const c = await comparison(rfp.id);
    expect(c.rows[0].cells).toEqual([80, 90]); // A's latest, not its first
    expect(c.rows[0].best).toBe(80);
    expect(c.bestTotal).toBe(800);
  });

  it("puts a country code on a bare ten-digit mobile", () => {
    expect(waNumber("9876543210")).toBe("919876543210");
    expect(waNumber("09876543210")).toBe("9876543210");
    expect(waNumber("+91 98765 43210")).toBe("919876543210");
  });
});

import { describe, expect, it } from "vitest";
import { consumption, invoiceTotals, mbQuantity, waterBill } from "@/lib/calc";

describe("MB quantity", () => {
  it("multiplies only entered dimensions", () => { expect(mbQuantity(10, 2, 1.5, null)).toBe(30); expect(mbQuantity(12.5, null, null, 4)).toBe(50); });
  it("is zero when nothing entered", () => expect(mbQuantity(null, 0, undefined, 0)).toBe(0));
});
describe("Invoice totals", () => {
  it("splits CGST/SGST intra-state", () => { const t = invoiceTotals({ lines: [{ qty: 2, rate: 500, taxRate: 18 }], interState: false }); expect(t.taxable).toBe(1000); expect(t.cgst).toBe(90); expect(t.sgst).toBe(90); expect(t.igst).toBe(0); expect(t.total).toBe(1180); });
  it("uses IGST inter-state", () => { const t = invoiceTotals({ lines: [{ qty: 1, rate: 1000, taxRate: 18 }], interState: true }); expect(t.igst).toBe(180); expect(t.cgst).toBe(0); });
  it("applies line discount", () => expect(invoiceTotals({ lines: [{ qty: 1, rate: 1000, discountPct: 10, taxRate: 0 }], interState: false }).taxable).toBe(900));
});
describe("Water bill", () => {
  const t = { confirmed: true, slabs: [{ from: 1, to: 10, rate: 2 }, { from: 11, to: null, rate: 5 }], fixedCharge: 20, minCharge: 0, placeholderRate: 0, placeholderFixed: 0 };
  it("charges by slab", () => expect(waterBill(15, t).charges).toBe(10 * 2 + 5 * 5 + 20));
  it("enforces minimum charge", () => expect(waterBill(0, { ...t, minCharge: 50 }).charges).toBe(50));
  it("labels placeholder tariff when not confirmed", () => expect(waterBill(10, { ...t, confirmed: false, placeholderRate: 3, placeholderFixed: 10 })).toMatchObject({ placeholder: true, charges: 40 }));
  it("rejects negative units", () => expect(() => waterBill(-1, t)).toThrow());
});
describe("Consumption", () => {
  it("flags lower readings as exception", () => { expect(consumption(100, 90).exception).toBeTruthy(); expect(consumption(100, 130)).toEqual({ units: 30, exception: null }); });
});

describe("house closed", () => {
  it("is recognised from the exception text", () => {
    const shut = (s: string) => /house\s*clos|no\s*access/i.test(s);
    expect(shut("House closed")).toBe(true);
    expect(shut("house   closed")).toBe(true);
    expect(shut("No access")).toBe(true);
    expect(shut("Meter damaged")).toBe(false);
    expect(shut("None")).toBe(false);
  });
});

describe("job costing arithmetic", () => {
  const rows = [
    { consumed: 120, received: 200, rate: 55 },   // pipe
    { consumed: 40, received: 40, rate: 250 },    // meter
    { consumed: 10, received: 5, rate: 30 },      // over-consumed
  ];
  const consumedValue = rows.reduce((a, r) => a + r.consumed * r.rate, 0);
  const inHandValue = rows.reduce((a, r) => a + (r.received - r.consumed) * r.rate, 0);

  it("values consumption at the PO rate", () => expect(consumedValue).toBe(120 * 55 + 40 * 250 + 10 * 30));
  it("values what is left in hand", () => expect(inHandValue).toBe(80 * 55 + 0 + -5 * 30));
  it("spots over-consumption", () => expect(rows.filter((r) => r.consumed > r.received).length).toBe(1));

  it("margin is work done less every cost", () => {
    const revenue = 1_000_000, material = consumedValue, contractor = 400_000, expenses = 25_000;
    const margin = revenue - (material + contractor + expenses);
    expect(margin).toBe(1_000_000 - (16_900 + 400_000 + 25_000));
    expect(Number(((margin / revenue) * 100).toFixed(2))).toBe(55.81);
  });
});

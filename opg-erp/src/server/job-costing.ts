import "server-only";
import { db } from "@/lib/db";
import { toNum } from "@/lib/money";

/**
 * End-to-end cost of one job (scheme): what was earned, what it cost, and where the
 * material went — purchased, issued to site, consumed, still in hand.
 * Every figure is read from the books; nothing is stored separately, so it can never drift.
 */

/** Which PO a rate came from — shown on the costing page so the number can be traced. */
export async function poRate(itemId: string, schemeId?: string | null): Promise<{ rate: number; from: string } | null> {
  const pick = (where: object) =>
    db.documentLine.findFirst({
      where: { itemId, document: { type: "PURCHASE_ORDER", status: { not: "CANCELLED" }, ...where } },
      orderBy: { document: { date: "desc" } },
      select: { rate: true, document: { select: { number: true } } },
    });
  const hit = (schemeId ? await pick({ schemeId }) : null) ?? (await pick({}));
  return hit ? { rate: toNum(hit.rate), from: hit.document.number } : null;
}

export type JobCosting = Awaited<ReturnType<typeof jobCosting>>;

export async function jobCosting(schemeId: string) {
  const [scheme, boq, mbAgg, raBills, deptBills, expenses, moves, items, poLines, staff] = await Promise.all([
    db.scheme.findUniqueOrThrow({ where: { id: schemeId } }),
    db.boqItem.findMany({ where: { schemeId, deletedAt: null } }),
    db.measurementEntry.groupBy({ by: ["boqItemId", "status"], where: { schemeId }, _sum: { quantity: true } }),
    db.raBill.findMany({ where: { schemeId, status: { not: "CANCELLED" } }, select: { net: true, gross: true, status: true } }),
    db.deptBill.findMany({ where: { schemeId, status: { not: "CANCELLED" } }, select: { workDone: true, billAmount: true, receivedAmount: true } }),
    db.expense.aggregate({ where: { schemeId }, _sum: { amount: true } }),
    db.stockMovement.findMany({ where: { schemeId }, select: { itemId: true, qty: true, rate: true, type: true } }),
    db.item.findMany({ select: { id: true, name: true, unit: true, purchasePrice: true } }),
    db.documentLine.findMany({
      where: { document: { schemeId, type: { in: ["PURCHASE_ORDER", "PURCHASE"] }, status: { not: "CANCELLED" } } },
      select: { itemId: true, qty: true, rate: true, amount: true, document: { select: { type: true } } },
    }),
    db.staff.findMany({ where: { schemeId, status: "ACTIVE" }, select: { id: true, salary: true, salaryType: true } }),
  ]);

  const item = new Map(items.map((i) => [i.id, i]));

  // ---- work: BOQ against what has actually been measured and approved ----
  const approvedQty = new Map<string, number>(); const pendingQty = new Map<string, number>();
  for (const m of mbAgg) {
    const q = toNum(m._sum.quantity);
    if (["APPROVED", "BILLED"].includes(m.status)) approvedQty.set(m.boqItemId, (approvedQty.get(m.boqItemId) ?? 0) + q);
    else if (m.status !== "REJECTED") pendingQty.set(m.boqItemId, (pendingQty.get(m.boqItemId) ?? 0) + q);
  }
  const boqValue = boq.reduce((a, b) => a + toNum(b.quantity) * toNum(b.rate), 0);
  const executedValue = boq.reduce((a, b) => a + (approvedQty.get(b.id) ?? 0) * toNum(b.rate), 0);
  const pendingValue = boq.reduce((a, b) => a + (pendingQty.get(b.id) ?? 0) * toNum(b.rate), 0);

  // ---- material: PO rate is the costing rate; purchase price is only the fallback ----
  const poRateOf = new Map<string, number>();
  const purchasedQty = new Map<string, number>(); const purchasedValue = new Map<string, number>();
  for (const l of poLines) {
    if (!poRateOf.has(l.itemId)) poRateOf.set(l.itemId, toNum(l.rate));
    purchasedQty.set(l.itemId, (purchasedQty.get(l.itemId) ?? 0) + toNum(l.qty));
    purchasedValue.set(l.itemId, (purchasedValue.get(l.itemId) ?? 0) + toNum(l.amount));
  }
  const issuedQty = new Map<string, number>(); const receivedQty = new Map<string, number>();
  for (const m of moves) {
    const q = toNum(m.qty);
    if (q < 0 || ["ISSUE", "SALE", "DELIVERY_CHALLAN"].includes(m.type)) issuedQty.set(m.itemId, (issuedQty.get(m.itemId) ?? 0) + Math.abs(q));
    else receivedQty.set(m.itemId, (receivedQty.get(m.itemId) ?? 0) + q);
  }

  const ids = new Set([...purchasedQty.keys(), ...issuedQty.keys(), ...receivedQty.keys()]);
  const materials = [...ids].map((id) => {
    const it = item.get(id);
    const rate = poRateOf.get(id) ?? toNum(it?.purchasePrice ?? 0);
    const purchased = purchasedQty.get(id) ?? 0, received = receivedQty.get(id) ?? 0, consumed = issuedQty.get(id) ?? 0;
    const inHand = received - consumed;
    return {
      itemId: id, name: it?.name ?? "—", unit: it?.unit ?? "",
      rate, rateFromPo: poRateOf.has(id),
      purchased, received, consumed, inHand,
      consumedValue: consumed * rate, inHandValue: inHand * rate,
      purchasedValue: purchasedValue.get(id) ?? purchased * rate,
      over: consumed > received && received > 0,
    };
  }).sort((a, b) => b.consumedValue - a.consumedValue);

  const materialConsumed = materials.reduce((a, m) => a + m.consumedValue, 0);
  const materialInHand = materials.reduce((a, m) => a + m.inHandValue, 0);
  const materialPurchased = materials.reduce((a, m) => a + m.purchasedValue, 0);

  // ---- the rest of the cost ----
  const contractorCost = raBills.reduce((a, b) => a + toNum(b.gross), 0);
  const expenseCost = toNum(expenses._sum.amount);
  const labourMonthly = staff.filter((s) => s.salaryType === "MONTHLY").reduce((a, s) => a + toNum(s.salary), 0);

  const revenue = deptBills.reduce((a, b) => a + toNum(b.workDone), 0);
  const received = deptBills.reduce((a, b) => a + toNum(b.receivedAmount), 0);
  const billedTotal = deptBills.reduce((a, b) => a + toNum(b.billAmount), 0);

  const totalCost = materialConsumed + contractorCost + expenseCost;
  const margin = revenue - totalCost;

  return {
    scheme,
    work: {
      boqValue, executedValue, pendingValue,
      percent: boqValue ? (executedValue / boqValue) * 100 : 0,
      balanceValue: boqValue - executedValue,
    },
    material: { purchased: materialPurchased, consumed: materialConsumed, inHand: materialInHand, rows: materials },
    cost: { material: materialConsumed, contractor: contractorCost, expenses: expenseCost, labourMonthly, total: totalCost },
    revenue: { workDone: revenue, billed: billedTotal, received, outstanding: billedTotal - received },
    margin, marginPct: revenue ? (margin / revenue) * 100 : 0,
  };
}

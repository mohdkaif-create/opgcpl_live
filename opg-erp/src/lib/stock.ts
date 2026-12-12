import type { Tx } from "./db";
import { D , type DecVal} from "./money";
import type { Prisma } from "@/generated/prisma/client";

export async function stockOf(tx: Tx, itemId: string, godownId?: string): Promise<Prisma.Decimal> {
  const r = await tx.stockMovement.aggregate({ where: { itemId, ...(godownId ? { godownId } : {}) }, _sum: { qty: true } });
  return D(r._sum.qty);
}

export async function stockMap(tx: Tx): Promise<Map<string, Prisma.Decimal>> {
  const rows = await tx.stockMovement.groupBy({ by: ["itemId"], _sum: { qty: true } });
  return new Map(rows.map((r) => [r.itemId, D(r._sum.qty)]));
}

export async function stockByGodown(tx: Tx) {
  return tx.stockMovement.groupBy({ by: ["itemId", "godownId"], _sum: { qty: true } });
}

export type Move = { itemId: string; godownId: string; qty: DecVal; rate?: DecVal; type: string; sourceType?: string; sourceId?: string; schemeId?: string | null; note?: string; userId?: string };

/**
 * Costing rate for an item, taken from the purchase order — the job's own PO first,
 * then the latest PO anywhere, then the item's purchase price.
 * This is what makes job costing right without anyone typing a rate.
 */
export async function poRateFor(tx: Tx, itemId: string, schemeId?: string | null): Promise<Prisma.Decimal> {
  const pick = (where: object) =>
    tx.documentLine.findFirst({
      where: { itemId, document: { type: "PURCHASE_ORDER", status: { not: "CANCELLED" }, ...where } },
      orderBy: { document: { date: "desc" } },
      select: { rate: true },
    });
  const hit = (schemeId ? await pick({ schemeId }) : null) ?? (await pick({}));
  if (hit) return D(hit.rate);
  const it = await tx.item.findUnique({ where: { id: itemId }, select: { purchasePrice: true } });
  return D(it?.purchasePrice ?? 0);
}

/** Records stock movements; outward moves are blocked when they exceed available stock (unless allowNegative). */
export async function moveStock(tx: Tx, moves: Move[], allowNegative = false) {
  for (const m of moves) {
    const q = D(m.qty);
    if (q.isNegative() && !allowNegative) {
      const avail = await stockOf(tx, m.itemId, m.godownId);
      if (avail.plus(q).isNegative()) {
        const it = await tx.item.findUnique({ where: { id: m.itemId }, select: { name: true } });
        throw new Error(`Insufficient stock for ${it?.name ?? m.itemId}: available ${avail}, required ${q.abs()}`);
      }
    }
    // No rate given? Take the purchase-order rate, so the move carries its real cost.
    const rate = m.rate != null && D(m.rate).gt(0) ? D(m.rate) : await poRateFor(tx, m.itemId, m.schemeId);
    await tx.stockMovement.create({
      data: { itemId: m.itemId, godownId: m.godownId, qty: q, rate, type: m.type, sourceType: m.sourceType, sourceId: m.sourceId, schemeId: m.schemeId ?? null, note: m.note, createdById: m.userId },
    });
  }
}

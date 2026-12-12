import { db } from "@/lib/db";
import { nextNumber } from "@/lib/numbering";
import type { Tx } from "@/lib/db";

export type WorkOrderInput = {
  documentId?: string | null; partyId: string; schemeId?: string | null;
  date: string; startDate?: string | null; endDate?: string | null;
  scope?: string; terms?: string;
};

/** A work order commits the contractor to the job, not the books to a payment: it posts nothing.
 *  Money still starts at the purchase bill, exactly as it did before this existed. */
export async function createWorkOrder(tx: Tx, userId: string, i: WorkOrderInput) {
  const woNo = await nextNumber(tx, "WORKORDER", "WO");
  return tx.workOrder.create({
    data: {
      woNo, documentId: i.documentId || null, partyId: i.partyId, schemeId: i.schemeId || null,
      date: new Date(i.date),
      startDate: i.startDate ? new Date(i.startDate) : null,
      endDate: i.endDate ? new Date(i.endDate) : null,
      scope: i.scope?.trim() || null, terms: i.terms?.trim() || null, createdById: userId,
    },
  });
}

/** The purchase orders a work order can be raised from: accepted, not cancelled, none issued yet. */
export async function poWithoutWorkOrder() {
  const taken = await db.workOrder.findMany({ where: { documentId: { not: null } }, select: { documentId: true } });
  return db.document.findMany({
    where: { type: "PURCHASE_ORDER", status: { notIn: ["CANCELLED"] }, id: { notIn: taken.map((t) => t.documentId!) } },
    select: { id: true, number: true, partyId: true, schemeId: true, total: true, date: true },
    orderBy: { date: "desc" },
    take: 200,
  });
}

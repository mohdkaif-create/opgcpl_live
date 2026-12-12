import type { Tx } from "@/lib/db";
import { mbQuantity } from "@/lib/calc";
import { D } from "@/lib/money";

export type MbInput = {
  schemeId: string; boqItemId: string; pipeId: string; startNode?: string; stopNode?: string; zone?: string; mbDate: string;
  length?: number | null; width?: number | null; depth?: number | null; nos?: number | null; manualQty?: number | null; manualReason?: string;
  contractor?: string; remarks?: string; gps?: string; photoId?: string | null; importBatchId?: string;
  // The purchase order this work was done under, and the rate agreed on it. The BOQ rate is
  // what the department pays OPG; poRate is what OPG pays the contractor.
  poId?: string | null; poRate?: number | null;
};

export async function findDuplicate(tx: Tx, i: MbInput, excludeId?: string) {
  return tx.measurementEntry.findFirst({
    where: { schemeId: i.schemeId, pipeId: i.pipeId, startNode: i.startNode ?? null, stopNode: i.stopNode ?? null, boqItemId: i.boqItemId, mbDate: new Date(i.mbDate), deletedAt: null, status: { notIn: ["REJECTED", "CANCELLED"] }, ...(excludeId ? { id: { not: excludeId } } : {}) },
    select: { mbNo: true },
  });
}

export async function validateMb(tx: Tx, i: MbInput) {
  const boq = await tx.boqItem.findUnique({ where: { id: i.boqItemId } });
  if (!boq || boq.schemeId !== i.schemeId || boq.deletedAt) throw new Error("BOQ item does not belong to the selected scheme");
  const calc = mbQuantity(i.length, i.width, i.depth, i.nos);
  const qty = i.manualQty != null && i.manualQty > 0 ? i.manualQty : calc;
  if (qty <= 0) throw new Error("Enter dimensions (L × W × D × N) — quantity cannot be zero");
  if (i.manualQty != null && i.manualQty > 0 && !i.manualReason) throw new Error("A reason is required for a manual quantity");
  return { boq, qty };
}

/** Executed (approved) quantity per BOQ item. */
export async function executedMap(tx: Tx, schemeId?: string) {
  const rows = await tx.measurementEntry.groupBy({ by: ["boqItemId"], where: { status: "APPROVED", deletedAt: null, ...(schemeId ? { schemeId } : {}) }, _sum: { quantity: true } });
  return new Map(rows.map((r) => [r.boqItemId, D(r._sum.quantity)]));
}

export async function createMb(tx: Tx, userId: string, i: MbInput, status: "DRAFT" | "SUBMITTED") {
  const { boq, qty } = await validateMb(tx, i);
  return tx.measurementEntry.create({
    data: {
      schemeId: i.schemeId, boqItemId: i.boqItemId, pipeId: i.pipeId, startNode: i.startNode || null, stopNode: i.stopNode || null, zone: i.zone || null, mbDate: new Date(i.mbDate),
      length: i.length ?? null, width: i.width ?? null, depth: i.depth ?? null, nos: i.nos ?? null, quantity: qty, manualQty: i.manualQty ?? null, manualReason: i.manualReason,
      unit: boq.unit, contractor: i.contractor, remarks: i.remarks, gps: i.gps, photoId: i.photoId ?? null, poId: i.poId || null, poRate: i.poRate ?? null, status, importBatchId: i.importBatchId, createdById: userId,
    },
  });
}

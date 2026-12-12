"use server";
import { revalidatePath } from "next/cache";
import { requirePerm } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { errMsg } from "@/lib/forms";
import { moveStock } from "@/lib/stock";
import { RESOURCES, coerce } from "@/server/resources";

/**
 * Create (or edit) a party / item from the My Bill Book-style popups, without leaving
 * the page. Same field rules as the full forms (RESOURCES), so nothing new to validate.
 */
export type QuickResult<T> = { ok: true; rec: T } | { ok: false; message: string; errors?: Record<string, string> };

const str = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v == null ? "" : String(v).trim()]));

export type QuickParty = { id: string; name: string; type: string; state: string | null; gstin: string | null; phone: string | null; billingAddress: string | null; creditDays: number; balance: number };

export async function quickSaveParty(input: Record<string, unknown>, id?: string | null): Promise<QuickResult<QuickParty>> {
  const u = await requirePerm("accounts", id ? "edit" : "create");
  const r = RESOURCES.parties;
  const raw = str(input);
  if (raw.gstin) raw.gstin = raw.gstin.toUpperCase();
  if (raw.pan) raw.pan = raw.pan.toUpperCase();
  // "To pay" opening balance is stored negative, as on the full form.
  if (raw.openingBalance && raw.balanceSide === "PAY") raw.openingBalance = String(-Math.abs(Number(raw.openingBalance)));
  const { data, errors } = coerce(r.fields.filter((f) => !f.computed), raw, new Set());
  if (Object.keys(errors).length) return { ok: false, message: "Please fix the highlighted fields", errors };
  try {
    if (!id && data.gstin) {
      const dup = await db.party.findFirst({ where: { gstin: data.gstin as string, deletedAt: null }, select: { name: true } });
      if (dup) return { ok: false, message: `This GSTIN is already saved for ${dup.name}`, errors: { gstin: "Already used" } };
    }
    const rec = id ? await db.party.update({ where: { id }, data: data as never }) : await db.party.create({ data: data as never });
    await audit(u, { action: id ? "UPDATE" : "CREATE", entityType: "Party", entityId: rec.id, after: data });
    revalidatePath("/accounts/parties");
    return { ok: true, rec: { id: rec.id, name: rec.name, type: rec.type, state: rec.state, gstin: rec.gstin, phone: rec.phone, billingAddress: rec.billingAddress, creditDays: rec.creditDays, balance: Number(rec.openingBalance) } };
  } catch (e) { return { ok: false, message: errMsg(e) }; }
}

export type QuickItem = { id: string; name: string; unit: string; hsn: string | null; gst: number; sale: number; purchase: number; stock: number; stockBy: Record<string, number>; kind: string };

export async function quickSaveItem(input: Record<string, unknown>, id?: string | null): Promise<QuickResult<QuickItem>> {
  const u = await requirePerm("inventory", id ? "edit" : "create");
  const r = RESOURCES.items;
  const raw = str(input);
  if (!raw.code && !id) raw.code = "ITM-" + String((await db.item.count()) + 1).padStart(4, "0");
  // Prices are stored without tax. "With tax" on the popup means the typed price includes GST.
  const gst = Number(raw.gstRate || 0);
  for (const [k, side] of [["salePrice", "saleTax"], ["purchasePrice", "purchaseTax"]] as const) {
    if (raw[k] && raw[side] === "WITH") raw[k] = String(Math.round((Number(raw[k]) / (1 + gst / 100)) * 100) / 100);
  }
  const fields = r.fields.filter((f) => !f.computed).map((f) => (f.name === "salePrice" ? { ...f, required: false, empty: 0 } : f));
  const { data, errors } = coerce(fields, raw, new Set());
  const opening = Number(raw.openingStock || 0);
  if (raw.openingStock && (Number.isNaN(opening) || opening < 0)) errors.openingStock = "Enter 0 or more";
  if (Object.keys(errors).length) return { ok: false, message: "Please fix the highlighted fields", errors };
  try {
    const godown = (data.defaultGodownId as string) || (await db.godown.findFirst({ orderBy: { name: "asc" }, select: { id: true } }))?.id;
    if (!id && opening > 0 && !godown) return { ok: false, message: "Create a godown first to keep opening stock", errors: { openingStock: "No godown" } };
    const rec = await db.$transaction(async (tx) => {
      const it = id ? await tx.item.update({ where: { id }, data: data as never }) : await tx.item.create({ data: data as never });
      if (!id && opening > 0 && data.kind !== "SERVICE") await moveStock(tx, [{ itemId: it.id, godownId: godown!, qty: opening, rate: Number(data.purchasePrice ?? 0), type: "OPENING", note: "Opening stock", userId: u.id }]);
      return it;
    });
    await audit(u, { action: id ? "UPDATE" : "CREATE", entityType: "Item", entityId: rec.id, after: { ...data, openingStock: opening || undefined } });
    revalidatePath("/accounts/items");
    const st = !id && opening > 0 && data.kind !== "SERVICE" ? opening : 0;
    return { ok: true, rec: { id: rec.id, name: rec.name, unit: rec.unit, hsn: rec.hsn, gst: Number(rec.gstRate), sale: Number(rec.salePrice), purchase: Number(rec.purchasePrice), stock: st, stockBy: st && godown ? { [godown]: st } : {}, kind: rec.kind } };
  } catch (e) { return { ok: false, message: errMsg(e) }; }
}

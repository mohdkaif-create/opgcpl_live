"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requirePerm } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { createDeptBill, receiveDeptBill } from "@/server/dept-bills";
import { dateStr, errMsg, fdObject, reqNum, reqStr, zodErrors, type ActionState } from "@/lib/forms";

const go = (p: string, m: string, k: "msg" | "err" = "msg"): never => redirect(`${p}${p.includes("?") ? "&" : "?"}${k}=${encodeURIComponent(m)}`);

const BillZ = z.object({
  state: reqStr("Select the state"), partyId: reqStr("Select the department"), billDate: dateStr,
  workDone: reqNum().pipe(z.number().positive("Work done must be more than zero")),
  gstRate: reqNum().pipe(z.number().min(0).max(28)),
  billCategory: z.string().optional(), schemeId: z.string().optional(), siteName: z.string().optional(),
  workOrderNo: z.string().optional(), partyInvoiceNo: z.string().optional(), remarks: z.string().optional(),
  freightOther: z.coerce.number().min(0).optional(), discount: z.coerce.number().min(0).optional(), tcs: z.coerce.number().min(0).optional(),
});

export async function saveDeptBill(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requirePerm("accounts", "create");
  const p = BillZ.safeParse(fdObject(fd));
  if (!p.success) return { errors: zodErrors(p.error) };
  const deductions = [...fd.entries()]
    .filter(([k]) => k.startsWith("ded_"))
    .map(([k, v]) => ({ head: decodeURIComponent(k.slice(4)), amount: Number(v) || 0 }))
    .filter((d) => d.amount > 0);
  try {
    const bill = await createDeptBill({ ...p.data, interState: fd.get("interState") === "on" }, deductions, u.id);
    await audit(u, { action: "CREATE", entityType: "DeptBill", entityId: bill.id, summary: `${bill.invoiceNo} · ${bill.billAmount}` });
    revalidatePath("/accounts/dept-bills");
    redirect(`/accounts/dept-bills/${bill.id}?msg=${encodeURIComponent("Bill saved and posted to the ledger")}`);
  } catch (e) {
    if (String((e as { digest?: string })?.digest).startsWith("NEXT_REDIRECT")) throw e;
    return { message: errMsg(e) };
  }
}

export async function recordReceipt(fd: FormData) {
  const u = await requirePerm("accounts", "create");
  const id = String(fd.get("id")); const back = `/accounts/dept-bills/${id}`;
  try {
    await receiveDeptBill(id, Number(fd.get("amount")) || 0, String(fd.get("bankAccountId")), String(fd.get("date")), u.id);
    await audit(u, { action: "RECEIPT", entityType: "DeptBill", entityId: id, summary: `Received ${fd.get("amount")}` });
    revalidatePath(back); go(back, "Receipt recorded");
  } catch (e) {
    if (String((e as { digest?: string })?.digest).startsWith("NEXT_REDIRECT")) throw e;
    go(back, errMsg(e), "err");
  }
}

export async function saveRule(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requirePerm("accounts", "edit");
  const head = String(fd.get("head") ?? "").trim();
  const state = String(fd.get("state") ?? "").trim() || null;
  const percent = Number(fd.get("percent")) || 0;
  const base = String(fd.get("base") ?? "GROSS");
  if (!head) return { errors: { head: "Pick a head" } };
  if (percent <= 0 || percent > 100) return { errors: { percent: "Enter a percentage between 0 and 100" } };
  const existing = await db.deductionRule.findFirst({ where: { state, head } });
  if (existing) await db.deductionRule.update({ where: { id: existing.id }, data: { percent, base, active: true } });
  else await db.deductionRule.create({ data: { state, head, percent, base } });
  await audit(u, { action: "UPDATE", entityType: "DeductionRule", summary: `${head} ${percent}% on ${base === "WORK" ? "work value" : "gross bill"}${state ? ` (${state})` : ""}` });
  revalidatePath("/accounts/dept-bills/rules");
  return { ok: true, message: "Saved" };
}

export async function deleteRule(fd: FormData) {
  await requirePerm("accounts", "edit");
  await db.deductionRule.delete({ where: { id: String(fd.get("id")) } }).catch(() => {});
  revalidatePath("/accounts/dept-bills/rules");
}

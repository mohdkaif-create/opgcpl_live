"use server";
import { autoPostOn } from "@/lib/auto-post";
import { saveUpload } from "@/lib/files";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs/promises";
import path from "node:path";
import tls from "node:tls";
import { z } from "zod";
import { db } from "@/lib/db";
import { can, ForbiddenError, requirePerm, requireUser } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { assertScheme } from "@/lib/scope";
import { postJournal, reverseJournal } from "@/lib/posting";
import { nextNumber } from "@/lib/numbering";
import { ACC } from "@/lib/accounts-chart";
import { D, round2 } from "@/lib/money";
import { dateStr, errMsg, fdObject, reqNum, reqStr, zodErrors, type ActionState } from "@/lib/forms";

const go = (p: string, m: string, k: "msg" | "err" = "msg"): never => redirect(`${p}${p.includes("?") ? "&" : "?"}${k}=${encodeURIComponent(m)}`);

// ───────── Gantt ─────────
const GanttZ = z.object({ schemeId: reqStr("Select a scheme"), name: reqStr("Task name required"), startDate: dateStr, endDate: dateStr, progress: reqNum().pipe(z.number().int().min(0).max(100)), owner: z.string().optional() });
export async function saveGanttTask(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await requirePerm("utilities", "create");
  const p = GanttZ.safeParse(fdObject(fd));
  if (!p.success) return { errors: zodErrors(p.error) };
  if (p.data.endDate < p.data.startDate) return { errors: { endDate: "End date is before start date" } };
  try { assertScheme(u, p.data.schemeId); } catch { return { message: "Not allowed for this scheme" }; }
  const t = await db.ganttTask.create({ data: { ...p.data, startDate: new Date(p.data.startDate), endDate: new Date(p.data.endDate), owner: p.data.owner || null } });
  await audit(u, { action: "CREATE", entityType: "GanttTask", entityId: t.id, summary: p.data.name });
  revalidatePath("/utilities/gantt"); return { ok: true, message: "Task added" };
}
export async function setGanttProgress(fd: FormData) {
  const u = await requirePerm("utilities", "edit");
  const id = String(fd.get("id")); const pr = Math.max(0, Math.min(100, Math.round(Number(fd.get("progress")) || 0)));
  const t = await db.ganttTask.findUnique({ where: { id } }); if (!t) return;
  assertScheme(u, t.schemeId);
  await db.ganttTask.update({ where: { id }, data: { progress: pr } });
  await audit(u, { action: "UPDATE", entityType: "GanttTask", entityId: id, summary: `${t.name} progress ${t.progress}→${pr}%` });
  revalidatePath("/utilities/gantt");
}
export async function deleteGanttTask(fd: FormData) {
  const u = await requirePerm("utilities", "delete");
  const t = await db.ganttTask.findUnique({ where: { id: String(fd.get("id")) } }); if (!t) return;
  assertScheme(u, t.schemeId);
  await db.ganttTask.delete({ where: { id: t.id } });
  await audit(u, { action: "DELETE", entityType: "GanttTask", entityId: t.id, summary: t.name });
  revalidatePath("/utilities/gantt");
}

// ───────── Contractor RA billing ─────────
const RaZ = z.object({ schemeId: reqStr("Select a scheme"), contractor: reqStr("Contractor required"), periodTo: dateStr, securityPct: reqNum().pipe(z.number().min(0).max(30)), retentionPct: reqNum().pipe(z.number().min(0).max(30)), tdsPct: reqNum().pipe(z.number().min(0).max(30)), materialRecovery: reqNum().pipe(z.number().min(0)) });
/** Contractor RA bills are raised by Accounts (billing → create) or by the Project Manager (measurement → approve). */
async function raBillUser() {
  const u = await requireUser();
  if (!can(u, "billing", "create") && !can(u, "measurement", "approve")) throw new ForbiddenError("billing", "create");
  return u;
}
export async function createRaBill(_: ActionState, fd: FormData): Promise<ActionState> {
  const u = await raBillUser();
  const p = RaZ.safeParse(fdObject(fd));
  if (!p.success) return { errors: zodErrors(p.error) };
  const x = p.data;
  try { assertScheme(u, x.schemeId); } catch { return { message: "Not allowed for this scheme" }; }
  const entries = await db.measurementEntry.findMany({ where: { schemeId: x.schemeId, contractor: x.contractor, status: "APPROVED", deletedAt: null, raBillLine: null, mbDate: { lte: new Date(x.periodTo) } }, include: { boqItem: true } });
  if (!entries.length) return { message: "No approved, unbilled MB entries for this contractor up to that date" };
  // What OPG pays the contractor is the PO rate agreed with them, not the BOQ rate the
  // department pays OPG — billing the contractor at the BOQ rate left zero margin in the books.
  // Entries taken before a PO was linked have no poRate, so they keep the old behaviour and no
  // bill already raised changes.
  const lines = entries.map((e) => {
    const rate = e.poRate ?? e.boqItem.rate;
    return { measurementEntryId: e.id, qty: e.quantity, rate, amount: round2(D(e.quantity).mul(rate)) };
  });
  const gross = lines.reduce((s, l) => s.add(l.amount), D(0));
  const pc = (r: number) => round2(gross.mul(r).div(100));
  const sd = pc(x.securityPct), ret = pc(x.retentionPct), tds = pc(x.tdsPct), mat = round2(x.materialRecovery);
  const net = gross.sub(sd).sub(ret).sub(tds).sub(mat);
  if (net.isNegative()) return { message: "Deductions exceed gross amount" };
  try {
    const id = await db.$transaction(async (tx) => {
      const billNo = await nextNumber(tx, "RABILL", "RA");
      const b = await tx.raBill.create({ data: { billNo, contractorId: x.contractor, schemeId: x.schemeId, periodTo: new Date(x.periodTo), gross, securityDeposit: sd, retention: ret, tds, materialRecovery: mat, net, deductionRates: { securityPct: x.securityPct, retentionPct: x.retentionPct, tdsPct: x.tdsPct }, createdById: u.id, lines: { create: lines } } });
      await audit(u, { action: "CREATE", entityType: "RaBill", entityId: b.id, summary: `${billNo} ${x.contractor} gross ${gross} net ${net}` }, tx);
      // Accounts automation: with auto-post on, the measurement → RA bill → ledger chain
      // needs no second click. Off, the bill waits as a draft for someone to post it.
      if (await autoPostOn(tx)) {
        const je = await postJournal(tx, { voucherType: "RA_BILL", date: b.periodTo, narration: `RA bill ${b.billNo} — ${b.contractorId}`, sourceType: "RaBill", sourceId: b.id, userId: u.id, lines: [
          { account: ACC.CONTRACT_WORK, debit: b.gross, schemeId: b.schemeId },
          { account: ACC.SECURITY_PAYABLE, credit: b.securityDeposit }, { account: ACC.RETENTION_PAYABLE, credit: b.retention }, { account: ACC.TDS_PAYABLE, credit: b.tds }, { account: ACC.MATERIAL_RECOVERY, credit: b.materialRecovery },
          { account: ACC.CREDITORS, credit: b.net }] });
        await tx.raBill.update({ where: { id: b.id }, data: { status: "POSTED", journalEntryId: je } });
        await audit(u, { action: "APPROVE", entityType: "RaBill", entityId: b.id, summary: `${billNo} auto-posted to ledger` }, tx);
      }
      return b.id;
    });
    revalidatePath("/utilities/contractor-billing");
    redirect(`/utilities/contractor-billing/${id}?msg=${encodeURIComponent("RA bill created")}`);
  } catch (e) { if (String((e as { digest?: string })?.digest).startsWith("NEXT_REDIRECT")) throw e; return { message: errMsg(e) }; }
}
export async function postRaBill(fd: FormData) {
  const u = await raBillUser(); const id = String(fd.get("id")); const back = `/utilities/contractor-billing/${id}`;
  const b = await db.raBill.findUnique({ where: { id } }); if (!b || b.status !== "DRAFT") return go(back, "Only a draft bill can be posted", "err");
  assertScheme(u, b.schemeId);
  await db.$transaction(async (tx) => {
    const je = await postJournal(tx, { voucherType: "RA_BILL", date: b.periodTo, narration: `RA bill ${b.billNo} — ${b.contractorId}`, sourceType: "RaBill", sourceId: b.id, userId: u.id, lines: [
      { account: ACC.CONTRACT_WORK, debit: b.gross, schemeId: b.schemeId },
      { account: ACC.SECURITY_PAYABLE, credit: b.securityDeposit }, { account: ACC.RETENTION_PAYABLE, credit: b.retention }, { account: ACC.TDS_PAYABLE, credit: b.tds }, { account: ACC.MATERIAL_RECOVERY, credit: b.materialRecovery },
      { account: ACC.CREDITORS, credit: b.net }] });
    await tx.raBill.update({ where: { id }, data: { status: "POSTED", journalEntryId: je } });
    await audit(u, { action: "APPROVE", entityType: "RaBill", entityId: id, summary: `${b.billNo} posted to ledger` }, tx);
  });
  revalidatePath(back); go(back, "Posted to ledger");
}
export async function cancelRaBill(fd: FormData) {
  const u = await raBillUser(); const id = String(fd.get("id")); const back = `/utilities/contractor-billing/${id}`;
  const reason = String(fd.get("reason") ?? "").trim(); if (reason.length < 3) return go(back, "Give a reason to cancel", "err");
  const b = await db.raBill.findUnique({ where: { id } }); if (!b || b.status === "CANCELLED") return go(back, "Already cancelled", "err");
  assertScheme(u, b.schemeId);
  await db.$transaction(async (tx) => {
    if (b.journalEntryId) await reverseJournal(tx, b.journalEntryId, reason, u.id);
    await tx.raBillLine.deleteMany({ where: { raBillId: id } }); // frees MB lines for re-billing
    await tx.raBill.update({ where: { id }, data: { status: "CANCELLED" } });
    await audit(u, { action: "CANCEL", entityType: "RaBill", entityId: id, summary: `${b.billNo} cancelled`, reason }, tx);
  });
  revalidatePath(back); go(back, "Bill cancelled; MB lines are free to bill again");
}

// ───────── Backup ─────────
const run = promisify(execFile);
export async function runBackup(): Promise<void> {
  const u = await requirePerm("utilities", "create");
  const dir = path.resolve(process.env.BACKUP_DIR ?? "./storage/backups"); await fs.mkdir(dir, { recursive: true });
  const fileName = `opg-erp-${new Date().toISOString().replace(/[:.]/g, "-")}.dump`; const full = path.join(dir, fileName);
  let status = "OK", size = 0;
  try { await run("pg_dump", ["--format=custom", "--file", full, process.env.DATABASE_URL!], { timeout: 280000 }); size = (await fs.stat(full)).size; }
  catch (e) { status = "FAILED"; await db.backup.create({ data: { fileName, type: "MANUAL", status, byEmail: u.email } }); await audit(u, { action: "BACKUP", entityType: "Backup", summary: `Backup failed: ${errMsg(e).slice(0, 150)}` }); return go("/utilities/backup", "Backup failed — is pg_dump installed on the server?", "err"); }
  const b = await db.backup.create({ data: { fileName, sizeBytes: size, type: "MANUAL", status, byEmail: u.email } });
  await audit(u, { action: "BACKUP", entityType: "Backup", entityId: b.id, summary: fileName });
  revalidatePath("/utilities/backup"); go("/utilities/backup", "Backup created");
}

// ───────── SSL check ─────────
export async function checkSsl(_: ActionState, fd: FormData): Promise<ActionState> {
  await requirePerm("utilities", "view");
  const host = String(fd.get("host") ?? "").trim().toLowerCase();
  if (!/^[a-z0-9.-]{3,253}$/.test(host)) return { message: "Enter a valid domain name (no https://)" };
  return new Promise((resolve) => {
    const s = tls.connect({ host, port: 443, servername: host, timeout: 8000 }, () => {
      const c = s.getPeerCertificate(); const days = Math.floor((new Date(c.valid_to).getTime() - Date.now()) / 86400000);
      s.end(); resolve({ ok: days > 0, message: `${host}: issued by ${(c.issuer as { O?: string })?.O ?? "unknown"}, valid ${c.valid_from} → ${c.valid_to} (${days} days left)${days < 15 ? " — RENEW NOW" : ""}` });
    });
    s.on("error", (e) => resolve({ message: `Could not read certificate: ${e.message}` })); s.on("timeout", () => { s.destroy(); resolve({ message: "Connection timed out" }); });
  });
}

/** Attach a scan / photo of the signed RA bill. Shown on the bill and on every MB record in it. */
export async function uploadRaBillImage(fd: FormData) {
  const u = await requirePerm("measurement", "edit");
  const id = String(fd.get("id") ?? "");
  const b = await db.raBill.findUnique({ where: { id }, select: { schemeId: true } });
  if (!b) throw new Error("RA bill not found");
  assertScheme(u, b.schemeId);
  const imageId = await saveUpload(fd.get("image"), "RaBill", u.id);
  if (!imageId) throw new Error("Choose an image first");
  await db.raBill.update({ where: { id }, data: { imageId } });
  revalidatePath(`/utilities/contractor-billing/${id}`);
}

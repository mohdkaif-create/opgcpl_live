"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requirePerm } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { assertScheme } from "@/lib/scope";
import { errMsg } from "@/lib/forms";
import { commitImport, parseFile, previewImport, rollbackImport, type ImportKind, type Preview } from "@/server/imports";
import type { Module } from "@/lib/rbac";

const MOD: Record<ImportKind, Module> = { MB: "measurement", BOQ: "boq", DESIGN: "boq", SURVEY: "survey", CONSUMERS: "dhandera", PARTIES: "accounts", ITEMS: "inventory" };

export async function previewAction(kind: ImportKind, fd: FormData): Promise<{ ok: true; preview: Preview } | { ok: false; error: string }> {
  const u = await requirePerm(MOD[kind], "import");
  const f = fd.get("file"); const schemeId = String(fd.get("schemeId") ?? "") || null; const campaignId = String(fd.get("campaignId") ?? "") || undefined;
  if (!f || typeof f === "string" || f.size === 0) return { ok: false, error: "Choose an Excel (.xlsx) or CSV file" };
  try {
    if (schemeId) assertScheme(u, schemeId);
    const rows = await parseFile(f);
    if (!rows.length) return { ok: false, error: "The file has no data rows" };
    return { ok: true, preview: await previewImport(kind, schemeId, f.name, rows, u.id, { campaignId }) };
  } catch (e) { return { ok: false, error: errMsg(e) }; }
}

export async function commitAction(kind: ImportKind, batchId: string, back: string): Promise<{ ok: false; error: string } | void> {
  const u = await requirePerm(MOD[kind], "import");
  let n = 0;
  try { n = await commitImport(batchId, u.id); await audit(u, { action: "IMPORT", entityType: kind, entityId: batchId, summary: `${n} rows imported` }); }
  catch (e) { return { ok: false, error: errMsg(e) }; }
  revalidatePath(back);
  redirect(`${back}?msg=${encodeURIComponent(`${n} rows imported`)}`);
}

export async function rollbackAction(batchId: string) {
  const u = await requirePerm("measurement", "import");
  try { await rollbackImport(batchId); await audit(u, { action: "ROLLBACK", entityType: "ImportBatch", entityId: batchId }); }
  catch (e) { redirect(`/admin/mb-upload?err=${encodeURIComponent(errMsg(e))}`); }
  redirect(`/admin/mb-upload?msg=${encodeURIComponent("Batch rolled back")}`);
}

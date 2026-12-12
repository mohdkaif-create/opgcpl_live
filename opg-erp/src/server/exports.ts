import "server-only";
import { db } from "@/lib/db";
import type { CurrentUser } from "@/lib/auth";
import type { Module } from "@/lib/rbac";
import { schemeWhere } from "@/lib/scope";
import { toNum, fmtDate } from "@/lib/money";
import { RESOURCES } from "./resources";

type Sheet = { name: string; module: Module; columns: { header: string; key: string; width?: number }[]; rows: Record<string, unknown>[] };
type Q = (k: string) => string;
type Exporter = (u: CurrentUser, q: Q) => Promise<Sheet>;

const like = (q: string) => ({ contains: q, mode: "insensitive" as const });
const mask = (u: CurrentUser, v: unknown) => (u.viewPersonal ? v : v ? "••••" : "");

export const EXPORTS: Record<string, Exporter> = {
  mb: async (u, q) => {
    const sw = await schemeWhere(u);
    const rows = await db.measurementEntry.findMany({ where: { ...sw, deletedAt: null, ...(q("status") ? { status: q("status") as never } : {}), ...(q("q") ? { OR: [{ pipeId: like(q("q")) }, { boqItem: { description: like(q("q")) } }] } : {}) }, include: { boqItem: true, scheme: true }, orderBy: { mbNo: "desc" } });
    return { name: "MB_Records", module: "measurement", columns: ["MB No", "Entered", "MB Date", "Scheme", "Category", "Item", "Pipe ID", "Start Node", "Stop Node", "Zone", "Unit", "L", "W", "D", "N", "Qty", "Contractor", "Status"].map((h) => ({ header: h, key: h })),
      rows: rows.map((m) => ({ "MB No": m.mbNo, Entered: fmtDate(m.createdAt), "MB Date": fmtDate(m.mbDate), Scheme: m.scheme.name, Category: m.boqItem.category, Item: `${m.boqItem.srNo} ${m.boqItem.description}`, "Pipe ID": m.pipeId, "Start Node": m.startNode, "Stop Node": m.stopNode, Zone: m.zone, Unit: m.unit, L: toNum(m.length) || "", W: toNum(m.width) || "", D: toNum(m.depth) || "", N: toNum(m.nos) || "", Qty: toNum(m.quantity), Contractor: m.contractor, Status: m.status })) };
  },
  "hsc-installed": async (u, q) => {
    const sw = await schemeWhere(u);
    const cols = (q("cols") || "SRN,Timestamp,User Email,Scheme Name,Installed On,Contractor,Meter No,HSC ID,Contact No,Consumer Name,Father/Husband Name,Address,Fittings,Status").split(",");
    const schemes = new Map((await db.scheme.findMany()).map((s) => [s.id, s.name]));
    const rows = await db.hscInstallation.findMany({ where: { ...sw, ...(q("status") ? { status: q("status") } : {}) }, orderBy: { srn: "desc" } });
    const all: Record<string, (h: (typeof rows)[number]) => unknown> = {
      SRN: (h) => h.srn, Timestamp: (h) => h.createdAt.toISOString(), "User Email": (h) => h.createdByEmail, "Scheme Name": (h) => schemes.get(h.schemeId), "Installed On": (h) => h.installedOn, Contractor: (h) => h.contractor, "Meter No": (h) => h.meterNo, "HSC ID": (h) => h.hscCode,
      "Contact No": (h) => mask(u, h.phone), "Consumer Name": (h) => h.consumerName, "Father/Husband Name": (h) => h.fatherName, Address: (h) => h.address, Fittings: (h) => ((h.fittings as { item: string; qty: number }[]) ?? []).map((f) => `${f.item} ×${f.qty}`).join("; "),
      "Pipe ID": (h) => h.pipeId, "Start Node": (h) => h.startNode ?? h.nodes?.split(/[-/→,]|\bto\b/i)[0]?.trim() ?? "", "End Node": (h) => h.endNode ?? h.nodes?.split(/[-/→,]|\bto\b/i)[1]?.trim() ?? "", Gender: (h) => h.gender, "ID Proof Type": (h) => h.idProofType, "ID Proof No": (h) => mask(u, h.idProofNo), "Num Females": (h) => h.femaleCount, "Num Males": (h) => h.maleCount,
      Religion: (h) => mask(u, h.religion), Caste: (h) => mask(u, h.caste), Occupation: (h) => h.occupation, "Ration Card": (h) => mask(u, h.rationCard), "House Category": (h) => h.houseCategory, Disability: (h) => mask(u, h.disability), Status: (h) => h.status,
    };
    const use = cols.filter((c) => all[c]);
    return { name: "HSC_Water_Meter_Data", module: "hsc", columns: use.map((h) => ({ header: h, key: h })), rows: rows.map((h) => Object.fromEntries(use.map((c) => [c, all[c](h)]))) };
  },
};

/** Generic exporter for config-driven resources: key "r-<resource>". */
export async function exportFor(key: string, u: CurrentUser, q: Q): Promise<Sheet | null> {
  if (EXPORTS[key]) return EXPORTS[key](u, q);
  if (key.startsWith("r-")) {
    const r = RESOURCES[key.slice(2)]; if (!r) return null;
    const where: Record<string, unknown> = r.softDelete ? { deletedAt: null } : {};
    if (r.scheme) Object.assign(where, await schemeWhere(u));
    const rows = await r.delegate().findMany({ where, orderBy: r.orderBy });
    return { name: r.title.replace(/\W+/g, "_"), module: r.module, columns: r.fields.map((f) => ({ header: f.label, key: f.name })), rows: rows.map((x) => Object.fromEntries(r.fields.map((f) => [f.name, x[f.name] instanceof Date ? fmtDate(x[f.name] as Date) : x[f.name] != null ? String(x[f.name]) : ""]))) };
  }
  return null;
}

export function registerExport(key: string, fn: Exporter) { EXPORTS[key] = fn; }

import Link from "next/link";
import { can, pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { schemeWhere } from "@/lib/scope";
import { Badge, Kpis, PageHead } from "@/components/ui";
import { DataTable, listParams, type SP } from "@/components/table";
import ExportPicker from "./ExportPicker";

export default async function HscInstalled({ searchParams }: { searchParams: Promise<SP> }) {
  const u = await pagePerm("hsc");
  const sp = await searchParams; const p = listParams(sp); const sw = await schemeWhere(u);
  const where = { ...sw, ...(p.f("status") ? { status: p.f("status") } : {}), ...(p.f("installedOn") ? { installedOn: p.f("installedOn") } : {}), ...(p.f("contractor") ? { contractor: p.f("contractor") } : {}),
    ...(p.q ? { OR: (["hscCode", "meterNo", "consumerName", "fatherName", "address", "zone", "pipeId", "nodes", "startNode", "endNode", "idProofNo", "idProofType", "contractor", "gender", "createdByEmail"] as const).map((f) => ({ [f]: { contains: p.q, mode: "insensitive" as const } })).concat([{ phone: { contains: p.q, mode: "insensitive" as const } }]) } : {}) };
  const [rows, total, counts] = await Promise.all([db.hscInstallation.findMany({ where, orderBy: { srn: "desc" }, skip: (p.page - 1) * p.size, take: p.size }), db.hscInstallation.count({ where }), db.hscInstallation.groupBy({ by: ["status"], where: sw, _count: true })]);
  const c = (s: string) => counts.find((x) => x.status === s)?._count ?? 0;
  const schemes = new Map((await db.scheme.findMany()).map((s) => [s.id, s.name]));
  const ph = (v: string) => (u.viewPersonal ? v : v.slice(0, 2) + "XXXXXX" + v.slice(-2));
  type R = (typeof rows)[number];
  return (
    <>
      <PageHead title="HSC Installed" sub="HSC / water meter data — records after installation" crumbs={[["Measurement"]]}>
        {can(u, "hsc", "export") && <ExportPicker query={new URLSearchParams(Object.entries(sp).filter(([, v]) => typeof v === "string") as [string, string][]).toString()} />}
        {can(u, "hsc", "create") && <Link className="btn p" href="/hsc/install">+ New installation</Link>}
      </PageHead>
      <Kpis cols={5} items={[{ k: "Total", v: counts.reduce((a, x) => a + x._count, 0), href: "/hsc/installed" }, { k: "Pending", v: c("PENDING"), color: "var(--amber)", href: "?status=PENDING" }, { k: "Approved", v: c("APPROVED"), color: "var(--green)", href: "?status=APPROVED" }, { k: "Rejected", v: c("REJECTED"), color: "var(--red)", href: "?status=REJECTED" }, { k: "Duplicates", v: c("DUPLICATE"), color: "var(--violet)", href: "?status=DUPLICATE" }]} />
      <DataTable<R> sp={sp} rows={rows} total={total} ph="Search anything — HSC ID, meter, name, father, phone, address, zone, pipe, node, ID proof, contractor…" rowClass={(r) => (r.status === "DUPLICATE" ? "rr" : "")}
        filters={[{ name: "status", label: "Status", options: ["PENDING", "APPROVED", "REJECTED", "DUPLICATE"] }, { name: "installedOn", label: "Installed on", options: [["EXISTING_HSC", "Existing HSC"], ["NEW_HSC", "New HSC"]] }, { name: "contractor", label: "Contractor", options: ["OPG", "Shiv Shakti Infra", "Israr Constructions"] }]}
        cols={[{ h: "More view", r: (r) => <Link className="btn sm" href={`/hsc/installed/${r.id}`}>View</Link> }, { h: "SRN", r: (r) => r.srn }, { h: "Timestamp", nw: true, r: (r) => r.createdAt.toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) }, { h: "User email", r: (r) => r.createdByEmail },
          { h: "Scheme name", r: (r) => schemes.get(r.schemeId) }, { h: "Installed on", r: (r) => (r.installedOn === "NEW_HSC" ? "New HSC" : "Existing HSC") }, { h: "Contractor", r: (r) => r.contractor }, { h: "Meter no.", r: (r) => <span className="mono">{r.meterNo}</span> }, { h: "HSC ID", r: (r) => <b className="nw">{r.hscCode}</b> },
          { h: "Contact no.", r: (r) => ph(r.phone) }, { h: "Consumer name", r: (r) => r.consumerName }, { h: "Father / husband", r: (r) => r.fatherName }, { h: "Address", r: (r) => <div style={{ minWidth: 180 }}>{r.address}</div> }, { h: "Gender", r: (r) => r.gender ?? "—" }, { h: "Zone", r: (r) => r.zone ?? "—" }, { h: "Pipe ID", r: (r) => r.pipeId ?? "—" }, { h: "Start node", nw: true, r: (r) => r.startNode ?? r.nodes?.split(/[-/→,]|\bto\b/i)[0]?.trim() ?? "—" }, { h: "End node", nw: true, r: (r) => r.endNode ?? r.nodes?.split(/[-/→,]|\bto\b/i)[1]?.trim() ?? "—" }, { h: "ID proof", r: (r) => <span className="small">{r.idProofType ?? "—"}{r.idProofNo ? ` · ${ph(r.idProofNo)}` : ""}</span> },
          { h: "Fittings", r: (r) => <div className="small muted" style={{ minWidth: 180 }}>{((r.fittings as { item: string; qty: number }[] | null) ?? []).map((f) => `${f.item} ×${f.qty}`).join(", ")}</div> }, { h: "Status", r: (r) => <Badge s={r.status} /> }]} />
    </>
  );
}

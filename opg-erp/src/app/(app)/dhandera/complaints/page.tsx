import Link from "next/link";
import { can, pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { allowedSchemes, schemeWhere } from "@/lib/scope";
import { fmtDateTime } from "@/lib/money";
import { maskPhone } from "@/lib/constants";
import { lookups } from "@/lib/masters";
import { Badge, Kpis, PageHead } from "@/components/ui";
import { DataTable, dateRange, listParams, type SP } from "@/components/table";
import ComplaintForm from "./ComplaintForm";
import SharePanel from "./SharePanel";

export default async function Complaints({ searchParams }: { searchParams: Promise<SP & { new?: string }> }) {
  const u = await pagePerm("dhandera");
  const sp = await searchParams; const p = listParams(sp); const sw = await schemeWhere(u);
  // "Pending" is every complaint still to be dealt with, not a stored status.
  const PENDING = ["OPEN", "ASSIGNED", "IN_PROGRESS", "ESCALATED"];
  const st = p.f("status");
  const where = { ...sw, ...(st === "PENDING" ? { status: { in: PENDING } } : st ? { status: st } : {}), ...(p.f("type") ? { type: p.f("type") } : {}), ...(p.f("source") ? { source: p.f("source") } : {}), ...(dateRange(p) ? { createdAt: dateRange(p) } : {}),
    ...(p.q ? { OR: [{ complaintNo: { contains: p.q, mode: "insensitive" as const } }, { name: { contains: p.q, mode: "insensitive" as const } }, { consumerCode: { contains: p.q, mode: "insensitive" as const } }, { meterNo: { contains: p.q } }, { phone: { contains: p.q } }] } : {}) };
  const L = await lookups("COMPLAINT_TYPE", "COMPLAINT_SOURCE", "COMPLAINT_PRIORITY");
  const [rows, total, counts] = await Promise.all([db.complaint.findMany({ where, orderBy: { createdAt: "desc" }, skip: (p.page - 1) * p.size, take: p.size }), db.complaint.count({ where }), db.complaint.groupBy({ by: ["status"], where: sw, _count: true })]);
  const c = (s: string) => counts.find((x) => x.status === s)?._count ?? 0;
  const showNew = sp.new && can(u, "dhandera", "create");
  const formData = showNew ? await Promise.all([allowedSchemes(u), db.staff.findMany({ where: { status: "ACTIVE", kind: "STAFF" }, orderBy: { name: "asc" } }), db.consumer.findMany({ where: sw, select: { code: true, name: true, meterNo: true }, orderBy: { code: "asc" }, take: 3000 })]) : null;
  type R = (typeof rows)[number];
  return (
    <>
      <PageHead title="DDRA Complaint Register" sub="Consumer complaints · each gets a unique complaint number and is tracked to closure" crumbs={[["Dhandera Work"]]}>{can(u, "dhandera", "create") && <SharePanel />}{can(u, "dhandera", "create") && <Link className="btn p" href="/dhandera/complaints?new=1">+ Register complaint</Link>}</PageHead>
      {formData && <div className="card" style={{ marginBottom: 14 }}><div className="ch"><h3>Register complaint</h3><div className="grow" /><Link className="btn sm" href="/dhandera/complaints">Close</Link></div><div className="cb">
        <ComplaintForm types={L.COMPLAINT_TYPE} sources={L.COMPLAINT_SOURCE} priorities={L.COMPLAINT_PRIORITY} schemes={formData[0].filter((s) => s.status === "ACTIVE").map((s) => ({ id: s.id, name: s.name }))} assignees={formData[1].map((s) => `${s.role ?? "Staff"}: ${s.name}`)} consumers={formData[2].map((k) => ({ code: k.code, label: `${k.name} · ${k.meterNo ?? ""}` }))} />
      </div></div>}
      <Kpis cols={6} items={[{ k: "Pending", v: PENDING.reduce((a, x) => a + c(x), 0), s: "open + assigned + escalated", color: "var(--amber)", href: "?status=PENDING" }, { k: "Open", v: c("OPEN"), s: "not yet assigned", color: "var(--blue)", href: "?status=OPEN" }, { k: "Assigned / in progress", v: c("ASSIGNED") + c("IN_PROGRESS") }, { k: "Escalated", v: c("ESCALATED"), color: "var(--red)" }, { k: "Resolved", v: c("RESOLVED"), s: "awaiting closure", color: "var(--green)" }, { k: "Closed", v: c("CLOSED") }]} />
      <DataTable<R> sp={sp} rows={rows} total={total} dates exportKey="complaints" ph="Search complaint no., consumer, meter…" rowClass={(r) => (r.status === "ESCALATED" ? "rr" : "")}
        filters={[{ name: "status", label: "Status", options: [["PENDING", "Pending (all open)"], "OPEN", "ASSIGNED", "IN_PROGRESS", "ESCALATED", "RESOLVED", "CLOSED"] }, { name: "type", label: "Type", options: L.COMPLAINT_TYPE }, { name: "source", label: "Source", options: L.COMPLAINT_SOURCE }]}
        cols={[{ h: "Complaint no.", nw: true, r: (r) => <Link href={`/dhandera/complaints/${r.id}`}><b>{r.complaintNo}</b></Link> }, { h: "Date", nw: true, r: (r) => fmtDateTime(r.createdAt) }, { h: "Consumer code", r: (r) => r.consumerCode }, { h: "Name", r: (r) => r.name }, { h: "Number", r: (r) => maskPhone(r.phone, u.viewPersonal) },
          { h: "Meter number", r: (r) => <span className="mono">{r.meterNo}</span> }, { h: "Demand no.", r: (r) => r.demandNo }, { h: "Address", r: (r) => <div style={{ minWidth: 150 }}>{r.address}</div> }, { h: "Type", r: (r) => r.type }, { h: "Priority", r: (r) => (r.priority !== "Normal" ? <Badge s={r.priority.toUpperCase()} /> : "Normal") },
          { h: "Description", r: (r) => <div className="small" style={{ minWidth: 180 }}>{r.description}</div> }, { h: "Attachment", r: (r) => (r.attachmentId ? <a href={`/api/files/${r.attachmentId}`} target="_blank">📎</a> : "—") }, { h: "Assigned", r: (r) => r.assignedTo ?? "—" }, { h: "Status", r: (r) => <Badge s={r.status} /> },
          { h: "", r: (r) => <Link className="btn sm" href={`/dhandera/complaints/${r.id}`}>Open</Link> }]} />
    </>
  );
}

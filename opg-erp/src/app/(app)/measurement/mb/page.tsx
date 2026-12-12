import Link from "next/link";
import { can, pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { schemeWhere } from "@/lib/scope";
import { activeContractors, lookup } from "@/lib/masters";
import { qty, fmtDate, toNum } from "@/lib/money";
import { Badge, PageHead } from "@/components/ui";
import { DataTable, dateRange, listParams, type SP } from "@/components/table";
import { ConfirmButton } from "@/components/ConfirmButton";
import { approveMb, rejectMb, deleteMb, submitMb } from "../actions";

export default async function MbRecords({ searchParams }: { searchParams: Promise<SP> }) {
  const u = await pagePerm("measurement");
  const sp = await searchParams; const p = listParams(sp);
  const sw = await schemeWhere(u);
  const where = {
    ...sw, deletedAt: null,
    ...(p.f("status") ? { status: p.f("status") as never } : {}), ...(p.f("category") ? { boqItem: { category: p.f("category") } } : {}),
    ...(p.f("contractor") ? { contractor: p.f("contractor") } : {}), ...(p.f("zone") ? { zone: p.f("zone") } : {}), ...(p.f("boq") ? { boqItemId: p.f("boq") } : {}),
    ...(dateRange(p) ? { mbDate: dateRange(p) } : {}),
    ...(p.q ? { OR: [{ pipeId: { contains: p.q, mode: "insensitive" as const } }, { startNode: { contains: p.q, mode: "insensitive" as const } }, { zone: { contains: p.q, mode: "insensitive" as const } }, { boqItem: { description: { contains: p.q, mode: "insensitive" as const } } }, { remarks: { contains: p.q, mode: "insensitive" as const } }, { stopNode: { contains: p.q, mode: "insensitive" as const } }, { contractor: { contains: p.q, mode: "insensitive" as const } }, ...(Number(p.q) ? [{ mbNo: Number(p.q) }] : [])] } : {}),
  };
  const [rows, total, invalid, zones, contractors, cats] = await Promise.all([
    db.measurementEntry.findMany({ where, include: { boqItem: true, scheme: true, raBillLine: { include: { raBill: { select: { id: true, billNo: true, status: true } } } } }, orderBy: { mbNo: "desc" }, skip: (p.page - 1) * p.size, take: p.size }),
    db.measurementEntry.count({ where }),
    db.measurementEntry.count({ where: { ...sw, deletedAt: null, status: { in: ["REJECTED", "RETURNED"] } } }),
    db.zone.findMany({ select: { name: true }, distinct: ["name"] }),
    activeContractors(),
    lookup("WORK_CATEGORY"),
  ]);
  const cmt = new Map((await db.comment.groupBy({ by: ["entityId"], where: { entityType: "MeasurementEntry", entityId: { in: rows.map((r) => r.id) } }, _count: true })).map((c) => [c.entityId, c._count]));
  const authors = new Map((await db.user.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.createdById).filter((x): x is string => !!x))] } }, select: { id: true, email: true } })).map((x) => [x.id, x.email]));
  type R = (typeof rows)[number];
  const canApprove = can(u, "measurement", "approve");
  return (
    <>
      <PageHead title="MB Records" sub="MB data view · all measurement entries" crumbs={[["Measurement"]]}>
        <span className="badge b3">Returned / rejected: {invalid}</span>
        {can(u, "measurement", "create") && <Link className="btn p" href="/measurement/add">+ Add measurement</Link>}
      </PageHead>
      <DataTable<R> sp={sp} total={total} rows={rows} exportKey="mb" dates ph="Search MB no., item, pipe, node, zone, contractor, remarks…"
        filters={[{ name: "status", label: "Status", options: ["DRAFT", "SUBMITTED", "APPROVED", "RETURNED", "REJECTED"] }, { name: "category", label: "Category", options: cats }, { name: "contractor", label: "Contractor", options: contractors.map((c) => c.name) }, { name: "zone", label: "Zone", options: zones.map((z) => z.name) }]}
        rowClass={(r) => (r.status === "REJECTED" || r.status === "RETURNED" ? "rr" : "")}
        cols={[
          { h: "MB", r: (r) => <Link href={`/measurement/mb/${r.id}`}><b>#{r.mbNo}</b></Link> },
          { h: "Dated", nw: true, r: (r) => fmtDate(r.createdAt) }, { h: "MB date", nw: true, r: (r) => fmtDate(r.mbDate) }, { h: "Scheme", r: (r) => r.scheme.name },
          { h: "Category", r: (r) => r.boqItem.category }, { h: "Item", r: (r) => <div style={{ minWidth: 200 }}>{r.boqItem.srNo} · {r.boqItem.description.slice(0, 60)}</div> },
          { h: "Pipe ID", r: (r) => r.pipeId }, { h: "Start", r: (r) => r.startNode }, { h: "Stop", r: (r) => r.stopNode }, { h: "Unit", r: (r) => r.unit },
          { h: "L", num: true, r: (r) => toNum(r.length) || "" }, { h: "W", num: true, r: (r) => toNum(r.width) || "" }, { h: "D", num: true, r: (r) => toNum(r.depth) || "" }, { h: "N", num: true, r: (r) => toNum(r.nos) || "" },
          { h: "Qty", num: true, r: (r) => <b>{qty(r.quantity, 3)}</b> }, { h: "Contractor", r: (r) => r.contractor }, { h: "Zone", r: (r) => r.zone }, { h: "Entered by", r: (r) => <span className="small">{(r.createdById && authors.get(r.createdById)) || "—"}</span> }, { h: "Remarks", r: (r) => <span className="small">{r.remarks ? (r.remarks.length > 40 ? r.remarks.slice(0, 40) + "…" : r.remarks) : "—"}</span> },
          { h: "RA bill", nw: true, r: (r) => (r.raBillLine ? <Link href={`/utilities/contractor-billing/${r.raBillLine.raBill.id}`}><b>{r.raBillLine.raBill.billNo}</b></Link> : <span className="muted">not billed</span>) },
          { h: "Comments", num: true, r: (r) => (cmt.get(r.id) ? <Link href={`/measurement/mb/${r.id}`}>{cmt.get(r.id)}</Link> : <span className="muted">—</span>) },
          { h: "Status", r: (r) => <Badge s={r.status} /> },
          { h: "Action", r: (r) => (
            <div style={{ display: "flex", gap: 4 }}>
              {r.status === "SUBMITTED" && canApprove && <><ConfirmButton className="btn sm g" action={approveMb.bind(null, r.id)} label="Approve" confirm={`Approve MB #${r.mbNo}?`} /><ConfirmButton action={rejectMb.bind(null, r.id)} label="Return" confirm={`Return MB #${r.mbNo} to the creator`} reason /></>}
              {["DRAFT", "RETURNED"].includes(r.status) && can(u, "measurement", "edit") && <ConfirmButton className="btn sm" action={submitMb.bind(null, r.id)} label="Submit" confirm={`Submit MB #${r.mbNo} for approval?`} />}
              <Link className="btn sm" href={`/measurement/mb/${r.id}`}>View</Link>
              {can(u, "measurement", "edit") && <Link className="btn sm" href={`/measurement/mb/${r.id}/edit`}>Edit</Link>}
              {can(u, "measurement", "delete") && <ConfirmButton action={deleteMb.bind(null, r.id)} label="Delete" confirm={`Delete MB #${r.mbNo}? (soft delete — restorable)`} reason />}
            </div>) },
        ]} />
    </>
  );
}

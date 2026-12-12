import { can, pagePerm } from "@/lib/auth";
import { db } from "@/lib/db";
import { schemeWhere } from "@/lib/scope";
import { fmtDate } from "@/lib/money";
import { Badge, Kpis, PageHead } from "@/components/ui";
import { DataTable, listParams, type SP } from "@/components/table";
import { ActionForm, Field, Submit } from "@/components/forms";
import { changeEntityStatus } from "../actions";
import Link from "next/link";

const ST = ["ACTIVE", "INACTIVE", "DISCONNECTED", "METER_FAULTY", "HOUSE_CLOSED"];
export default async function EntityStatus({ searchParams }: { searchParams: Promise<SP & { edit?: string }> }) {
  const u = await pagePerm("survey");
  const sp = await searchParams; const p = listParams(sp); const sw = await schemeWhere(u);
  const where = { ...sw, ...(p.f("status") ? { status: p.f("status") } : {}), ...(p.f("source") ? { statusSource: p.f("source") } : {}), ...(p.f("zone") ? { zone: p.f("zone") } : {}), ...(p.q ? { OR: [{ code: { contains: p.q, mode: "insensitive" as const } }, { name: { contains: p.q, mode: "insensitive" as const } }, { meterNo: { contains: p.q } }] } : {}) };
  const [rows, total, counts, zones, edit] = await Promise.all([
    db.consumer.findMany({ where, orderBy: { code: "asc" }, skip: (p.page - 1) * p.size, take: p.size }), db.consumer.count({ where }),
    db.consumer.groupBy({ by: ["status"], where: sw, _count: true }), db.consumer.findMany({ where: sw, distinct: ["zone"], select: { zone: true } }),
    sp.edit ? db.consumer.findUnique({ where: { id: sp.edit } }) : null,
  ]);
  const c = (s: string) => counts.find((x) => x.status === s)?._count ?? 0;
  const schemes = new Map((await db.scheme.findMany()).map((s) => [s.id, s.name]));
  const canEdit = can(u, "survey", "edit");
  type R = (typeof rows)[number];
  return (
    <>
      <PageHead title="Master Entity Status" sub="Current status of every consumer and meter entity, updated from surveys, HSC and complaints" crumbs={[["Survey"]]} />
      <Kpis cols={5} items={[{ k: "Entities", v: counts.reduce((t, x) => t + x._count, 0) }, { k: "Active", v: c("ACTIVE"), color: "var(--green)" }, { k: "Inactive / closed", v: c("INACTIVE") + c("HOUSE_CLOSED") }, { k: "Disconnected", v: c("DISCONNECTED") }, { k: "Meter faulty", v: c("METER_FAULTY"), color: "var(--red)" }]} />
      {edit && canEdit && (
        <div className="card" style={{ marginBottom: 14 }}><div className="ch"><h3>Change status · {edit.code} · {edit.name}</h3><div className="grow" /><Link className="btn sm" href="/survey/entity-status">Close</Link></div><div className="cb">
          <ActionForm action={changeEntityStatus} className="form c3" footer={<div style={{ marginTop: 10 }}><Submit>Update status</Submit></div>}>
            <input type="hidden" name="id" value={edit.id} />
            <Field name="current" label="Current status" readOnly defaultValue={edit.status} />
            <Field name="status" label="New status" type="select" required options={ST.filter((s) => s !== edit.status)} />
            <Field name="since" label="Effective date" type="date" defaultValue={new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })} />
            <Field name="reason" label="Reason" type="textarea" required full />
          </ActionForm>
        </div></div>
      )}
      <DataTable<R> sp={sp} rows={rows} total={total} exportKey="consumers" ph="Search code, name, meter…"
        filters={[{ name: "status", label: "Status", options: ST }, { name: "source", label: "Updated from", options: ["HSC", "Survey", "Complaint", "Admin", "Import", "Seed"] }, { name: "zone", label: "Zone", options: zones.map((z) => z.zone).filter(Boolean) as string[] }]}
        cols={[{ h: "Entity", r: () => "Consumer / meter" }, { h: "Reference", r: (r) => <span className="mono">{r.code}</span> }, { h: "Meter", r: (r) => <span className="mono">{r.meterNo ?? "—"}</span> }, { h: "Name", r: (r) => r.name }, { h: "Scheme", r: (r) => schemes.get(r.schemeId) }, { h: "Zone", r: (r) => r.zone },
          { h: "Status", r: (r) => <Badge s={r.status} /> }, { h: "Since", nw: true, r: (r) => fmtDate(r.statusSince ?? r.createdAt) }, { h: "Updated from", r: (r) => r.statusSource ?? "—" },
          { h: "", r: (r) => canEdit ? <Link className="btn sm" href={`/survey/entity-status?edit=${r.id}`}>Change status</Link> : null }]} />
    </>
  );
}
